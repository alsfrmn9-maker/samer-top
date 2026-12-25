'use strict';

require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const {
  PRESETS,
  detectCapabilities,
  normalizeOptions,
  safeBaseName,
} = require('./ffmpeg');
const { VideoJobQueue } = require('./queue');
const { CreditsStore, getClientIp } = require('./credits');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = path.join(ROOT_DIR, 'data');
// Ships with the image: a volume mounted on data/ must not hide or override it
const RELEASE_FILE = path.join(__dirname, 'release.json');
const CREDITS_STORE_FILE = process.env.CREDITS_STORE_PATH
  ? path.resolve(process.env.CREDITS_STORE_PATH)
  : path.join(DATA_DIR, 'credits-store.json');
const UPLOADS_DIR = path.join(ROOT_DIR, 'tmp', 'uploads');
const OUTPUTS_DIR = path.join(ROOT_DIR, 'tmp', 'outputs');

for (const dir of [DATA_DIR, UPLOADS_DIR, OUTPUTS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';
const APP_VERSION = process.env.APP_VERSION || 'S 1.7.0';
const RAW_MAX_UPLOAD = process.env.MAX_UPLOAD_MB || process.env.MAX_FILE_SIZE_MB || '1024';
const MAX_UPLOAD_MB = Math.max(10, parseInt(RAW_MAX_UPLOAD, 10) || 1024);
const MAX_FILE_SIZE_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
const MAX_CONCURRENT_JOBS = Math.max(1, parseInt(process.env.MAX_CONCURRENT_JOBS || '1', 10));
const FILE_TTL_MINUTES = Math.max(5, parseInt(process.env.FILE_TTL_MINUTES || '60', 10));
const CLEANUP_INTERVAL_MINUTES = Math.max(2, parseInt(process.env.CLEANUP_INTERVAL_MINUTES || '10', 10));

function formatMaxUploadLabel(mb) {
  if (mb >= 1024 && mb % 1024 === 0) {
    return `حتى ${mb / 1024}GB`;
  }
  if (mb >= 1024) {
    return `حتى ${(mb / 1024).toFixed(1)}GB`;
  }
  return `حتى ${mb}MB`;
}

const MAX_UPLOAD_LABEL = formatMaxUploadLabel(MAX_UPLOAD_MB);

const ALLOWED_EXTS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.ts', '.mts', '.wmv', '.flv', '.3gp']);

// Read or initialize release metadata
function readReleaseInfo() {
  try {
    const raw = fs.readFileSync(RELEASE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      appName: parsed.appName || 'سامر توب',
      latestVersion: parsed.latestVersion || APP_VERSION,
      buildHash: parsed.buildHash || 's170-default',
      notes: parsed.notes || '',
      releasedAt: parsed.releasedAt || new Date().toISOString(),
    };
  } catch {
    const fallback = {
      appName: 'سامر توب',
      latestVersion: APP_VERSION,
      buildHash: `s170-${Date.now()}`,
      notes: 'شكراً لاستخدامكم موقعنا؛ يتم تحديثه بشكل دوري لضمان استقراره. تواصلوا معنا لحل مشاكلكم جميعاً.',
      releasedAt: new Date().toISOString(),
    };
    try {
      fs.writeFileSync(RELEASE_FILE, JSON.stringify(fallback, null, 2), 'utf8');
    } catch {
      // Ignore
    }
    return fallback;
  }
}

function writeReleaseInfo(next) {
  const tmpPath = `${RELEASE_FILE}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tmpPath, RELEASE_FILE);
}

let capabilities = {
  ffmpegReady: false,
  ffprobeReady: false,
  ffmpegVersion: null,
  ffprobeVersion: null,
  cpuCount: 1,
  threads: 1,
  hwAccel: { enabled: false, available: false, encoder: 'libx264', label: 'CPU (libx264)', fallbackActive: false },
};

const credits = new CreditsStore({ storePath: CREDITS_STORE_FILE });

const queue = new VideoJobQueue({
  maxConcurrent: MAX_CONCURRENT_JOBS,
  uploadsDir: UPLOADS_DIR,
  outputsDir: OUTPUTS_DIR,
  ttlMinutes: FILE_TTL_MINUTES,
  getCapabilities: () => capabilities,
  onJobStatus: (snapshot) => {
    credits.recordJobStatus(snapshot);
    // The server charges on success, whether or not the browser is still open
    if (snapshot.status === 'completed' && snapshot.ownerId) {
      const charge = credits.consumeForJob(snapshot.ownerId, snapshot.id, snapshot);
      if (!charge.ok) console.error(`[credits] charge failed for job ${snapshot.id}: ${charge.error}`);
    }
  },
});

// Uploads still being received, per user: they already hold part of the quota
const uploadsInFlight = new Map();

// Automatic background cleanup of expired files & stale rate-limit windows
setInterval(() => {
  const cleaned = queue.cleanupExpired();
  credits.pruneOldData();
  if (cleaned > 0) {
    console.log(`[cleanup] removed ${cleaned} expired temp item(s)`);
  }
}, CLEANUP_INTERVAL_MINUTES * 60 * 1000).unref();

// Multer disk storage with UUID filenames
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTS.has(ext) ? ext : '.mp4';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isVideoMime = String(file.mimetype || '').startsWith('video/') || file.mimetype === 'application/octet-stream';
    if (ALLOWED_EXTS.has(ext) || isVideoMime) {
      return cb(null, true);
    }
    cb(new Error('INVALID_FILE_TYPE'));
  },
});

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Helper: extract admin token safely
function verifyAdminToken(req) {
  const expected = process.env.ADMIN_TOKEN;
  if (!expected || expected.length < 6) return false;
  const headerToken = req.get('x-admin-token') || '';
  const auth = req.get('authorization') || '';
  const bearerToken = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  const provided = headerToken || bearerToken;
  if (!provided) return false;

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// ---------- API Routes ----------

app.get('/api/health', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const qStats = queue.stats();
  const queueLabel = qStats.active > 0 || qStats.waiting > 0
    ? `${qStats.active} قيد المعالجة • ${qStats.waiting} انتظار`
    : 'جاهز للرفع';
  res.json({
    ok: true,
    server: 'المدار نشط',
    appName: 'سامر توب',
    version: APP_VERSION,
    ffmpegReady: capabilities.ffmpegReady,
    ffprobeReady: capabilities.ffprobeReady,
    ffmpegLabel: capabilities.ffmpegReady && capabilities.ffprobeReady ? 'المحرك جاهز' : 'المحرك غير جاهز',
    ffmpegVersion: capabilities.ffmpegVersion,
    cpuCount: capabilities.cpuCount,
    threads: capabilities.threads,
    coresLabel: `نوى ${capabilities.threads}`,
    hwAccel: capabilities.hwAccel,
    maxUploadMB: MAX_UPLOAD_MB,
    maxFileSizeMB: MAX_UPLOAD_MB,
    maxUploadLabel: MAX_UPLOAD_LABEL,
    fileTtlMinutes: FILE_TTL_MINUTES,
    queue: qStats,
    queueLabel,
    presets: Object.values(PRESETS).map((p) => ({
      id: p.id,
      label: p.label,
      shortLabel: p.shortLabel,
      fps: p.fps,
      crf: p.crf,
      tmix: p.tmix,
      itsscale: p.itsscale,
      x264Preset: p.x264Preset,
    })),
    uptimeSec: Math.round(process.uptime()),
  });
});

// Live update checker — strictly no-store
app.get('/api/version', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.json(readReleaseInfo());
});

// Protected release publishing endpoint
app.post('/api/admin/release', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!verifyAdminToken(req)) {
    return res.status(401).json({
      ok: false,
      error: 'غير مصرح. تأكد من إرسال مفتاح ADMIN_TOKEN الصحيح.',
    });
  }

  const current = readReleaseInfo();
  const latestVersion = String(req.body?.latestVersion || req.body?.version || '').trim();
  if (!latestVersion) {
    return res.status(400).json({
      ok: false,
      error: 'يرجى تحديد latestVersion في جسم الطلب.',
    });
  }

  const buildHash = String(req.body?.buildHash || '').trim()
    || `rel-${crypto.randomBytes(6).toString('hex')}`;
  const notes = String(req.body?.notes || current.notes || '').trim();

  const updated = {
    appName: 'سامر توب',
    latestVersion,
    buildHash,
    notes,
    releasedAt: new Date().toISOString(),
  };

  try {
    writeReleaseInfo(updated);
    res.json({ ok: true, release: updated });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'تعذر حفظ بيانات الإصدار الجديد.' });
  }
});

// ---------- Credits & Activation Codes API ----------

// Get current session credits, free daily attempts, subscription state & next Baghdad 03:00 reset
app.get('/api/credits/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const userId = credits.resolveSession(req, res);
  const status = credits.getStatus(userId);
  res.json({ ok: true, ...status });
});

// Redeem an activation code and bind points atomically to the user's session
app.post('/api/credits/redeem', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const userId = credits.resolveSession(req, res);
  const rawCode = req.body?.code;
  const result = credits.redeemCode(userId, rawCode, getClientIp(req));
  const { httpStatus, ...payload } = result;
  res.status(httpStatus).json(payload);
});

// Atomically deduct 3 points (or 1 free daily attempt for regular users) ONLY after job succeeds
app.post('/api/credits/consume', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const userId = credits.resolveSession(req, res);
  const jobId = req.body?.jobId;
  const liveJob = jobId ? queue.getJobInternal(String(jobId).trim()) : null;
  const result = credits.consumeForJob(userId, jobId, liveJob);
  const { httpStatus, ...payload } = result;
  res.status(httpStatus).json(payload);
});

// Admin: inspect/list all activation codes (protected by ADMIN_TOKEN)
app.get('/api/admin/codes', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!verifyAdminToken(req)) {
    return res.status(401).json({
      ok: false,
      error: 'غير مصرح. تأكد من إرسال مفتاح ADMIN_TOKEN الصحيح.',
    });
  }
  const filter = String(req.query.filter || 'all').toLowerCase();
  const data = credits.listCodes({ filter });
  res.json({ ok: true, ...data });
});

// Admin: inspect a single activation code by id, hash, or plaintext code
app.get('/api/admin/codes/:identifier', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!verifyAdminToken(req)) {
    return res.status(401).json({
      ok: false,
      error: 'غير مصرح. تأكد من إرسال مفتاح ADMIN_TOKEN الصحيح.',
    });
  }
  const entry = credits.inspectCode(req.params.identifier);
  if (!entry) {
    return res.status(404).json({ ok: false, error: 'الكود غير موجود.' });
  }
  res.json({ ok: true, code: entry });
});

// Admin: add one or multiple activation codes (stored hashed)
app.post('/api/admin/codes', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!verifyAdminToken(req)) {
    return res.status(401).json({
      ok: false,
      error: 'غير مصرح. تأكد من إرسال مفتاح ADMIN_TOKEN الصحيح.',
    });
  }

  let items = [];
  if (Array.isArray(req.body?.codes)) {
    const defaultPoints = req.body?.points;
    const defaultBatch = req.body?.batch;
    const defaultNote = req.body?.note;
    items = req.body.codes.map((entry) => {
      if (typeof entry === 'string') {
        return { code: entry, points: defaultPoints, batch: defaultBatch, note: defaultNote };
      }
      return {
        code: entry?.code,
        points: entry?.points ?? defaultPoints,
        batch: entry?.batch ?? defaultBatch,
        note: entry?.note ?? defaultNote,
      };
    });
  } else if (req.body?.code) {
    items = [{
      code: req.body.code,
      points: req.body.points,
      batch: req.body.batch,
      note: req.body.note,
    }];
  }

  if (items.length === 0) {
    return res.status(400).json({
      ok: false,
      error: 'يرجى إرسال code وpoints أو مصفوفة codes لإضافة الأكواد.',
    });
  }

  const result = credits.addCodes(items);
  res.status(result.added.length > 0 ? 201 : 400).json({
    ok: result.added.length > 0,
    addedCount: result.added.length,
    skippedCount: result.skipped.length,
    added: result.added,
    skipped: result.skipped,
  });
});

// Admin: disable a code via POST body ({ code } or { id })
app.post('/api/admin/codes/disable', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!verifyAdminToken(req)) {
    return res.status(401).json({
      ok: false,
      error: 'غير مصرح. تأكد من إرسال مفتاح ADMIN_TOKEN الصحيح.',
    });
  }
  const identifier = req.body?.code || req.body?.id || req.body?.hash;
  if (!identifier) {
    return res.status(400).json({ ok: false, error: 'يرجى تحديد code أو id لتعطيل الكود.' });
  }
  const updated = credits.setCodeActive(identifier, false);
  if (!updated) {
    return res.status(404).json({ ok: false, error: 'الكود غير موجود.' });
  }
  res.json({ ok: true, code: updated });
});

// Admin: enable or disable a specific activation code
app.patch('/api/admin/codes/:identifier', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!verifyAdminToken(req)) {
    return res.status(401).json({
      ok: false,
      error: 'غير مصرح. تأكد من إرسال مفتاح ADMIN_TOKEN الصحيح.',
    });
  }
  if (typeof req.body?.active !== 'boolean') {
    return res.status(400).json({ ok: false, error: 'يرجى تمرير active بالقيمة true أو false.' });
  }
  const updated = credits.setCodeActive(req.params.identifier, req.body.active);
  if (!updated) {
    return res.status(404).json({ ok: false, error: 'الكود غير موجود.' });
  }
  res.json({ ok: true, code: updated });
});

// Create processing job
app.post('/api/jobs', (req, res) => {
  if (!capabilities.ffmpegReady || !capabilities.ffprobeReady) {
    return res.status(503).json({
      ok: false,
      error: 'المحرك غير جاهز على السيرفر حالياً. يرجى المحاولة بعد قليل.',
    });
  }

  // Resolve user session & check quota BEFORE accepting large upload (never deducts until completion)
  const userId = credits.resolveSession(req, res);
  const quota = credits.canStartJob(userId);
  if (!quota.allowed) {
    return res.status(402).json({
      ok: false,
      error: 'انتهت المحاولات المجانية اليومية (3 يومياً) ولا يوجد رصيد كافٍ. فعّل كود اشتراك للمتابعة أو انتظر التجديد الساعة 03:00 فجراً بتوقيت بغداد.',
      creditsStatus: quota.status,
    });
  }

  // Unfinished uploads and jobs are not charged yet, so count them against the balance
  const { credits: balance, costPerJob, freeRemaining } = quota.status;
  const affordable = Math.floor(balance / costPerJob) + freeRemaining;
  const uploading = uploadsInFlight.get(userId) || 0;
  if (uploading + queue.countUnfinished(userId) >= affordable) {
    return res.status(402).json({
      ok: false,
      error: 'رصيدك المتبقي محجوز لعمليات قيد التنفيذ. انتظر اكتمالها أو فعّل كود اشتراك.',
      creditsStatus: quota.status,
    });
  }
  uploadsInFlight.set(userId, uploading + 1);
  res.once('close', () => {
    const left = uploadsInFlight.get(userId) - 1;
    if (left > 0) uploadsInFlight.set(userId, left);
    else uploadsInFlight.delete(userId);
  });

  upload.single('video')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          ok: false,
          error: `حجم الفيديو يتجاوز الحد المسموح (${MAX_UPLOAD_LABEL}).`,
        });
      }
      if (err.message === 'INVALID_FILE_TYPE') {
        return res.status(400).json({
          ok: false,
          error: 'صيغة الملف غير مدعومة. يرجى اختيار ملف فيديو (MP4, MOV, MKV, WebM, AVI).',
        });
      }
      return res.status(400).json({
        ok: false,
        error: 'حدث خطأ أثناء رفع ملف الفيديو. حاول مجدداً.',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        ok: false,
        error: 'لم يتم إرفاق أي ملف فيديو.',
      });
    }

    let rawOptions = {};
    if (req.body?.options) {
      try {
        rawOptions = JSON.parse(req.body.options);
      } catch {
        rawOptions = {};
      }
    } else {
      rawOptions = req.body || {};
    }

    const options = normalizeOptions(rawOptions);
    const jobId = crypto.randomUUID();
    const originalName = req.file.originalname || 'video.mp4';
    const downloadName = `${safeBaseName(originalName)}_${options.suffix}.mp4`;
    const outputPath = path.join(OUTPUTS_DIR, `${jobId}.mp4`);

    const job = queue.enqueue({
      id: jobId,
      ownerId: userId,
      originalName,
      downloadName,
      inputPath: req.file.path,
      outputPath,
      options,
    });

    res.status(201).json({ ok: true, job });
  });
});

// Job snapshot (polling fallback)
app.get('/api/jobs/:id', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const job = queue.getJob(req.params.id);
  if (!job) {
    return res.status(404).json({ ok: false, error: 'المهمة غير موجودة أو انتهت صلاحيتها.' });
  }
  res.json({ ok: true, job });
});

// SSE live progress stream
app.get('/api/jobs/:id/events', (req, res) => {
  const jobId = req.params.id;
  const initial = queue.getJob(jobId);
  if (!initial) {
    return res.status(404).json({ ok: false, error: 'المهمة غير موجودة أو انتهت صلاحيتها.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const send = (payload) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  send(initial);

  if (['completed', 'failed', 'cancelled'].includes(initial.status)) {
    return res.end();
  }

  const eventName = `job:${jobId}`;
  const listener = (snapshot) => {
    send(snapshot);
    if (['completed', 'failed', 'cancelled'].includes(snapshot.status)) {
      cleanup();
      res.end();
    }
  };

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 15000);

  const cleanup = () => {
    clearInterval(keepAlive);
    queue.off(eventName, listener);
  };

  queue.on(eventName, listener);
  req.on('close', cleanup);
});

// Cancel running/queued job
app.post('/api/jobs/:id/cancel', (req, res) => {
  const result = queue.cancelJob(req.params.id);
  if (!result.ok) {
    return res.status(result.reason === 'not_found' ? 404 : 409).json({
      ok: false,
      error: result.reason === 'not_found' ? 'المهمة غير موجودة.' : 'المهمة انتهت بالفعل.',
    });
  }
  res.json({ ok: true, status: result.status });
});

// Delete job & output file
app.delete('/api/jobs/:id', (req, res) => {
  const deleted = queue.deleteJob(req.params.id);
  if (!deleted) {
    return res.status(404).json({ ok: false, error: 'المهمة غير موجودة.' });
  }
  res.json({ ok: true });
});

// Direct stream & download endpoint (explicit Content-Length, Accept-Ranges, HTTP 206 resume & auto-cleanup)
app.get('/api/files/:id', (req, res) => {
  const jobId = req.params.id;
  const fileInfo = queue.getOutputFile(jobId);
  if (!fileInfo) {
    return res.status(404).json({
      ok: false,
      error: 'الملف غير متوفر أو تم تنظيفه تلقائياً بعد انتهاء المهلة.',
    });
  }

  let stat;
  try {
    stat = fs.statSync(fileInfo.path);
  } catch {
    return res.status(404).json({ ok: false, error: 'الملف غير متوفر.' });
  }

  const fileSize = stat.size;
  const isDownload = req.query.download === '1' || req.query.download === 'true';

  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('Cache-Control', 'private, max-age=3600');

  if (isDownload) {
    const asciiFallback = fileInfo.downloadName.replace(/[^\x20-\x7E]/g, '_') || 'samer_top.mp4';
    const encoded = encodeURIComponent(fileInfo.downloadName);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`
    );
  } else {
    res.setHeader('Content-Disposition', 'inline');
  }

  const rangeHeader = req.headers.range;
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
    if (!match) {
      res.setHeader('Content-Range', `bytes */${fileSize}`);
      return res.status(416).end();
    }

    let start = match[1] ? parseInt(match[1], 10) : 0;
    let end = match[2] ? parseInt(match[2], 10) : fileSize - 1;

    if (!match[1] && match[2]) {
      const suffix = parseInt(match[2], 10);
      start = Math.max(0, fileSize - suffix);
      end = fileSize - 1;
    }

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
      res.setHeader('Content-Range', `bytes */${fileSize}`);
      return res.status(416).end();
    }

    end = Math.min(end, fileSize - 1);
    const chunkSize = end - start + 1;

    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', String(chunkSize));

    const stream = fs.createReadStream(fileInfo.path, { start, end });
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
    res.on('close', () => stream.destroy());
    res.on('finish', () => {
      if (isDownload && end >= fileSize - 1) {
        queue.scheduleCleanupAfterDownload(jobId);
      }
    });
    return stream.pipe(res);
  }

  res.status(200);
  res.setHeader('Content-Length', String(fileSize));

  if (req.method === 'HEAD') {
    return res.end();
  }

  const stream = fs.createReadStream(fileInfo.path);
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
  });
  res.on('close', () => stream.destroy());
  res.on('finish', () => {
    if (isDownload) {
      queue.scheduleCleanupAfterDownload(jobId);
    }
  });
  stream.pipe(res);
});

