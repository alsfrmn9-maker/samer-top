/* =========================================================
   Samer Top (سامر توب) S 1.6.1 — Frontend Application
   ========================================================= */

(() => {
  'use strict';

  const CLIENT_VERSION = 'S 1.6.1';
  const CLIENT_BUILD_HASH = 's161-20261225-001';
  const WHATSAPP_URL = 'https://wa.me/9647519350835';
  const WHATSAPP_DISPLAY = '+96407519350835';
  const HISTORY_KEY = 'samer_top_session_history_v1';

  const PRESET_DEFAULTS = {
    fps60: {
      id: 'fps60',
      label: '60 فريم (موصى به)',
      fps: 60,
      unsharp: '3:3:0.4:3:3:0.4',
      tmix: false,
      crf: 19,
      gop: 60,
      x264Preset: 'veryfast',
      itsscale: 2,
      outName: 'output.mp4',
    },
    fps120: {
      id: 'fps120',
      label: '120 فريم (الأساسي)',
      fps: 120,
      unsharp: '3:3:0.3:3:3:0.3',
      tmix: false,
      crf: 22,
      gop: 120,
      x264Preset: 'ultrafast',
      itsscale: 2,
      outName: 'output_120.mp4',
    },
    fps120_blend: {
      id: 'fps120_blend',
      label: '120 فريم مع تنعيم وحدّة',
      fps: 120,
      unsharp: '3:3:0.35:3:3:0.35',
      tmix: true,
      crf: 22,
      gop: 120,
      x264Preset: 'ultrafast',
      itsscale: 2,
      outName: 'output_120_blend.mp4',
    },
  };

  const ALLOWED_EXTENSIONS = /\.(mp4|mov|mkv|webm|avi|m4v|ts|mts|wmv|flv|3gp)$/i;

  const state = {
    maxFileSizeMB: 500,
    ffmpegReady: false,
    selectedFile: null,
    selectedObjectUrl: null,
    activePreset: 'fps60',
    audioMode: 'keep',
    audioOffsetSec: 0,
    trimEnabled: false,
    trimStartSec: 0,
    trimDurationSec: 10,
    crf: 19,
    tmix: false,
    faststart: true,
    itsscale: 2,
    isBusy: false,
    currentJobId: null,
    currentXhr: null,
    currentSse: null,
    timerInterval: null,
    jobStartedAt: 0,
    history: [],
    afterAudioEnabled: false,
  };

  // DOM helper
  const $ = (id) => document.getElementById(id);

  // Elements
  const els = {
    clientVersionBadge: $('clientVersionBadge'),
    helpBtn: $('helpBtn'),
    checkUpdateBtn: $('checkUpdateBtn'),
    checkUpdateLabel: $('checkUpdateLabel'),
    serverStatusChip: $('serverStatusChip'),
    serverStatusText: $('serverStatusText'),
    ffmpegStatusChip: $('ffmpegStatusChip'),
    ffmpegStatusText: $('ffmpegStatusText'),
    encoderStatusChip: $('encoderStatusChip'),
    maxSizeValue: $('maxSizeValue'),
    uploadLimitHint: $('uploadLimitHint'),
    queueStatusText: $('queueStatusText'),

    heroStartBtn: $('heroStartBtn'),
    videoFileInput: $('videoFileInput'),
    dropZone: $('dropZone'),
    browseFileBtn: $('browseFileBtn'),
    clearFileBtn: $('clearFileBtn'),
    videoMetaPanel: $('videoMetaPanel'),
    metaFileName: $('metaFileName'),
    metaFileType: $('metaFileType'),
    metaResolution: $('metaResolution'),
    metaDuration: $('metaDuration'),
    metaSize: $('metaSize'),
    metaFps: $('metaFps'),

    presetCards: Array.from(document.querySelectorAll('.preset-card')),
    audioButtons: Array.from(document.querySelectorAll('[data-audio]')),
    audioOffsetControl: $('audioOffsetControl'),
    audioOffsetRange: $('audioOffsetRange'),
    audioOffsetNumber: $('audioOffsetNumber'),
    audioOffsetValue: $('audioOffsetValue'),

    trimEnabledToggle: $('trimEnabledToggle'),
    quickTrim10Btn: $('quickTrim10Btn'),
    quickTrimClearBtn: $('quickTrimClearBtn'),
    trimInputs: $('trimInputs'),
    trimStartInput: $('trimStartInput'),
    trimDurationInput: $('trimDurationInput'),

    crfRange: $('crfRange'),
    crfValue: $('crfValue'),
    itsscaleSelect: $('itsscaleSelect'),
    itsscaleBadge: $('itsscaleBadge'),
    tmixToggle: $('tmixToggle'),
    faststartToggle: $('faststartToggle'),
    cmdPreviewText: $('cmdPreviewText'),
    copyCmdBtn: $('copyCmdBtn'),

    startProcessBtn: $('startProcessBtn'),
    startProcessLabel: $('startProcessLabel'),

    idleState: $('idleState'),
    activeProgress: $('activeProgress'),
    errorState: $('errorState'),
    errorMessageText: $('errorMessageText'),
    dismissErrorBtn: $('dismissErrorBtn'),
    elapsedTimer: $('elapsedTimer'),
    stageUpload: $('stageUpload'),
    stageProbe: $('stageProbe'),
    stageEncode: $('stageEncode'),
    stageDone: $('stageDone'),
    progressStageText: $('progressStageText'),
    progressPercentText: $('progressPercentText'),
    progressTrack: $('progressTrack'),
    progressFill: $('progressFill'),
    metricSpeed: $('metricSpeed'),
    metricFps: $('metricFps'),
    metricEta: $('metricEta'),
    cancelJobBtn: $('cancelJobBtn'),

    resultCard: $('resultCard'),
    viewSliderBtn: $('viewSliderBtn'),
    viewSideBtn: $('viewSideBtn'),
    compareSliderStage: $('compareSliderStage'),
    compareSideStage: $('compareSideStage'),
    beforeVideo: $('beforeVideo'),
    afterVideo: $('afterVideo'),
    beforeOverlay: $('beforeOverlay'),
    compareDivider: $('compareDivider'),
    compareRange: $('compareRange'),
    sideBeforeVideo: $('sideBeforeVideo'),
    sideAfterVideo: $('sideAfterVideo'),
    sliderPlaybackBar: $('sliderPlaybackBar'),
    syncPlayPauseBtn: $('syncPlayPauseBtn'),
    syncRestartBtn: $('syncRestartBtn'),
    toggleAudioPreviewBtn: $('toggleAudioPreviewBtn'),
    deltaFps: $('deltaFps'),
    deltaSize: $('deltaSize'),
    deltaRes: $('deltaRes'),
    deltaDur: $('deltaDur'),
    directLinkInput: $('directLinkInput'),
    copyDirectLinkBtn: $('copyDirectLinkBtn'),
    downloadResultBtn: $('downloadResultBtn'),
    newVideoBtn: $('newVideoBtn'),

    historyEmpty: $('historyEmpty'),
    historyList: $('historyList'),
    clearHistoryBtn: $('clearHistoryBtn'),

    helpModal: $('helpModal'),
    closeHelpModal: $('closeHelpModal'),
    closeHelpModalFooter: $('closeHelpModalFooter'),
    modalTabs: Array.from(document.querySelectorAll('.modal-tab')),
    tabPanes: Array.from(document.querySelectorAll('.tab-pane')),

    updateModal: $('updateModal'),
    updateModalMessage: $('updateModalMessage'),
    updateVersionMeta: $('updateVersionMeta'),
    closeUpdateModal: $('closeUpdateModal'),
    closeUpdateModalFooter: $('closeUpdateModalFooter'),

    toastContainer: $('toastContainer'),
  };

  // ---------- Utility helpers ----------
  function showToast(message, type = 'info', duration = 3800) {
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    els.toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => el.remove(), 220);
    }, duration);
  }

  function formatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b <= 0) return '0 B';
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function formatDuration(sec) {
    const total = Math.max(0, Math.floor(Number(sec || 0)));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  async function copyText(text, successMsg = 'تم النسخ بنجاح') {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg, 'success');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(successMsg, 'success');
    }
  }

  // ---------- Server Health ----------
  async function refreshHealth() {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();

      state.maxFileSizeMB = Number(data.maxFileSizeMB || 500);
      state.ffmpegReady = Boolean(data.ffmpegReady && data.ffprobeReady);

      setStatusDot(els.serverStatusChip, 'ready');
      els.serverStatusText.textContent = 'Server Online';

      if (state.ffmpegReady) {
        setStatusDot(els.ffmpegStatusChip, 'ready');
        els.ffmpegStatusText.textContent = 'FFmpeg Ready';
      } else {
        setStatusDot(els.ffmpegStatusChip, 'error');
        els.ffmpegStatusText.textContent = 'FFmpeg غير جاهز';
      }

      const encLabel = data.hwAccel?.available
        ? data.hwAccel.label
        : `libx264 (${data.threads || 1} threads)`;
      els.encoderStatusChip.textContent = encLabel;

      els.maxSizeValue.textContent = `${state.maxFileSizeMB}MB`;
      els.uploadLimitHint.textContent = `حتى ${state.maxFileSizeMB}MB • MP4, MOV, MKV, WebM`;

      const active = data.queue?.active || 0;
      const waiting = data.queue?.waiting || 0;
      els.queueStatusText.textContent = active > 0 || waiting > 0
        ? `الطابور: ${active} قيد المعالجة • ${waiting} انتظار`
        : 'الطابور: جاهز';
    } catch {
      setStatusDot(els.serverStatusChip, 'error');
      els.serverStatusText.textContent = 'السيرفر غير متصل';
      setStatusDot(els.ffmpegStatusChip, 'error');
      els.ffmpegStatusText.textContent = 'FFmpeg غير متاح';
    }
  }

  function setStatusDot(chip, status) {
    const dot = chip.querySelector('.status-dot');
    if (!dot) return;
    dot.className = 'status-dot';
    dot.classList.add(status === 'ready' ? 'dot-ready' : (status === 'error' ? 'dot-error' : 'dot-pending'));
  }

  // ---------- Command Preview ----------
  function buildCommandPreview() {
    const p = PRESET_DEFAULTS[state.activePreset];
    const parts = ['ffmpeg', '-y'];
    if (state.trimEnabled && state.trimStartSec > 0) {
      parts.push('-ss', String(state.trimStartSec));
    }
    if (Number(state.itsscale) !== 1) {
      parts.push('-itsscale', String(state.itsscale));
    }
    parts.push('-i', 'input.mp4');

    if (state.audioMode === 'offset' && Math.abs(state.audioOffsetSec) >= 0.01) {
      if (state.trimEnabled && state.trimStartSec > 0) {
        parts.push('-ss', String(state.trimStartSec));
      }
      if (Number(state.itsscale) !== 1) {
        parts.push('-itsscale', String(state.itsscale));
      }
      parts.push('-itsoffset', String(state.audioOffsetSec), '-i', 'input.mp4', '-map', '0:v:0', '-map', '1:a:0?');
    }

    const filters = [`fps=${p.fps}`];
    if (state.tmix) {
      filters.push("tmix=frames=3:weights='1 2 1'");
    }
    filters.push(`unsharp=${p.unsharp}`);
    parts.push('-vf', `"${filters.join(',')}"`);

    if (state.trimEnabled && state.trimDurationSec > 0) {
      parts.push('-t', String(state.trimDurationSec));
    }

    parts.push(
      '-c:v', 'libx264',
      '-preset', p.x264Preset,
      '-crf', String(state.crf),
      '-g', String(p.gop),
      '-color_primaries', 'bt709',
      '-color_trc', 'bt709',
      '-colorspace', 'bt709'
    );

    if (state.faststart) {
      parts.push('-movflags', '+faststart');
    }
    parts.push('-pix_fmt', 'yuv420p');

    if (state.audioMode === 'mute') {
      parts.push('-an');
    } else {
      parts.push('-c:a', 'aac', '-b:a', '192k');
    }

    parts.push(p.outName);
    els.cmdPreviewText.textContent = parts.join(' ');
  }

  // ---------- Preset & Control Handlers ----------
  function selectPreset(presetId) {
    const p = PRESET_DEFAULTS[presetId];
    if (!p) return;
    state.activePreset = presetId;
    state.crf = p.crf;
    state.tmix = p.tmix;
    state.itsscale = p.itsscale;

    els.presetCards.forEach((card) => {
      const isActive = card.dataset.preset === presetId;
      card.classList.toggle('active', isActive);
      card.setAttribute('aria-checked', String(isActive));
    });

    els.crfRange.value = String(p.crf);
    els.crfValue.textContent = String(p.crf);
    els.tmixToggle.checked = p.tmix;
    els.itsscaleSelect.value = String(p.itsscale);
    els.itsscaleBadge.textContent = `${p.itsscale}x`;

    buildCommandPreview();
  }

  function updatePrimaryButtonLabel() {
    if (state.isBusy) {
      els.startProcessLabel.textContent = 'جارٍ المعالجة حالياً...';
      els.startProcessBtn.disabled = true;
      return;
    }
    els.startProcessBtn.disabled = false;
    els.startProcessLabel.textContent = state.selectedFile
      ? 'ابدأ ضغط ومعالجة الفيديو الآن'
      : 'اضغط واختَر الفيديو للبدء';
  }

  // ---------- File Validation & Selection ----------
  function validateFile(file) {
    if (!file) return 'لم يتم اختيار أي ملف.';
    const isVideoMime = String(file.type || '').startsWith('video/');
    const hasVideoExt = ALLOWED_EXTENSIONS.test(file.name || '');
    if (!isVideoMime && !hasVideoExt) {
      return 'صيغة الملف غير مدعومة. يرجى اختيار فيديو (MP4, MOV, MKV, WebM, AVI).';
    }
    const maxBytes = state.maxFileSizeMB * 1024 * 1024;
    if (file.size > maxBytes) {
      return `حجم الملف (${formatBytes(file.size)}) يتجاوز الحد الأقصى المسموح (${state.maxFileSizeMB}MB).`;
    }
    if (file.size === 0) {
      return 'ملف الفيديو فارغ أو غير قابل للقراءة.';
    }
    return null;
  }

  function handleFileSelected(file) {
    const err = validateFile(file);
    if (err) {
      showToast(err, 'error', 5000);
      return;
    }

    if (state.selectedObjectUrl) {
      URL.revokeObjectURL(state.selectedObjectUrl);
    }

    state.selectedFile = file;
    state.selectedObjectUrl = URL.createObjectURL(file);

    els.metaFileName.textContent = file.name;
    els.metaFileType.textContent = file.type || 'video/*';
    els.metaSize.textContent = formatBytes(file.size);
    els.metaResolution.textContent = 'جارٍ القراءة...';
    els.metaDuration.textContent = 'جارٍ القراءة...';
    els.metaFps.textContent = 'سيُفحص بالسيرفر';
    els.videoMetaPanel.classList.remove('hidden');

    // Quick local metadata read via detached <video>
    const probeEl = document.createElement('video');
    probeEl.preload = 'metadata';
    probeEl.muted = true;
    probeEl.src = state.selectedObjectUrl;
    probeEl.onloadedmetadata = () => {
      const w = probeEl.videoWidth;
      const h = probeEl.videoHeight;
      els.metaResolution.textContent = w && h ? `${w}×${h}` : 'غير متوفر';
      els.metaDuration.textContent = Number.isFinite(probeEl.duration)
        ? formatDuration(probeEl.duration)
        : 'غير متوفر';
    };
    probeEl.onerror = () => {
      els.metaResolution.textContent = 'سيُفحص بالسيرفر';
      els.metaDuration.textContent = 'سيُفحص بالسيرفر';
    };

    updatePrimaryButtonLabel();
    showToast(`تم اختيار الفيديو: ${file.name}`, 'success');
  }

  function clearSelectedFile() {
    if (state.selectedObjectUrl) {
      URL.revokeObjectURL(state.selectedObjectUrl);
      state.selectedObjectUrl = null;
    }
    state.selectedFile = null;
    els.videoFileInput.value = '';
    els.videoMetaPanel.classList.add('hidden');
    updatePrimaryButtonLabel();
  }

  // ---------- Stage UI & Timer ----------
  function setStageVisual(stageKey) {
    const order = ['upload', 'probe', 'encode', 'done'];
    const idx = order.indexOf(stageKey);
    const map = {
      upload: els.stageUpload,
      probe: els.stageProbe,
      encode: els.stageEncode,
      done: els.stageDone,
    };
    order.forEach((key, i) => {
      const el = map[key];
      el.classList.remove('active', 'done');
      if (i < idx) el.classList.add('done');
      else if (i === idx) el.classList.add('active');
    });
  }

  function setProgress(pct, label) {
    const clamped = Math.max(0, Math.min(100, Number(pct || 0)));
    els.progressFill.style.width = `${clamped}%`;
    els.progressTrack.setAttribute('aria-valuenow', String(Math.round(clamped)));
    els.progressPercentText.textContent = `${Math.round(clamped)}%`;
    if (label) els.progressStageText.textContent = label;
  }

  function startTimer() {
    stopTimer();
    state.jobStartedAt = Date.now();
    els.elapsedTimer.textContent = '00:00';
    state.timerInterval = setInterval(() => {
      const sec = Math.floor((Date.now() - state.jobStartedAt) / 1000);
      els.elapsedTimer.textContent = formatDuration(sec);
    }, 500);
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  function showErrorBox(msg) {
    stopTimer();
    state.isBusy = false;
    state.currentJobId = null;
    state.currentXhr = null;
    closeSse();
    els.activeProgress.classList.add('hidden');
    els.idleState.classList.add('hidden');
    els.errorState.classList.remove('hidden');
    els.errorMessageText.textContent = msg;
    updatePrimaryButtonLabel();
    refreshHealth();
  }

  function closeSse() {
    if (state.currentSse) {
      state.currentSse.close();
      state.currentSse = null;
    }
  }

  // ---------- Start Processing Flow ----------
  function triggerStartOrPick() {
    if (state.isBusy) return;
    if (!state.selectedFile) {
      els.videoFileInput.click();
      return;
    }
    startUploadAndProcess();
  }

  function startUploadAndProcess() {
    if (!state.selectedFile) return;

    const options = {
      preset: state.activePreset,
      audioMode: state.audioMode,
      audioOffsetSec: state.audioOffsetSec,
      trimEnabled: state.trimEnabled,
      trimStartSec: state.trimStartSec,
      trimDurationSec: state.trimDurationSec,
      crf: state.crf,
      tmix: state.tmix,
      faststart: state.faststart,
      itsscale: state.itsscale,
    };

    const formData = new FormData();
    formData.append('video', state.selectedFile);
    formData.append('options', JSON.stringify(options));

    state.isBusy = true;
    updatePrimaryButtonLabel();
    els.errorState.classList.add('hidden');
    els.idleState.classList.add('hidden');
    els.activeProgress.classList.remove('hidden');
    els.metricSpeed.textContent = '—';
    els.metricFps.textContent = '—';
    els.metricEta.textContent = '—';
    setStageVisual('upload');
    setProgress(0, 'جارٍ رفع الفيديو إلى السيرفر...');
    startTimer();

    // Smooth scroll to progress on mobile
    if (window.innerWidth <= 1060) {
      els.activeProgress.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    const xhr = new XMLHttpRequest();
    state.currentXhr = xhr;
    xhr.open('POST', '/api/jobs', true);

    xhr.upload.onprogress = (ev) => {
      if (!ev.lengthComputable) return;
      const pct = (ev.loaded / ev.total) * 100;
      const overall = Math.min(25, pct * 0.25);
      setProgress(overall, `جارٍ الرفع... (${Math.round(pct)}%)`);
    };

    xhr.onload = () => {
      state.currentXhr = null;
      let payload;
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {
        payload = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && payload?.ok && payload.job?.id) {
        state.currentJobId = payload.job.id;
        setStageVisual('probe');
        setProgress(26, 'تم الرفع! جارٍ الفحص عبر ffprobe...');
        subscribeJobEvents(payload.job.id);
        refreshHealth();
      } else {
        showErrorBox(payload?.error || 'فشل رفع الفيديو إلى السيرفر.');
      }
    };

    xhr.onerror = () => {
      state.currentXhr = null;
      showErrorBox('انقطع الاتصال بالسيرفر أثناء الرفع. تحقق من الشبكة وحاول مجدداً.');
    };

    xhr.onabort = () => {
      state.currentXhr = null;
      stopTimer();
      state.isBusy = false;
      els.activeProgress.classList.add('hidden');
      els.idleState.classList.remove('hidden');
      updatePrimaryButtonLabel();
      showToast('تم إلغاء الرفع.', 'info');
    };

    xhr.send(formData);
  }

  function subscribeJobEvents(jobId) {
    closeSse();
    const es = new EventSource(`/api/jobs/${encodeURIComponent(jobId)}/events`);
    state.currentSse = es;

    es.onmessage = (event) => {
      let job;
      try {
        job = JSON.parse(event.data);
      } catch {
        return;
      }
      applyJobSnapshot(job);
    };

    es.onerror = () => {
      // Fallback polling if SSE temporarily drops
      closeSse();
      if (state.isBusy && state.currentJobId === jobId) {
        pollJobFallback(jobId);
      }
    };
  }

  async function pollJobFallback(jobId) {
    if (!state.isBusy || state.currentJobId !== jobId) return;
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, { cache: 'no-store' });
      const data = await res.json();
      if (data?.ok && data.job) {
        applyJobSnapshot(data.job);
        if (['queued', 'probing', 'processing', 'finalizing'].includes(data.job.status)) {
          setTimeout(() => pollJobFallback(jobId), 1500);
        }
      }
    } catch {
      setTimeout(() => pollJobFallback(jobId), 2000);
    }
  }

  function applyJobSnapshot(job) {
    if (job.inputProbe) {
      els.metaResolution.textContent = job.inputProbe.resolution || '—';
      els.metaDuration.textContent = formatDuration(job.inputProbe.duration);
      els.metaFps.textContent = job.inputProbe.fps ? `${job.inputProbe.fps} FPS` : '—';
      els.metaSize.textContent = formatBytes(job.inputProbe.sizeBytes);
    }

    if (job.status === 'queued') {
      setStageVisual('probe');
      setProgress(26, job.stage || 'في طابور المعالجة...');
    } else if (job.status === 'probing') {
      setStageVisual('probe');
      setProgress(28, job.stage || 'فحص الفيديو (ffprobe)...');
    } else if (job.status === 'processing') {
      setStageVisual('encode');
      const scaled = 30 + (Number(job.progress || 0) * 0.65);
      setProgress(scaled, job.stage || 'جارٍ المعالجة عبر FFmpeg...');
      els.metricSpeed.textContent = job.speed || '—';
      els.metricFps.textContent = job.fps ? `${job.fps} fps` : '—';
      els.metricEta.textContent = job.etaSec ? formatDuration(job.etaSec) : '—';
    } else if (job.status === 'finalizing') {
      setStageVisual('done');
      setProgress(97, job.stage || 'تجهيز الرابط المباشر...');
    } else if (job.status === 'completed') {
      stopTimer();
      closeSse();
      setStageVisual('done');
      setProgress(100, 'اكتملت المعالجة بنجاح!');
      els.metricEta.textContent = '00:00';
      state.isBusy = false;
      state.currentJobId = null;
      updatePrimaryButtonLabel();
      showResult(job);
      addToHistory(job);
      refreshHealth();
      showToast('تمت معالجة الفيديو بنجاح!', 'success');
    } else if (job.status === 'cancelled') {
      stopTimer();
      closeSse();
      state.isBusy = false;
      state.currentJobId = null;
      els.activeProgress.classList.add('hidden');
      els.idleState.classList.remove('hidden');
      updatePrimaryButtonLabel();
      refreshHealth();
      showToast('تم إلغاء المعالجة وحذف الملفات المؤقتة.', 'info');
    } else if (job.status === 'failed') {
      showErrorBox(job.error || 'حدث خطأ أثناء معالجة الفيديو.');
    }
  }

  async function cancelCurrentJob() {
    if (state.currentXhr) {
      state.currentXhr.abort();
      return;
    }
    if (!state.currentJobId) return;
    els.cancelJobBtn.disabled = true;
    try {
      await fetch(`/api/jobs/${encodeURIComponent(state.currentJobId)}/cancel`, { method: 'POST' });
    } catch {
      showToast('تعذر إرسال طلب الإلغاء، حاول مجدداً.', 'error');
    } finally {
      els.cancelJobBtn.disabled = false;
    }
  }

  // ---------- Result & Before/After ----------
  function showResult(job) {
    const absUrl = `${window.location.origin}${job.outputUrl}`;
    const downloadUrl = `${job.outputUrl}?download=1`;

    els.resultCard.classList.remove('hidden');
    els.directLinkInput.value = absUrl;
    els.downloadResultBtn.href = downloadUrl;
    els.downloadResultBtn.setAttribute('download', job.downloadName || 'samer_top.mp4');

    // Delta stats
    const inFps = job.inputProbe?.fps || '—';
    const outFps = job.outputProbe?.fps || '—';
    els.deltaFps.textContent = `${inFps} → ${outFps}`;
    els.deltaSize.textContent = `${formatBytes(job.inputProbe?.sizeBytes)} → ${formatBytes(job.outputProbe?.sizeBytes)}`;
    els.deltaRes.textContent = job.outputProbe?.resolution || '—';
    els.deltaDur.textContent = `${formatDuration(job.inputProbe?.duration)} → ${formatDuration(job.outputProbe?.duration)}`;

    // Load videos into Before / After players
    const beforeSrc = state.selectedObjectUrl || '';
    const afterSrc = job.outputUrl;

    els.afterVideo.src = afterSrc;
    els.sideAfterVideo.src = afterSrc;
    els.afterVideo.muted = !state.afterAudioEnabled;

    if (beforeSrc) {
      els.beforeVideo.src = beforeSrc;
      els.sideBeforeVideo.src = beforeSrc;
      els.beforeVideo.muted = true;
      els.beforeVideo.currentTime = 0;
    }
    els.afterVideo.currentTime = 0;
    els.compareRange.value = '50';
    updateCompareSlider(50);

    // Try auto-play muted preview smoothly
    Promise.allSettled([
      beforeSrc ? els.beforeVideo.play() : Promise.resolve(),
      els.afterVideo.play(),
    ]).catch(() => {});

    els.resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function updateCompareSlider(percent) {
    const val = Math.max(0, Math.min(100, Number(percent)));
    els.beforeOverlay.style.clipPath = `inset(0 ${100 - val}% 0 0)`;
    els.compareDivider.style.left = `${val}%`;
  }

  // ---------- Session History ----------
  function loadHistory() {
    try {
      const raw = sessionStorage.getItem(HISTORY_KEY);
      state.history = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(state.history)) state.history = [];
    } catch {
      state.history = [];
    }
    renderHistory();
  }

  function saveHistory() {
    try {
      sessionStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
    } catch {
      // Ignore quota errors
    }
  }

  function addToHistory(job) {
    const entry = {
      id: job.id,
      originalName: job.originalName,
      downloadName: job.downloadName,
      presetLabel: job.options?.presetLabel || job.options?.presetId || 'FFmpeg',
      outputUrl: job.outputUrl,
      fps: job.outputProbe?.fps || job.options?.fps || '',
      sizeBytes: job.outputProbe?.sizeBytes || 0,
      duration: job.outputProbe?.duration || 0,
      createdAt: Date.now(),
    };
    state.history.unshift(entry);
    if (state.history.length > 20) state.history.length = 20;
    saveHistory();
    renderHistory();
  }

  function renderHistory() {
    els.historyList.innerHTML = '';
    if (state.history.length === 0) {
      els.historyEmpty.classList.remove('hidden');
      els.clearHistoryBtn.classList.add('hidden');
      return;
    }

    els.historyEmpty.classList.add('hidden');
    els.clearHistoryBtn.classList.remove('hidden');

    for (const item of state.history) {
      const li = document.createElement('li');
      li.className = 'history-item';

      const info = document.createElement('div');
      info.className = 'history-info';

      const name = document.createElement('span');
      name.className = 'history-name';
      name.textContent = item.originalName;

      const meta = document.createElement('span');
      meta.className = 'history-meta mono';
      meta.textContent = `${item.presetLabel} • ${item.fps} FPS • ${formatBytes(item.sizeBytes)} • ${formatDuration(item.duration)}`;

      info.append(name, meta);

      const actions = document.createElement('div');
      actions.className = 'history-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn-mini';
      copyBtn.textContent = 'نسخ الرابط';
      copyBtn.onclick = () => copyText(`${window.location.origin}${item.outputUrl}`, 'تم نسخ الرابط المباشر');

      const dlLink = document.createElement('a');
      dlLink.className = 'btn-mini';
      dlLink.href = `${item.outputUrl}?download=1`;
      dlLink.download = item.downloadName || 'samer_top.mp4';
      dlLink.textContent = 'تحميل';

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-text-danger';
      delBtn.textContent = 'حذف';
      delBtn.onclick = async () => {
        try {
          await fetch(`/api/jobs/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
        } catch {
          // Ignore
        }
        state.history = state.history.filter((x) => x.id !== item.id);
        saveHistory();
        renderHistory();
      };

      actions.append(copyBtn, dlLink, delBtn);
      li.append(info, actions);
      els.historyList.appendChild(li);
    }
  }

  // ---------- Live Update Checker ----------
  async function purgeClientCaches() {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(async (reg) => {
        try {
          reg.active?.postMessage({ type: 'CLEAR_CACHE' });
          await reg.unregister();
        } catch {
          // Ignore
        }
      }));
    }
  }

  async function checkForUpdates() {
    els.checkUpdateBtn.classList.add('is-checking');
    els.checkUpdateBtn.disabled = true;
    els.checkUpdateLabel.textContent = 'جارٍ الفحص...';

    try {
      const res = await fetch(`/api/version?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const release = await res.json();

      const serverVersion = String(release.latestVersion || '').trim();
      const serverHash = String(release.buildHash || '').trim();

      const hasUpdate = (serverVersion && serverVersion !== CLIENT_VERSION)
        || (serverHash && serverHash !== CLIENT_BUILD_HASH);

      if (hasUpdate) {
        els.updateModalMessage.textContent = `تم العثور على تحديث جديد (${serverVersion})! جارٍ مسح الكاش القديم وتحديث التطبيق تلقائياً...`;
        els.updateVersionMeta.textContent = '';
        [
          ['الإصدار الحالي:', `${CLIENT_VERSION} (${CLIENT_BUILD_HASH})`],
          ['الإصدار الجديد:', `${serverVersion} (${serverHash})`],
          ...(release.notes ? [['ملاحظات:', release.notes]] : []),
        ].forEach(([label, val]) => {
          const row = document.createElement('div');
          const strong = document.createElement('span');
          strong.textContent = `${label} `;
          const bdi = document.createElement('bdi');
          bdi.setAttribute('dir', 'ltr');
          bdi.textContent = val;
          row.append(strong, bdi);
          els.updateVersionMeta.appendChild(row);
        });
        els.updateModal.classList.remove('hidden');
        showToast(`يتوفر تحديث جديد: ${serverVersion}`, 'success', 3500);

        await purgeClientCaches();
        setTimeout(() => {
          const url = new URL(window.location.href);
          url.searchParams.set('v', serverHash || String(Date.now()));
          window.location.replace(url.toString());
        }, 1600);
      } else {
        els.updateModalMessage.textContent = 'لا يوجد تحديث حالياً، تواصل معنا';
        els.updateVersionMeta.textContent = '';
        [
          ['أنت تستخدم أحدث إصدار من سامر توب:', CLIENT_VERSION],
          ['Build:', CLIENT_BUILD_HASH],
          ['واتساب الدعم المباشر:', WHATSAPP_DISPLAY],
        ].forEach(([label, val]) => {
          const row = document.createElement('div');
          const strong = document.createElement('span');
          strong.textContent = `${label} `;
          const bdi = document.createElement('bdi');
          bdi.setAttribute('dir', 'ltr');
          bdi.textContent = val;
          row.append(strong, bdi);
          els.updateVersionMeta.appendChild(row);
        });
        els.updateModal.classList.remove('hidden');
        showToast('لا يوجد تحديث حالياً، تواصل معنا', 'info');
      }
    } catch {
      showToast('تعذر التحقق من التحديث الآن. تأكد من اتصال السيرفر.', 'error');
    } finally {
      els.checkUpdateBtn.classList.remove('is-checking');
      els.checkUpdateBtn.disabled = false;
      els.checkUpdateLabel.textContent = 'تحديث';
    }
  }

  // ---------- Modals ----------
  function openModal(el) {
    el.classList.remove('hidden');
  }

  function closeModal(el) {
    el.classList.add('hidden');
  }

  // ---------- Wire Event Listeners ----------
  function bindEvents() {
    // File picking & drag/drop
    els.heroStartBtn.addEventListener('click', () => {
      document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
      if (!state.selectedFile) {
        setTimeout(() => els.videoFileInput.click(), 220);
      }
    });

    els.browseFileBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      els.videoFileInput.click();
    });

    els.dropZone.addEventListener('click', () => els.videoFileInput.click());
    els.dropZone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        els.videoFileInput.click();
      }
    });

    ['dragenter', 'dragover'].forEach((evt) => {
      els.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.dropZone.classList.add('drag-over');
      });
    });

    ['dragleave', 'drop'].forEach((evt) => {
      els.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.dropZone.classList.remove('drag-over');
      });
    });

    els.dropZone.addEventListener('drop', (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (file) handleFileSelected(file);
    });

    els.videoFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) handleFileSelected(file);
    });

    els.clearFileBtn.addEventListener('click', clearSelectedFile);

    // Presets
    els.presetCards.forEach((card) => {
      card.addEventListener('click', () => selectPreset(card.dataset.preset));
    });

    // Audio options
    els.audioButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.audioMode = btn.dataset.audio;
        els.audioButtons.forEach((b) => b.classList.toggle('active', b === btn));
        els.audioOffsetControl.classList.toggle('hidden', state.audioMode !== 'offset');
        buildCommandPreview();
      });
    });

    const syncOffset = (val) => {
      const num = Math.max(-10, Math.min(10, Number(val) || 0));
      state.audioOffsetSec = Number(num.toFixed(2));
      els.audioOffsetRange.value = String(Math.max(-2, Math.min(2, state.audioOffsetSec)));
      els.audioOffsetNumber.value = String(state.audioOffsetSec);
      els.audioOffsetValue.textContent = `${state.audioOffsetSec >= 0 ? '+' : ''}${state.audioOffsetSec.toFixed(2)}s`;
      buildCommandPreview();
    };
    els.audioOffsetRange.addEventListener('input', (e) => syncOffset(e.target.value));
    els.audioOffsetNumber.addEventListener('input', (e) => syncOffset(e.target.value));

    // Trim options
    const syncTrimUI = () => {
      els.trimEnabledToggle.checked = state.trimEnabled;
      els.trimInputs.classList.toggle('hidden', !state.trimEnabled);
      els.trimStartInput.value = String(state.trimStartSec);
      els.trimDurationInput.value = String(state.trimDurationSec);
      els.quickTrim10Btn.classList.toggle('active', state.trimEnabled && state.trimStartSec === 0 && state.trimDurationSec === 10);
      els.quickTrimClearBtn.classList.toggle('active', !state.trimEnabled);
      buildCommandPreview();
    };

    els.trimEnabledToggle.addEventListener('change', (e) => {
      state.trimEnabled = e.target.checked;
      syncTrimUI();
    });

    els.quickTrim10Btn.addEventListener('click', () => {
      state.trimEnabled = true;
      state.trimStartSec = 0;
      state.trimDurationSec = 10;
      syncTrimUI();
    });

    els.quickTrimClearBtn.addEventListener('click', () => {
      state.trimEnabled = false;
      syncTrimUI();
    });

    els.trimStartInput.addEventListener('input', (e) => {
      state.trimStartSec = Math.max(0, Number(e.target.value) || 0);
      buildCommandPreview();
    });

    els.trimDurationInput.addEventListener('input', (e) => {
      state.trimDurationSec = Math.max(0.5, Number(e.target.value) || 10);
      buildCommandPreview();
    });

    // Advanced options
    els.crfRange.addEventListener('input', (e) => {
      state.crf = Math.round(Number(e.target.value));
      els.crfValue.textContent = String(state.crf);
      buildCommandPreview();
    });

    els.itsscaleSelect.addEventListener('change', (e) => {
      state.itsscale = Number(e.target.value) || 2;
      els.itsscaleBadge.textContent = `${state.itsscale}x`;
      buildCommandPreview();
    });

    els.tmixToggle.addEventListener('change', (e) => {
      state.tmix = e.target.checked;
      buildCommandPreview();
    });

    els.faststartToggle.addEventListener('change', (e) => {
      state.faststart = e.target.checked;
      buildCommandPreview();
    });

    els.copyCmdBtn.addEventListener('click', () => {
      copyText(els.cmdPreviewText.textContent, 'تم نسخ أمر FFmpeg');
    });

    // Main Start / Cancel
    els.startProcessBtn.addEventListener('click', triggerStartOrPick);
    els.cancelJobBtn.addEventListener('click', cancelCurrentJob);
    els.dismissErrorBtn.addEventListener('click', () => {
      els.errorState.classList.add('hidden');
      els.idleState.classList.remove('hidden');
    });

    // Before/After comparison
    els.compareRange.addEventListener('input', (e) => updateCompareSlider(e.target.value));

    els.viewSliderBtn.addEventListener('click', () => {
      els.viewSliderBtn.classList.add('active');
      els.viewSideBtn.classList.remove('active');
      els.compareSliderStage.classList.remove('hidden');
      els.sliderPlaybackBar.classList.remove('hidden');
      els.compareSideStage.classList.add('hidden');
    });

    els.viewSideBtn.addEventListener('click', () => {
      els.viewSideBtn.classList.add('active');
      els.viewSliderBtn.classList.remove('active');
      els.compareSliderStage.classList.add('hidden');
      els.sliderPlaybackBar.classList.add('hidden');
      els.compareSideStage.classList.remove('hidden');
      els.beforeVideo.pause();
      els.afterVideo.pause();
    });

    els.syncPlayPauseBtn.addEventListener('click', () => {
      if (els.afterVideo.paused) {
        if (els.beforeVideo.src) els.beforeVideo.play().catch(() => {});
        els.afterVideo.play().catch(() => {});
      } else {
        els.beforeVideo.pause();
        els.afterVideo.pause();
      }
    });

    els.syncRestartBtn.addEventListener('click', () => {
      els.beforeVideo.currentTime = 0;
      els.afterVideo.currentTime = 0;
      if (els.beforeVideo.src) els.beforeVideo.play().catch(() => {});
      els.afterVideo.play().catch(() => {});
    });

    els.toggleAudioPreviewBtn.addEventListener('click', () => {
      state.afterAudioEnabled = !state.afterAudioEnabled;
      els.afterVideo.muted = !state.afterAudioEnabled;
      els.toggleAudioPreviewBtn.textContent = state.afterAudioEnabled
        ? 'كتم صوت النتيجة'
        : 'تفعيل صوت النتيجة';
    });

    els.copyDirectLinkBtn.addEventListener('click', () => {
      if (els.directLinkInput.value) {
        copyText(els.directLinkInput.value, 'تم نسخ الرابط المباشر للفيديو');
      }
    });

    els.newVideoBtn.addEventListener('click', () => {
      clearSelectedFile();
      els.resultCard.classList.add('hidden');
      els.activeProgress.classList.add('hidden');
      els.idleState.classList.remove('hidden');
      document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
    });

    // Clear history
    els.clearHistoryBtn.addEventListener('click', async () => {
      const items = [...state.history];
      state.history = [];
      saveHistory();
      renderHistory();
      for (const item of items) {
        fetch(`/api/jobs/${encodeURIComponent(item.id)}`, { method: 'DELETE' }).catch(() => {});
      }
      showToast('تم مسح سجل الجلسة.', 'info');
    });

    // Update checker
    els.checkUpdateBtn.addEventListener('click', checkForUpdates);

    // Help modal & tabs
    els.helpBtn.addEventListener('click', () => openModal(els.helpModal));
    els.closeHelpModal.addEventListener('click', () => closeModal(els.helpModal));
    els.closeHelpModalFooter.addEventListener('click', () => closeModal(els.helpModal));
    els.helpModal.addEventListener('click', (e) => {
      if (e.target === els.helpModal) closeModal(els.helpModal);
    });

    els.modalTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const key = tab.dataset.tab;
        els.modalTabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        els.tabPanes.forEach((p) => p.classList.toggle('active', p.dataset.pane === key));
      });
    });

    // Update modal close
    els.closeUpdateModal.addEventListener('click', () => closeModal(els.updateModal));
    els.closeUpdateModalFooter.addEventListener('click', () => closeModal(els.updateModal));
    els.updateModal.addEventListener('click', (e) => {
      if (e.target === els.updateModal) closeModal(els.updateModal);
    });

    // ESC closes modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal(els.helpModal);
        closeModal(els.updateModal);
      }
    });
  }

  // ---------- Register Service Worker ----------
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
    }
  }

  // ---------- Init ----------
  function init() {
    els.clientVersionBadge.textContent = CLIENT_VERSION;
    bindEvents();
    selectPreset('fps60');
    loadHistory();
    refreshHealth();
    setInterval(refreshHealth, 15000);
    registerServiceWorker();
  }

  init();
})();
