'use strict';

const { spawn, execFile } = require('child_process');
const os = require('os');
const path = require('path');

const FFMPEG_BIN = process.env.FFMPEG_BIN || 'ffmpeg';
const FFPROBE_BIN = process.env.FFPROBE_BIN || 'ffprobe';
const CPU_COUNT = Math.max(1, os.cpus().length);
const DEFAULT_THREADS = parseInt(process.env.FFMPEG_THREADS || '0', 10) > 0
  ? parseInt(process.env.FFMPEG_THREADS, 10)
  : CPU_COUNT;
const ENABLE_HW_ACCEL = String(process.env.ENABLE_HW_ACCEL || 'false').toLowerCase() === 'true';

const PRESETS = {
  fps60: {
    id: 'fps60',
    label: '60 فريم (موصى به)',
    shortLabel: '60 FPS',
    fps: 60,
    unsharp: '3:3:0.4:3:3:0.4',
    tmix: false,
    x264Preset: 'veryfast',
    crf: 19,
    gop: 60,
    itsscale: 2,
    suffix: '60fps',
  },
  fps120: {
    id: 'fps120',
    label: '120 فريم (الأساسي)',
    shortLabel: '120 FPS',
    fps: 120,
    unsharp: '3:3:0.3:3:3:0.3',
    tmix: false,
    x264Preset: 'ultrafast',
    crf: 22,
    gop: 120,
    itsscale: 2,
    suffix: '120fps',
  },
  fps120_blend: {
    id: 'fps120_blend',
    label: '120 فريم مع تنعيم وحدّة',
    shortLabel: '120 FPS + tmix',
    fps: 120,
    unsharp: '3:3:0.35:3:3:0.35',
    tmix: true,
    x264Preset: 'ultrafast',
    crf: 22,
    gop: 120,
    itsscale: 2,
    suffix: '120_blend',
  },
};

function runExecFile(bin, args, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        err.stderr = stderr;
        err.stdout = stdout;
        return reject(err);
      }
      resolve({ stdout: stdout || '', stderr: stderr || '' });
    });
  });
}

async function detectCapabilities() {
  const caps = {
    ffmpegReady: false,
    ffprobeReady: false,
    ffmpegVersion: null,
    ffprobeVersion: null,
    cpuCount: CPU_COUNT,
    threads: DEFAULT_THREADS,
    hwAccel: {
      enabled: ENABLE_HW_ACCEL,
      available: false,
      encoder: 'libx264',
      label: 'CPU (libx264)',
      fallbackActive: false,
    },
  };

  try {
    const { stdout } = await runExecFile(FFMPEG_BIN, ['-version'], 8000);
    const firstLine = stdout.split('\n')[0] || '';
    const match = firstLine.match(/ffmpeg version\s+([^\s]+)/i);
    caps.ffmpegReady = true;
    caps.ffmpegVersion = match ? match[1] : firstLine.trim();
  } catch {
    caps.ffmpegReady = false;
  }

  try {
    const { stdout } = await runExecFile(FFPROBE_BIN, ['-version'], 8000);
    const firstLine = stdout.split('\n')[0] || '';
    const match = firstLine.match(/ffprobe version\s+([^\s]+)/i);
    caps.ffprobeReady = true;
    caps.ffprobeVersion = match ? match[1] : firstLine.trim();
  } catch {
    caps.ffprobeReady = false;
  }

  if (caps.ffmpegReady && ENABLE_HW_ACCEL) {
    const candidates = [
      { encoder: 'h264_nvenc', label: 'NVIDIA NVENC (GPU)' },
      { encoder: 'h264_qsv', label: 'Intel QuickSync (GPU)' },
      { encoder: 'h264_vaapi', label: 'VAAPI (GPU)' },
    ];
    try {
      const { stdout } = await runExecFile(FFMPEG_BIN, ['-hide_banner', '-encoders'], 8000);
      for (const candidate of candidates) {
        if (!stdout.includes(candidate.encoder)) continue;
        const works = await testHardwareEncoder(candidate.encoder);
        if (works) {
          caps.hwAccel = {
            enabled: true,
            available: true,
            encoder: candidate.encoder,
            label: candidate.label,
            fallbackActive: false,
          };
          break;
        }
      }
      if (!caps.hwAccel.available) {
        caps.hwAccel.fallbackActive = true;
      }
    } catch {
      caps.hwAccel.fallbackActive = true;
    }
  }

  return caps;
}

async function testHardwareEncoder(encoder) {
  const args = [
    '-hide_banner',
    '-loglevel', 'error',
    '-f', 'lavfi',
    '-i', 'color=c=black:s=128x128:d=0.1:r=30',
    '-frames:v', '1',
    '-c:v', encoder,
    '-f', 'null',
    '-',
  ];
  try {
    await runExecFile(FFMPEG_BIN, args, 5000);
    return true;
  } catch {
    return false;
  }
}