// Never cache service worker or HTML shell
app.get('/sw.js', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(PUBLIC_DIR, 'sw.js'));
});

// Static assets
app.use(express.static(PUBLIC_DIR, {
  etag: true,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=300');
    }
  },
}));

// SPA fallback
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ ok: false, error: 'المسار غير موجود.' });
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// Global error fallback
app.use((err, _req, res, _next) => {
  console.error('[server error]', err?.message || err);
  res.status(500).json({ ok: false, error: 'حدث خطأ داخلي في السيرفر.' });
});

async function bootstrap() {
  const startupCleaned = queue.cleanupExpired({ aggressive: true });
  credits.pruneOldData();
  capabilities = await detectCapabilities();
  const codeSummary = credits.listCodes().summary;
  const server = app.listen(PORT, HOST, () => {
    const release = readReleaseInfo();
    console.log('===============================================');
    console.log(`  سامر توب (Samer Top) — ${release.latestVersion}`);
    console.log(`  URL: http://localhost:${PORT}`);
    console.log(`  Status: المدار نشط | ${capabilities.ffmpegReady ? 'المحرك جاهز' : 'المحرك غير جاهز'}`);
    console.log(`  FFmpeg: ${capabilities.ffmpegReady ? capabilities.ffmpegVersion : 'NOT READY'}`);
    console.log(`  Encoder: ${capabilities.hwAccel.label} | نوى ${capabilities.threads}`);
    console.log(`  Upload Limit: ${MAX_UPLOAD_LABEL} (${MAX_UPLOAD_MB}MB) | Queue Max: ${MAX_CONCURRENT_JOBS}`);
    console.log(`  Credits Store: ${codeSummary.available}/${codeSummary.total} available | Startup Cleanup: ${startupCleaned}`);
    console.log('===============================================');
  });

  // Increase timeouts for large video uploads (up to 1GB)
  server.requestTimeout = 45 * 60 * 1000;
  server.headersTimeout = 46 * 60 * 1000;
  server.keepAliveTimeout = 65 * 1000;
}

bootstrap();
