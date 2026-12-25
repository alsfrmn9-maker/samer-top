'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { INITIAL_SEEDED_CODES } = require('./initial-codes');

const BAGHDAD_TZ = 'Asia/Baghdad';
const FREE_DAILY_LIMIT = 3;
const CREDIT_COST_PER_JOB = 3;
const RESET_HOUR_BAGHDAD = 3; // 03:00 AM Asia/Baghdad
const SESSION_COOKIE_NAME = 'st_sid';
const SESSION_MAX_AGE_SEC = 365 * 24 * 60 * 60;
const HASH_DOMAIN_PREFIX = 'samer-top:v1:activation:';
const MAX_REDEEM_FAILS = 10;
const REDEEM_WINDOW_MS = 15 * 60 * 1000;
const MAX_STORED_JOBS = 5000;
const JOB_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

function normalizeActivationCode(raw) {
  return String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
}

function hashActivationCode(raw) {
  const normalized = normalizeActivationCode(raw);
  return crypto.createHash('sha256').update(`${HASH_DOMAIN_PREFIX}${normalized}`).digest('hex');
}

function maskActivationCode(raw) {
  const normalized = normalizeActivationCode(raw);
  const parts = normalized.split('-');
  if (parts.length >= 3) {
    return `${parts[0]}-${parts[1]}-****-****`;
  }
  if (normalized.length <= 4) {
    return '****';
  }
  return `${normalized.slice(0, 4)}-****`;
}

function parseCookies(cookieHeader) {
  const cookies = Object.create(null);
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }
  return cookies;
}

const baghdadPartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BAGHDAD_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function getBaghdadParts(date = new Date()) {
  const parts = baghdadPartsFormatter.formatToParts(date);
  const map = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

function formatYmd(year, month, day) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function shiftCalendarDay(year, month, day, deltaDays) {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

/**
 * Computes the active daily free-quota cycle resetting at 03:00 Asia/Baghdad (UTC+3, no DST).
 */
function getBaghdadQuotaWindow(nowDate = new Date()) {
  const parts = getBaghdadParts(nowDate);
  const beforeReset = parts.hour < RESET_HOUR_BAGHDAD;

  const cycleDate = beforeReset
    ? shiftCalendarDay(parts.year, parts.month, parts.day, -1)
    : { year: parts.year, month: parts.month, day: parts.day };

  const nextResetDate = beforeReset
    ? { year: parts.year, month: parts.month, day: parts.day }
    : shiftCalendarDay(parts.year, parts.month, parts.day, 1);

  const cycleKey = formatYmd(cycleDate.year, cycleDate.month, cycleDate.day);
  const nextResetYmd = formatYmd(nextResetDate.year, nextResetDate.month, nextResetDate.day);

  // Asia/Baghdad is UTC+03:00 year-round (no DST since 2008).
  const nextResetUtcMs = Date.UTC(
    nextResetDate.year,
    nextResetDate.month - 1,
    nextResetDate.day,
    RESET_HOUR_BAGHDAD - 3,
    0,
    0,
    0
  );
  const nextResetAt = new Date(nextResetUtcMs).toISOString();
  const secondsUntilReset = Math.max(0, Math.floor((nextResetUtcMs - nowDate.getTime()) / 1000));

  return {
    timezone: BAGHDAD_TZ,
    resetHour: RESET_HOUR_BAGHDAD,
    cycleKey,
    nextResetAt,
    nextResetBaghdad: `${nextResetYmd} 03:00`,
    secondsUntilReset,
  };
}

function getClientIp(req) {
  const xff = req.get('x-forwarded-for');
  if (xff) {
    const first = String(xff).split(',')[0].trim();
    if (first) return first;
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function isSecureRequest(req) {
  if (req.secure) return true;
  const proto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

class CreditsStore {
  constructor({ storePath }) {
    this.storePath = storePath;
    this.dir = path.dirname(storePath);
    fs.mkdirSync(this.dir, { recursive: true });
    this.redeemFailures = new Map(); // key -> timestamp[]
    this.state = this._loadOrInitialize();
  }

  _createEmptyState() {
    return {
      version: 1,
      sessionSecret: crypto.randomBytes(32).toString('hex'),
      updatedAt: new Date().toISOString(),
      codes: {},
      users: {},
      jobs: {},
    };
  }

  _loadOrInitialize() {
    let loaded = null;
    if (fs.existsSync(this.storePath)) {
      try {
        const raw = fs.readFileSync(this.storePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          loaded = {
            version: 1,
            sessionSecret: typeof parsed.sessionSecret === 'string' && parsed.sessionSecret.length >= 32
              ? parsed.sessionSecret
              : crypto.randomBytes(32).toString('hex'),
            updatedAt: parsed.updatedAt || new Date().toISOString(),
            codes: parsed.codes && typeof parsed.codes === 'object' ? parsed.codes : {},
            users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
            jobs: parsed.jobs && typeof parsed.jobs === 'object' ? parsed.jobs : {},
          };
        }
      } catch (err) {
        console.error('[credits] Failed to read existing store, preserving backup:', err.message);
        try {
          fs.copyFileSync(this.storePath, `${this.storePath}.corrupt-${Date.now()}`);
        } catch {
          // Ignore backup error
        }
      }
    }

    const state = loaded || this._createEmptyState();
    let changed = !loaded;

    // Seed initial pre-hashed activation codes without overwriting existing records
    const nowIso = new Date().toISOString();
    for (const seed of INITIAL_SEEDED_CODES) {
      if (!state.codes[seed.hash]) {
        state.codes[seed.hash] = {
          id: seed.id,
          hash: seed.hash,
          masked: seed.masked,
          points: seed.points,
          batch: seed.batch,
          note: '',
          active: true,
          redeemed: false,
          redeemedBy: null,
          redeemedAt: null,
          createdAt: nowIso,
        };
        changed = true;
      }
    }

    this.state = state;
    if (changed) {
      this._persistAtomic();
    }
    return state;
  }

  _persistAtomic() {
    this.state.updatedAt = new Date().toISOString();
    const tmpPath = `${this.storePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    const data = JSON.stringify(this.state, null, 2);
    const fd = fs.openSync(tmpPath, 'w', 0o600);
    try {
      fs.writeFileSync(fd, data, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmpPath, this.storePath);
  }

  _signUserId(userId) {
    return crypto
      .createHmac('sha256', this.state.sessionSecret)
      .update(userId)
      .digest('base64url');
  }

  _verifySessionToken(token) {
    if (!token || typeof token !== 'string') return null;
    const dotIdx = token.indexOf('.');
    if (dotIdx === -1) return null;
    const userId = token.slice(0, dotIdx);
    const sig = token.slice(dotIdx + 1);
    if (!/^u_[a-f0-9]{24}$/.test(userId) || !sig) return null;

    const expected = this._signUserId(userId);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return null;
    return crypto.timingSafeEqual(a, b) ? userId : null;
  }

  _createSessionToken(userId) {
    return `${userId}.${this._signUserId(userId)}`;
  }

  _ensureUser(userId) {
    const nowIso = new Date().toISOString();
    const windowInfo = getBaghdadQuotaWindow();
    let user = this.state.users[userId];
    let dirty = false;

    if (!user) {
      user = {
        id: userId,
        credits: 0,
        freeUsed: 0,
        freeCycleKey: windowInfo.cycleKey,
        totalRedeemed: 0,
        totalConsumedPoints: 0,
        totalFreeConsumed: 0,
        totalJobsCompleted: 0,
        redeemedCodeIds: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.state.users[userId] = user;
      dirty = true;
    } else if (user.freeCycleKey !== windowInfo.cycleKey) {
      user.freeUsed = 0;
      user.freeCycleKey = windowInfo.cycleKey;
      user.updatedAt = nowIso;
      dirty = true;
    }

    return { user, windowInfo, dirty };
  }

  /**
   * Resolves a verified session user from HttpOnly cookie, creating and setting one if needed.
   */
  resolveSession(req, res) {
    const cookies = parseCookies(req.headers?.cookie);
    const existingToken = cookies[SESSION_COOKIE_NAME];
    let userId = this._verifySessionToken(existingToken);
    let issued = false;

    if (!userId) {
      userId = `u_${crypto.randomBytes(12).toString('hex')}`;
      issued = true;
    }

    const { dirty } = this._ensureUser(userId);
    if (dirty) {
      this._persistAtomic();
    }

    if (issued && res && typeof res.setHeader === 'function') {
      const token = this._createSessionToken(userId);
      const attrs = [
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        `Max-Age=${SESSION_MAX_AGE_SEC}`,
      ];
      if (isSecureRequest(req)) {
        attrs.push('Secure');
      }
      res.setHeader('Set-Cookie', attrs.join('; '));
    }

    return userId;
  }

  getStatus(userId) {
    const { user, windowInfo, dirty } = this._ensureUser(userId);
    if (dirty) {
      this._persistAtomic();
    }

    const freeRemaining = Math.max(0, FREE_DAILY_LIMIT - Number(user.freeUsed || 0));
    const credits = Math.max(0, Number(user.credits || 0));
    const hasPaidCredits = credits >= CREDIT_COST_PER_JOB;
    const canProcess = hasPaidCredits || freeRemaining > 0;

    let subscriptionStatus = 'free';
    let subscriptionLabel = 'حساب مجاني';
    if (hasPaidCredits) {
      subscriptionStatus = 'active';
      subscriptionLabel = 'اشتراك نشط';
    } else if (freeRemaining > 0) {
      subscriptionStatus = 'free';
      subscriptionLabel = 'مجاني اليوم';
    } else {
      subscriptionStatus = 'exhausted';
      subscriptionLabel = 'انتهت الحصة اليومية';
    }

    return {
      userId: user.id,
      credits,
      costPerJob: CREDIT_COST_PER_JOB,
      freeLimit: FREE_DAILY_LIMIT,
      freeUsed: Math.max(0, Number(user.freeUsed || 0)),
      freeRemaining,
      totalRedeemed: Math.max(0, Number(user.totalRedeemed || 0)),
      totalJobsCompleted: Math.max(0, Number(user.totalJobsCompleted || 0)),
      subscriptionStatus,
      subscriptionLabel,
      canProcess,
      timezone: windowInfo.timezone,
      nextResetAt: windowInfo.nextResetAt,
      nextResetBaghdad: windowInfo.nextResetBaghdad,
      secondsUntilReset: windowInfo.secondsUntilReset,
    };
  }

  canStartJob(userId) {
    const status = this.getStatus(userId);
    return {
      allowed: status.canProcess,
      status,
    };
  }

  _checkRedeemRateLimit(key) {
    const now = Date.now();
    const list = (this.redeemFailures.get(key) || []).filter((ts) => now - ts < REDEEM_WINDOW_MS);
    if (list.length === 0) {
      this.redeemFailures.delete(key);
    } else {
      this.redeemFailures.set(key, list);
    }
    return list.length >= MAX_REDEEM_FAILS;
  }

  _recordRedeemFailure(key) {
    const now = Date.now();
    const list = (this.redeemFailures.get(key) || []).filter((ts) => now - ts < REDEEM_WINDOW_MS);
    list.push(now);
    this.redeemFailures.set(key, list);
  }

  redeemCode(userId, rawCode, clientIp = 'unknown') {
    const ipKey = `ip:${clientIp}`;
    const userKey = `user:${userId}`;

    if (this._checkRedeemRateLimit(ipKey) || this._checkRedeemRateLimit(userKey)) {
      return {
        ok: false,
        httpStatus: 429,
        error: 'تم تجاوز عدد المحاولات الخاطئة. انتظر 15 دقيقة ثم حاول مجدداً.',
      };
    }

    const normalized = normalizeActivationCode(rawCode);
    if (!normalized || normalized.length < 6) {
      this._recordRedeemFailure(ipKey);
      this._recordRedeemFailure(userKey);
      return {
        ok: false,
        httpStatus: 400,
        error: 'يرجى إدخال كود تفعيل صحيح.',
      };
    }

    const hash = hashActivationCode(normalized);
    const codeRecord = this.state.codes[hash];

    if (!codeRecord) {
      this._recordRedeemFailure(ipKey);
      this._recordRedeemFailure(userKey);
      return {
        ok: false,
        httpStatus: 404,
        error: 'كود التفعيل غير صحيح. تأكد من كتابته بشكل سليم.',
      };
    }

    if (!codeRecord.active) {
      return {
        ok: false,
        httpStatus: 403,
        error: 'هذا الكود معطّل حالياً. تواصل مع الدعم الفني.',
      };
    }

    if (codeRecord.redeemed) {
      const sameUser = codeRecord.redeemedBy === userId;
      return {
        ok: false,
        httpStatus: 409,
        error: sameUser
          ? 'تم تفعيل هذا الكود مسبقاً في حسابك.'
          : 'هذا الكود مستخدم مسبقاً ولا يمكن إعادة استخدامه.',
      };
    }

    // Atomic state update + rollback on disk error
    const { user } = this._ensureUser(userId);
    const prevUserSnapshot = { ...user, redeemedCodeIds: [...(user.redeemedCodeIds || [])] };
    const prevCodeSnapshot = { ...codeRecord };
    const nowIso = new Date().toISOString();

    try {
      codeRecord.redeemed = true;
      codeRecord.redeemedBy = userId;
      codeRecord.redeemedAt = nowIso;

      user.credits = Math.max(0, Number(user.credits || 0)) + Number(codeRecord.points);
      user.totalRedeemed = Math.max(0, Number(user.totalRedeemed || 0)) + Number(codeRecord.points);
      user.redeemedCodeIds = [...(user.redeemedCodeIds || []), codeRecord.id];
      user.updatedAt = nowIso;

      this._persistAtomic();
    } catch (err) {
      this.state.users[userId] = prevUserSnapshot;
      this.state.codes[hash] = prevCodeSnapshot;
      return {
        ok: false,
        httpStatus: 500,
        error: 'تعذر حفظ تفعيل الكود حالياً. حاول مجدداً.',
      };
    }

    return {
      ok: true,
      httpStatus: 200,
      addedPoints: Number(codeRecord.points),
      codeId: codeRecord.id,
      maskedCode: codeRecord.masked,
      message: `تم تفعيل الكود وإضافة ${codeRecord.points} نقطة إلى رصيدك بنجاح!`,
      ...this.getStatus(userId),
    };
  }

  recordJobStatus({ id, ownerId, status, createdAt, finishedAt }) {
    if (!id) return;
    const nowIso = new Date().toISOString();
    const existing = this.state.jobs[id];

    this.state.jobs[id] = {
      id,
      ownerId: ownerId || existing?.ownerId || null,
      status: status || existing?.status || 'queued',
      consumed: Boolean(existing?.consumed),
      deductedFrom: existing?.deductedFrom || null,
      deductedPoints: Number(existing?.deductedPoints || 0),
      createdAt: existing?.createdAt || (createdAt ? new Date(createdAt).toISOString() : nowIso),
      finishedAt: finishedAt ? new Date(finishedAt).toISOString() : (existing?.finishedAt || null),
      consumedAt: existing?.consumedAt || null,
    };

    if (status === 'completed' && (!existing || existing.status !== 'completed') && ownerId) {
      const { user } = this._ensureUser(ownerId);
      user.totalJobsCompleted = Math.max(0, Number(user.totalJobsCompleted || 0)) + 1;
      user.updatedAt = nowIso;
    }

    this._persistAtomic();
  }

  /**
   * Atomically deducts 3 credits (for subscribed users) or 1 free daily attempt (for regular users)
   * strictly AFTER a compression job has completed. Idempotent per jobId.
   */
  consumeForJob(userId, jobId, liveJobSnapshot = null) {
    const cleanJobId = String(jobId || '').trim();
    if (!cleanJobId) {
      return {
        ok: false,
        httpStatus: 400,
        charged: false,
        error: 'معرّف المهمة (jobId) مطلوب لإتمام الخصم الآمن.',
      };
    }

    let jobRecord = this.state.jobs[cleanJobId];
    if (!jobRecord && liveJobSnapshot) {
      jobRecord = {
        id: liveJobSnapshot.id,
        ownerId: liveJobSnapshot.ownerId || null,
        status: liveJobSnapshot.status,
        consumed: false,
        deductedFrom: null,
        deductedPoints: 0,
        createdAt: liveJobSnapshot.createdAt ? new Date(liveJobSnapshot.createdAt).toISOString() : new Date().toISOString(),
        finishedAt: liveJobSnapshot.finishedAt ? new Date(liveJobSnapshot.finishedAt).toISOString() : null,
        consumedAt: null,
      };
    }

    if (!jobRecord) {
      return {
        ok: false,
        httpStatus: 404,
        charged: false,
        error: 'المهمة غير موجودة أو لم يتم تسجيلها.',
      };
    }

    if (jobRecord.ownerId && jobRecord.ownerId !== userId) {
      return {
        ok: false,
        httpStatus: 403,
        charged: false,
        error: 'لا يمكنك خصم رصيد لمهمة لا تخص حسابك.',
      };
    }

    const effectiveStatus = liveJobSnapshot?.status || jobRecord.status;
    if (effectiveStatus !== 'completed') {
      return {
        ok: false,
        httpStatus: 409,
        charged: false,
        error: 'لا يتم خصم الرصيد إلا بعد نجاح عملية الضغط.',
        jobStatus: effectiveStatus,
        ...this.getStatus(userId),
      };
    }

    // Idempotent: never double-charge the same completed job
    if (jobRecord.consumed) {
      return {
        ok: true,
        httpStatus: 200,
        charged: false,
        alreadyConsumed: true,
        jobId: cleanJobId,
        deductedFrom: jobRecord.deductedFrom,
        deductedPoints: Number(jobRecord.deductedPoints || 0),
        ...this.getStatus(userId),
      };
    }

    const { user } = this._ensureUser(userId);
    const prevUserSnapshot = { ...user, redeemedCodeIds: [...(user.redeemedCodeIds || [])] };
    const prevJobSnapshot = { ...jobRecord };
    const nowIso = new Date().toISOString();

    let deductedFrom = null;
    let deductedPoints = 0;

    if (Number(user.credits || 0) >= CREDIT_COST_PER_JOB) {
      deductedFrom = 'credits';
      deductedPoints = CREDIT_COST_PER_JOB;
      user.credits = Number(user.credits) - CREDIT_COST_PER_JOB;
      user.totalConsumedPoints = Number(user.totalConsumedPoints || 0) + CREDIT_COST_PER_JOB;
    } else if (Number(user.freeUsed || 0) < FREE_DAILY_LIMIT) {
      deductedFrom = 'free';
      deductedPoints = 0;
      user.freeUsed = Number(user.freeUsed || 0) + 1;
      user.totalFreeConsumed = Number(user.totalFreeConsumed || 0) + 1;
    } else {
      return {
        ok: false,
        httpStatus: 402,
        charged: false,
        error: 'انتهت المحاولات المجانية اليومية ولا يوجد رصيد كافٍ. فعّل كود اشتراك للمتابعة.',
        ...this.getStatus(userId),
      };
    }

    user.updatedAt = nowIso;
    const nextJob = {
      ...jobRecord,
      ownerId: jobRecord.ownerId || userId,
      status: 'completed',
      consumed: true,
      deductedFrom,
      deductedPoints,
      consumedAt: nowIso,
      finishedAt: jobRecord.finishedAt || nowIso,
    };

    try {
      this.state.jobs[cleanJobId] = nextJob;
      this._persistAtomic();
    } catch {
      this.state.users[userId] = prevUserSnapshot;
      if (this.state.jobs[cleanJobId]) {
        this.state.jobs[cleanJobId] = prevJobSnapshot;
      }
      return {
        ok: false,
        httpStatus: 500,
        charged: false,
        error: 'تعذر تحديث الرصيد حالياً. حاول مجدداً.',
      };
    }

    return {
      ok: true,
      httpStatus: 200,
      charged: true,
      alreadyConsumed: false,
      jobId: cleanJobId,
      deductedFrom,
      deductedPoints,
      message: deductedFrom === 'credits'
        ? `تم خصم ${CREDIT_COST_PER_JOB} نقاط بنجاح بعد اكتمال الضغط.`
        : 'تم استخدام محاولة مجانية واحدة بعد اكتمال الضغط.',
      ...this.getStatus(userId),
    };
  }

  // ---------- Admin Methods ----------

  _findCodeEntry(identifier) {
    const raw = String(identifier || '').trim();
    if (!raw) return null;

    // 1. Direct match by hash
    if (this.state.codes[raw]) {
      return this.state.codes[raw];
    }

    // 2. Match by code ID
    for (const entry of Object.values(this.state.codes)) {
      if (entry.id === raw) return entry;
    }

    // 3. Match by raw plaintext code (hashed lookup)
    const hashed = hashActivationCode(raw);
    if (this.state.codes[hashed]) {
      return this.state.codes[hashed];
    }

    return null;
  }

  _publicAdminCode(entry) {
    return {
      id: entry.id,
      hashPrefix: entry.hash.slice(0, 12),
      masked: entry.masked,
      points: Number(entry.points),
      batch: entry.batch || null,
      note: entry.note || '',
      active: Boolean(entry.active),
      redeemed: Boolean(entry.redeemed),
      redeemedBy: entry.redeemedBy || null,
      redeemedAt: entry.redeemedAt || null,
      createdAt: entry.createdAt,
    };
  }

  listCodes({ filter = 'all' } = {}) {
    const allEntries = Object.values(this.state.codes);
    const filtered = allEntries.filter((entry) => {
      if (filter === 'unused') return entry.active && !entry.redeemed;
      if (filter === 'redeemed') return entry.redeemed;
      if (filter === 'disabled') return !entry.active;
      return true;
    });

    filtered.sort((a, b) => String(a.id).localeCompare(String(b.id)));

    const summary = {
      total: allEntries.length,
      available: allEntries.filter((c) => c.active && !c.redeemed).length,
      redeemed: allEntries.filter((c) => c.redeemed).length,
      disabled: allEntries.filter((c) => !c.active).length,
      totalUsers: Object.keys(this.state.users).length,
      totalJobsTracked: Object.keys(this.state.jobs).length,
    };

    return {
      summary,
      codes: filtered.map((e) => this._publicAdminCode(e)),
    };
  }

  inspectCode(identifier) {
    const entry = this._findCodeEntry(identifier);
    if (!entry) return null;
    return this._publicAdminCode(entry);
  }

  addCodes(items) {
    const nowIso = new Date().toISOString();
    const added = [];
    const skipped = [];

    for (const item of items) {
      const rawCode = typeof item === 'string' ? item : item?.code;
      const points = Math.round(Number(typeof item === 'object' ? item?.points : 0));
      const note = typeof item === 'object' ? String(item?.note || '').trim().slice(0, 120) : '';
      const batch = typeof item === 'object' && item?.batch
        ? String(item.batch).trim().slice(0, 60)
        : `admin-${new Date().toISOString().slice(0, 10)}`;

      const normalized = normalizeActivationCode(rawCode);
      if (!normalized || normalized.length < 6) {
        skipped.push({ reason: 'invalid_code', code: maskActivationCode(rawCode || '') });
        continue;
      }
      if (!Number.isFinite(points) || points < 1 || points > 100000) {
        skipped.push({ reason: 'invalid_points', code: maskActivationCode(normalized) });
        continue;
      }

      const hash = hashActivationCode(normalized);
      if (this.state.codes[hash]) {
        skipped.push({ reason: 'duplicate', code: maskActivationCode(normalized), id: this.state.codes[hash].id });
        continue;
      }

      const id = `custom-${crypto.randomBytes(4).toString('hex')}`;
      const record = {
        id,
        hash,
        masked: maskActivationCode(normalized),
        points,
        batch,
        note,
        active: true,
        redeemed: false,
        redeemedBy: null,
        redeemedAt: null,
        createdAt: nowIso,
      };
      this.state.codes[hash] = record;
      added.push(this._publicAdminCode(record));
    }

    if (added.length > 0) {
      this._persistAtomic();
    }

    return { added, skipped };
  }

  setCodeActive(identifier, active) {
    const entry = this._findCodeEntry(identifier);
    if (!entry) return null;
    entry.active = Boolean(active);
    this._persistAtomic();
    return this._publicAdminCode(entry);
  }

  pruneOldData() {
    const now = Date.now();
    let changed = false;

    const jobEntries = Object.entries(this.state.jobs);
    if (jobEntries.length > 0) {
      const kept = [];
      for (const [id, job] of jobEntries) {
        const refMs = Date.parse(job.finishedAt || job.createdAt || '') || now;
        if (now - refMs <= JOB_RETENTION_MS) {
          kept.push([id, job, refMs]);
        } else {
          changed = true;
        }
      }

      if (kept.length > MAX_STORED_JOBS) {
        kept.sort((a, b) => b[2] - a[2]);
        kept.length = MAX_STORED_JOBS;
        changed = true;
      }

      if (changed) {
        const nextJobs = {};
        for (const [id, job] of kept) {
          nextJobs[id] = job;
        }
        this.state.jobs = nextJobs;
      }
    }

    // Prune stale rate-limit windows
    for (const [key, list] of this.redeemFailures.entries()) {
      const fresh = list.filter((ts) => now - ts < REDEEM_WINDOW_MS);
      if (fresh.length === 0) {
        this.redeemFailures.delete(key);
      } else {
        this.redeemFailures.set(key, fresh);
      }
    }

    if (changed) {
      this._persistAtomic();
    }
  }
}

module.exports = {
  CreditsStore,
  FREE_DAILY_LIMIT,
  CREDIT_COST_PER_JOB,
  getBaghdadQuotaWindow,
  hashActivationCode,
  normalizeActivationCode,
  maskActivationCode,
  getClientIp,
};