function parseFraction(rateStr) {
  if (!rateStr || typeof rateStr !== 'string') return 0;
  if (rateStr.includes('/')) {
    const [num, den] = rateStr.split('/').map(Number);
    if (den && Number.isFinite(num) && Number.isFinite(den)) {
      return num / den;
    }
  }
  const parsed = Number(rateStr);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function probeVideo(filePath) {
  const args = [
    '-hide_banner',
    '-v', 'error',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    filePath,
  ];
  let stdout;
  try {
    ({ stdout } = await runExecFile(FFPROBE_BIN, args, 20000));
  } catch {
    throw new Error('تعذر فحص ملف الفيديو عبر ffprobe. تأكد من أن الملف غير تالف وبصيغة فيديو صالحة.');
  }

  let data;
  try {
    data = JSON.parse(stdout);
  } catch {
    throw new Error('تعذر قراءة بيانات الفيديو المستخرجة.');
  }

  const streams = Array.isArray(data.streams) ? data.streams : [];
  const videoStream = streams.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1);
  const audioStream = streams.find((s) => s.codec_type === 'audio');

  if (!videoStream) {
    throw new Error('الملف المرفوع لا يحتوي على مسار فيديو صالح.');
  }

  const format = data.format || {};
  const duration = Number(format.duration || videoStream.duration || 0);
  const sizeBytes = Number(format.size || 0);
  const fpsRaw = parseFraction(videoStream.avg_frame_rate) || parseFraction(videoStream.r_frame_rate) || 0;
  const width = Number(videoStream.width || 0);
  const height = Number(videoStream.height || 0);
  const bitrate = Number(format.bit_rate || videoStream.bit_rate || 0);

  return {
    width,
    height,
    resolution: width && height ? `${width}x${height}` : 'غير معروف',
    duration: Number.isFinite(duration) ? Number(duration.toFixed(2)) : 0,
    sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : 0,
    fps: fpsRaw ? Number(fpsRaw.toFixed(2)) : 0,
    videoCodec: videoStream.codec_name || 'unknown',
    pixFmt: videoStream.pix_fmt || 'unknown',
    hasAudio: Boolean(audioStream),
    audioCodec: audioStream ? (audioStream.codec_name || 'unknown') : null,
    audioChannels: audioStream ? Number(audioStream.channels || 0) : 0,
    bitrateKbps: bitrate ? Math.round(bitrate / 1000) : 0,
    formatName: format.format_name || 'unknown',
  };
}

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function parseBool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  return fallback;
}

function normalizeOptions(raw = {}) {
  const presetKey = Object.prototype.hasOwnProperty.call(PRESETS, raw.preset) ? raw.preset : 'fps60';
  const preset = PRESETS[presetKey];

  const crf = Math.round(clampNumber(raw.crf, 14, 34, preset.crf));
  const itsscale = clampNumber(raw.itsscale, 0.5, 4, preset.itsscale);
  const faststart = parseBool(raw.faststart, true);
  const useTmix = parseBool(raw.tmix, preset.tmix);

  const audioMode = ['keep', 'mute', 'offset'].includes(raw.audioMode) ? raw.audioMode : 'keep';
  const audioOffsetSec = clampNumber(raw.audioOffsetSec, -10, 10, 0);

  const trimEnabled = parseBool(raw.trimEnabled, false);
  const trimStartSec = trimEnabled ? clampNumber(raw.trimStartSec, 0, 86400, 0) : 0;

  // إزالة القيد الافتراضي (10 ثوانٍ) بحيث لا يتم قص الفيديو إلا إذا أُرسلت مدة صريحة أكبر من 0
  const hasExplicitDuration = raw.trimDurationSec !== '' && raw.trimDurationSec !== undefined && raw.trimDurationSec !== null;
  const parsedDuration = hasExplicitDuration ? Number(raw.trimDurationSec) : 0;
  const trimDurationSec = trimEnabled && Number.isFinite(parsedDuration) && parsedDuration > 0
    ? clampNumber(parsedDuration, 0.5, 86400, 0)
    : 0;

  return {
    presetId: preset.id,
    presetLabel: preset.label,
    fps: preset.fps,
    unsharp: preset.unsharp,
    tmix: useTmix,
    x264Preset: preset.x264Preset,
    crf,
    gop: preset.gop,
    itsscale: Number(itsscale.toFixed(2)),
    faststart,
    audioMode,
    audioOffsetSec: Number(audioOffsetSec.toFixed(2)),
    trimEnabled,
    trimStartSec: Number(trimStartSec.toFixed(2)),
    trimDurationSec: Number(trimDurationSec.toFixed(2)),
    suffix: preset.suffix,
  };
}

function buildFilterChain(opts, probe = null) {
  const filters = [`fps=${opts.fps}`];
  if (opts.tmix) {
    filters.push("tmix=frames=3:weights='1 2 1'");
  }
  filters.push(`unsharp=${opts.unsharp}`);
  if (probe && ((probe.width && probe.width % 2 !== 0) || (probe.height && probe.height % 2 !== 0))) {
    filters.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');
  }
  return filters.join(',');
}

function buildFfmpegArgs({ inputPath, outputPath, opts, probe, encoder = 'libx264', threads = DEFAULT_THREADS }) {
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-progress', 'pipe:1', '-nostats'];

  const hasAudio = Boolean(probe?.hasAudio);
  const useOffsetInput = hasAudio && opts.audioMode === 'offset' && Math.abs(opts.audioOffsetSec) >= 0.01;

  const filterThreads = Math.max(1, Math.min(threads, 4));

  args.push('-thread_queue_size', '512');
  if (opts.trimEnabled && opts.trimStartSec > 0) {
    args.push('-ss', String(opts.trimStartSec));
  }
  if (opts.itsscale !== 1) {
    args.push('-itsscale', String(opts.itsscale));
  }
  args.push('-i', inputPath);

  if (useOffsetInput) {
    args.push('-thread_queue_size', '512');
    if (opts.trimEnabled && opts.trimStartSec > 0) {
      args.push('-ss', String(opts.trimStartSec));
    }
    if (opts.itsscale !== 1) {
      args.push('-itsscale', String(opts.itsscale));
    }
    args.push('-itsoffset', String(opts.audioOffsetSec));
    args.push('-i', inputPath);
    args.push('-map', '0:v:0', '-map', '1:a:0?');
  }

  args.push('-filter_threads', String(filterThreads));
  args.push('-vf', buildFilterChain(opts, probe));

  if (opts.trimEnabled && opts.trimDurationSec > 0) {
    args.push('-t', String(opts.trimDurationSec));
  }

  if (encoder === 'h264_nvenc') {
    args.push('-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', String(opts.crf), '-g', String(opts.gop));
  } else if (encoder === 'h264_qsv') {
    args.push('-c:v', 'h264_qsv', '-global_quality', String(opts.crf), '-g', String(opts.gop));
  } else if (encoder === 'h264_vaapi') {
    args.push('-c:v', 'h264_vaapi', '-qp', String(opts.crf), '-g', String(opts.gop));
  } else {
    args.push('-c:v', 'libx264', '-preset', opts.x264Preset, '-crf', String(opts.crf), '-g', String(opts.gop));
  }

  args.push(
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-colorspace', 'bt709'
  );

  if (opts.faststart) {
    args.push('-movflags', '+faststart');
  }

  args.push('-pix_fmt', 'yuv420p');
  args.push('-max_muxing_queue_size', '1024');
  args.push('-threads', String(threads));

  if (!hasAudio || opts.audioMode === 'mute') {
    args.push('-an');
  } else {
    args.push('-c:a', 'aac', '-b:a', '192k');
  }

  args.push(outputPath);
  return args;
}

function buildDisplayCommand(opts) {
  const parts = ['ffmpeg', '-y'];
  if (opts.trimEnabled && opts.trimStartSec > 0) {
    parts.push('-ss', String(opts.trimStartSec));
  }
  if (opts.itsscale !== 1) {
    parts.push('-itsscale', String(opts.itsscale));
  }
  parts.push('-i', 'input.mp4');

  if (opts.audioMode === 'offset' && Math.abs(opts.audioOffsetSec) >= 0.01) {
    if (opts.trimEnabled && opts.trimStartSec > 0) {
      parts.push('-ss', String(opts.trimStartSec));
    }
    if (opts.itsscale !== 1) {
      parts.push('-itsscale', String(opts.itsscale));
    }
    parts.push('-itsoffset', String(opts.audioOffsetSec), '-i', 'input.mp4', '-map', '0:v:0', '-map', '1:a:0?');
  }

  parts.push('-vf', `"${buildFilterChain(opts)}"`);
  if (opts.trimEnabled && opts.trimDurationSec > 0) {
    parts.push('-t', String(opts.trimDurationSec));
  }

  parts.push(
    '-c:v', 'libx264',
    '-preset', opts.x264Preset,
    '-crf', String(opts.crf),
    '-g', String(opts.gop),
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-colorspace', 'bt709'
  );

  if (opts.faststart) {
    parts.push('-movflags', '+faststart');
  }
  parts.push('-pix_fmt', 'yuv420p');

  if (opts.audioMode === 'mute') {
    parts.push('-an');
  } else {
    parts.push('-c:a', 'aac', '-b:a', '192k');
  }

  const outFile = opts.presetId === 'fps60'
    ? 'output.mp4'
    : (opts.presetId === 'fps120' ? 'output_120.mp4' : 'output_120_blend.mp4');
  parts.push(outFile);
  return parts.join(' ');
}

function estimateOutputDuration(probe, opts) {
  const inputDur = Math.max(0.1, Number(probe?.duration || 0));
  const afterStart = opts.trimEnabled ? Math.max(0.1, inputDur - opts.trimStartSec) : inputDur;
  const scaled = afterStart * opts.itsscale;
  if (opts.trimEnabled && opts.trimDurationSec > 0) {
    return Math.max(0.1, Math.min(scaled, opts.trimDurationSec));
  }
  return Math.max(0.1, scaled);
}

function translateFfmpegError(stderrText = '') {
  const text = String(stderrText || '').toLowerCase();
  if (text.includes('no such file or directory')) {
    return 'تعذر العثور على ملف الفيديو أثناء المعالجة. أعد الرفع وحاول مجدداً.';
  }
  if (text.includes('invalid data found when processing input')) {
    return 'ملف الفيديو تالف أو غير مدعوم. جرّب صيغة MP4 أو MOV قياسية.';
  }
  if (text.includes('no space left on device')) {
    return 'مساحة التخزين على السيرفر ممتلئة مؤقتاً. حاول لاحقاً أو تواصل مع الدعم.';
  }
  if (text.includes('out of memory') || text.includes('cannot allocate memory')) {
    return 'ذاكرة السيرفر غير كافية لمعالجة هذا الفيديو بهذه الإعدادات. جرّب القص المخصص أو خيار 60 فريم.';
  }
  if (text.includes('conversion failed')) {
    return 'فشل تحويل الفيديو بسبب إعدادات أو ترميز غير متوافق. جرّب وضع 60 فريم أو كتم الصوت.';
  }
  return 'حدث خطأ غير متوقع أثناء المعالجة عبر FFmpeg. تأكد من سلامة الفيديو وحاول مجدداً.';
}

function spawnFfmpegJob({ args, expectedDurationSec, onProgress, registerChild }) {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG_BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    if (registerChild) registerChild(child);

    let stderrBuf = '';
    let stdoutRemainder = '';
    let latestFps = 0;
    let latestSpeed = '';
    let latestOutTimeSec = 0;
    let aborted = false;

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdoutRemainder += chunk;
      const lines = stdoutRemainder.split(/\r?\n/);
      stdoutRemainder = lines.pop() || '';

      for (const line of lines) {
        const idx = line.indexOf('=');
        if (idx === -1) continue;
        const key = line.slice(0, idx).trim();
        const val = line.slice(idx + 1).trim();

        if (key === 'fps') {
          const f = parseFloat(val);
          if (Number.isFinite(f)) latestFps = f;
        } else if (key === 'speed') {
          latestSpeed = val;
        } else if (key === 'out_time_us' || key === 'out_time_ms') {
          const num = parseInt(val, 10);
          if (Number.isFinite(num) && num >= 0) {
            latestOutTimeSec = num / 1_000_000;
          }
        } else if (key === 'progress') {
          const rawPct = expectedDurationSec > 0
            ? (latestOutTimeSec / expectedDurationSec) * 100
            : 0;
          const percent = val === 'end'
            ? 100
            : Math.min(99, Math.max(0, Number(rawPct.toFixed(1))));
          if (onProgress) {
            onProgress({
              percent,
              fps: latestFps,
              speed: latestSpeed || '—',
              outTimeSec: Number(latestOutTimeSec.toFixed(2)),
              done: val === 'end',
            });
          }
        }
      }
    });

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      if (stderrBuf.length < 24000) {
        stderrBuf += chunk;
      }
    });

    child.on('error', (err) => {
      reject({ code: -1, stderr: err.message, killed: aborted });
    });

    child.on('close', (code, signal) => {
      if (signal === 'SIGTERM' || signal === 'SIGKILL') {
        aborted = true;
      }
      if (code === 0) {
        resolve({ stderr: stderrBuf });
      } else {
        reject({ code, signal, stderr: stderrBuf, killed: aborted });
      }
    });
  });
}

function safeBaseName(filename) {
  const base = path.basename(filename || 'video.mp4', path.extname(filename || 'video.mp4'));
  const cleaned = base
    .replace(/[^\u0600-\u06FFa-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 60);
  return cleaned || 'samer_top_video';
}

module.exports = {
  PRESETS,
  CPU_COUNT,
  DEFAULT_THREADS,
  detectCapabilities,
  probeVideo,
  normalizeOptions,
  buildFfmpegArgs,
  buildDisplayCommand,
  estimateOutputDuration,
  translateFfmpegError,
  spawnFfmpegJob,
  safeBaseName,
};
