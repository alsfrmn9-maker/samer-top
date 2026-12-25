/* =========================================================
   Samer Top (سامر توب) S 1.7.0 — Frontend Application
   ========================================================= */

(() => {
  'use strict';

  const CLIENT_VERSION = 'S 1.7.0';

  const PRESET_DEFAULTS = {
    fps60: {
      id: 'fps60',
      label: '60 فريم',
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
      label: '120 فريم',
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
      label: '120 فريم ناعم',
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
  const HISTORY_KEY = 'samer_top_session_history_v1';

  const state = {
    maxFileSizeMB: 1024,
    maxUploadLabel: '1GB',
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
    currentCommand: '',
    isBusy: false,
    currentJobId: null,
    currentXhr: null,
    currentSse: null,
    timerInterval: null,
    jobStartedAt: 0,
    history: [],
    afterAudioEnabled: false,
    credits: {
      credits: 0,
      costPerJob: 3,
      freeLimit: 3,
      freeUsed: 0,
      freeRemaining: 3,
      subscriptionStatus: 'free',
      subscriptionLabel: 'مجاني اليوم',
      canProcess: true,
      nextResetBaghdad: '',
    },
  };

  const $ = (id) => document.getElementById(id);

  const els = {
    clientVersionBadge: $('clientVersionBadge'),
    helpBtn: $('helpBtn'),
    serverStatusChip: $('serverStatusChip'),
    serverStatusText: $('serverStatusText'),
    engineStatusChip: $('engineStatusChip'),
    engineStatusText: $('engineStatusText'),
    maxSizeValue: $('maxSizeValue'),
    uploadLimitHint: $('uploadLimitHint'),
    queueStatusText: $('queueStatusText'),

    // Credits & activation
    subscriptionBadge: $('subscriptionBadge'),
    creditsBalanceValue: $('creditsBalanceValue'),
    freeRemainingValue: $('freeRemainingValue'),
    nextResetText: $('nextResetText'),
    redeemForm: $('redeemForm'),
    activationCodeInput: $('activationCodeInput'),
    redeemSubmitBtn: $('redeemSubmitBtn'),
    redeemFeedback: $('redeemFeedback'),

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

  function formatLimitLabel(mb) {
    if (mb >= 1024 && mb % 1024 === 0) return `${mb / 1024}GB`;
    if (mb >= 1024) return `${(mb / 1024).toFixed(1)}GB`;
    return `${mb}MB`;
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

  function setStatusDot(chip, status) {
    const dot = chip?.querySelector('.status-dot');
    if (!dot) return;
    dot.className = 'status-dot';
    dot.classList.add(status === 'ready' ? 'dot-ready' : (status === 'error' ? 'dot-error' : 'dot-pending'));
  }

  // ---------- Credits & Activation Codes ----------
  function renderCreditsStatus(data) {
    if (!data) return;
    state.credits = {
      ...state.credits,
      credits: Number(data.credits ?? state.credits.credits),
      costPerJob: Number(data.costPerJob ?? 3),
      freeLimit: Number(data.freeLimit ?? 3),
      freeUsed: Number(data.freeUsed ?? 0),
      freeRemaining: Number(data.freeRemaining ?? 0),
      subscriptionStatus: data.subscriptionStatus || 'free',
      subscriptionLabel: data.subscriptionLabel || 'مجاني اليوم',
      canProcess: Boolean(data.canProcess),
      nextResetBaghdad: data.nextResetBaghdad || '',
    };

    els.creditsBalanceValue.textContent = String(state.credits.credits);
    els.freeRemainingValue.textContent = `${state.credits.freeRemaining} / ${state.credits.freeLimit}`;
    els.subscriptionBadge.textContent = state.credits.subscriptionLabel;
    els.subscriptionBadge.className = 'sub-badge';
    if (state.credits.subscriptionStatus === 'active') {
      els.subscriptionBadge.classList.add('sub-active');
    } else if (state.credits.subscriptionStatus === 'exhausted') {
      els.subscriptionBadge.classList.add('sub-exhausted');
    } else {
      els.subscriptionBadge.classList.add('sub-free');
    }

    if (state.credits.nextResetBaghdad) {
      els.nextResetText.textContent = `يتجدد 03:00 فجراً (بغداد)`;
    }
  }

  function setRedeemFeedback(message, type = 'info') {
    if (!message) {
      els.redeemFeedback.classList.add('hidden');
      els.redeemFeedback.textContent = '';
      return;
    }
    els.redeemFeedback.textContent = message;
    els.redeemFeedback.className = `redeem-feedback redeem-${type}`;
  }

  async function refreshCredits() {
    try {
      const res = await fetch('/api/credits/status', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok) {
        renderCreditsStatus(data);
      }
    } catch {
      // Keep last known UI state silently
    }
  }

  async function handleRedeemSubmit(event) {
    event.preventDefault();
    const code = String(els.activationCodeInput.value || '').trim();
    if (!code) {
      setRedeemFeedback('يرجى إدخال كود التفعيل أولاً.', 'error');
      return;
    }

    els.redeemSubmitBtn.disabled = true;
    els.redeemSubmitBtn.textContent = 'جارٍ...';
    setRedeemFeedback('');

    try {
      const res = await fetch('/api/credits/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => null);

      if (res.ok && data?.ok) {
        renderCreditsStatus(data);
        els.activationCodeInput.value = '';
        const msg = data.message || 'تم تفعيل الكود بنجاح!';
        setRedeemFeedback(msg, 'success');
        showToast(msg, 'success', 4500);
      } else {
        const errMsg = data?.error || 'تعذر تفعيل الكود. تحقق منه وحاول مجدداً.';
        setRedeemFeedback(errMsg, 'error');
        showToast(errMsg, 'error', 4500);
      }
    } catch {
      setRedeemFeedback('تعذر الاتصال بالسيرفر. حاول مجدداً.', 'error');
      showToast('تعذر الاتصال بالسيرفر.', 'error');
    } finally {
      els.redeemSubmitBtn.disabled = false;
      els.redeemSubmitBtn.textContent = 'تفعيل';
    }
  }

  async function consumeCreditForCompletedJob(jobId) {
    if (!jobId) return;
    try {
      const res = await fetch('/api/credits/consume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ jobId }),
      });
      const data = await res.json().catch(() => null);
      if (data) {
        renderCreditsStatus(data);
        // The server has usually charged already (alreadyConsumed)
        const settled = data.charged || data.alreadyConsumed;
        if (settled && data.deductedFrom === 'credits') {
          showToast(`تم خصم ${data.deductedPoints} نقاط من رصيدك.`, 'info', 4000);
        } else if (settled && data.deductedFrom === 'free') {
          showToast(`تم استخدام محاولة مجانية (المتبقي: ${data.freeRemaining}).`, 'info', 4000);
        }
      }
    } catch {
      refreshCredits();
    }
  }

  // ---------- Server Health ----------
  async function refreshHealth() {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();

      state.maxFileSizeMB = Number(data.maxUploadMB || data.maxFileSizeMB || 1024);
      state.maxUploadLabel = formatLimitLabel(state.maxFileSizeMB);
      state.ffmpegReady = Boolean(data.ffmpegReady && data.ffprobeReady);

      setStatusDot(els.serverStatusChip, 'ready');
      els.serverStatusText.textContent = 'الموقع متصل';

      if (state.ffmpegReady) {
        setStatusDot(els.engineStatusChip, 'ready');
        els.engineStatusText.textContent = 'جاهز للعمل';
      } else {
        setStatusDot(els.engineStatusChip, 'error');
        els.engineStatusText.textContent = 'غير متاح مؤقتاً';
      }

      els.maxSizeValue.textContent = state.maxUploadLabel;
      els.uploadLimitHint.textContent = `حتى ${state.maxUploadLabel} • MP4, MOV, MKV`;

      const active = data.queue?.active || 0;
      const waiting = data.queue?.waiting || 0;
      els.queueStatusText.textContent = active > 0 || waiting > 0
        ? `${active} قيد المعالجة • ${waiting} انتظار`
        : 'جاهز للاستخدام';
    } catch {
      setStatusDot(els.serverStatusChip, 'error');
      els.serverStatusText.textContent = 'غير متصل';
      setStatusDot(els.engineStatusChip, 'error');
      els.engineStatusText.textContent = 'تعذر الاتصال';
    }
  }

  // ---------- Internal Command Builder (kept hidden below header; used by "نسخ الأمر") ----------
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
    state.currentCommand = parts.join(' ');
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
      els.startProcessLabel.textContent = 'جارٍ المعالجة...';
      els.startProcessBtn.disabled = true;
      return;
    }
    els.startProcessBtn.disabled = false;
    els.startProcessLabel.textContent = state.selectedFile
      ? 'ابدأ الضغط الآن'
      : 'اضغط واختَر الفيديو للبدء';
  }

  // ---------- File Validation & Selection ----------
  function validateFile(file) {
    if (!file) return 'لم يتم اختيار أي ملف.';
    const isVideoMime = String(file.type || '').startsWith('video/');
    const hasVideoExt = ALLOWED_EXTENSIONS.test(file.name || '');
    if (!isVideoMime && !hasVideoExt) {
      return 'صيغة الملف غير مدعومة. اختر فيديو بصيغة MP4 أو MOV أو MKV.';
    }
    const maxBytes = state.maxFileSizeMB * 1024 * 1024;
    if (file.size > maxBytes) {
      return `حجم الملف (${formatBytes(file.size)}) يتجاوز الحد الأقصى (${state.maxUploadLabel}).`;
    }
    if (file.size === 0) {
      return 'ملف الفيديو فارغ أو غير صالح.';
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
    els.metaFileType.textContent = file.type || 'فيديو';
    els.metaSize.textContent = formatBytes(file.size);
    els.metaResolution.textContent = '—';
    els.metaDuration.textContent = '—';
    els.metaFps.textContent = '—';
    els.videoMetaPanel.classList.remove('hidden');

    const probeEl = document.createElement('video');
    probeEl.preload = 'metadata';
    probeEl.muted = true;
    probeEl.src = state.selectedObjectUrl;
    probeEl.onloadedmetadata = () => {
      const w = probeEl.videoWidth;
      const h = probeEl.videoHeight;
      els.metaResolution.textContent = w && h ? `${w}×${h}` : '—';
      els.metaDuration.textContent = Number.isFinite(probeEl.duration)
        ? formatDuration(probeEl.duration)
        : '—';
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
    refreshCredits();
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
    if (!state.credits.canProcess) {
      const msg = 'انتهت المحاولات المجانية اليومية ولا يوجد رصيد كافٍ. فعّل كود اشتراك للمتابعة.';
      showToast(msg, 'error', 5000);
      els.activationCodeInput.focus();
      els.redeemForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
    setProgress(0, 'جارٍ الرفع...');
    startTimer();

    if (window.innerWidth <= 1060) {
      els.activeProgress.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    const xhr = new XMLHttpRequest();
    state.currentXhr = xhr;
    xhr.open('POST', '/api/jobs', true);
    xhr.withCredentials = true;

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
        setProgress(26, 'جارٍ التجهيز...');
        subscribeJobEvents(payload.job.id);
        refreshHealth();
      } else {
        if (payload?.creditsStatus) {
          renderCreditsStatus(payload.creditsStatus);
        }
        showErrorBox(payload?.error || 'فشل رفع الفيديو. حاول مجدداً.');
      }
    };

    xhr.onerror = () => {
      state.currentXhr = null;
      showErrorBox('انقطع الاتصال أثناء الرفع. تحقق من الشبكة وحاول مجدداً.');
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
      setProgress(26, 'في الانتظار...');
    } else if (job.status === 'probing') {
      setStageVisual('probe');
      setProgress(28, 'جارٍ التجهيز...');
    } else if (job.status === 'processing') {
      setStageVisual('encode');
      const scaled = 30 + (Number(job.progress || 0) * 0.65);
      setProgress(scaled, 'جارٍ المعالجة...');
      els.metricSpeed.textContent = job.speed || '—';
      els.metricFps.textContent = job.fps ? `${job.fps} fps` : '—';
      els.metricEta.textContent = job.etaSec ? formatDuration(job.etaSec) : '—';
    } else if (job.status === 'finalizing') {
      setStageVisual('done');
      setProgress(97, 'جارٍ تجهيز النتيجة...');
    } else if (job.status === 'completed') {
      stopTimer();
      closeSse();
      setStageVisual('done');
      setProgress(100, 'اكتملت المعالجة بنجاح');
      els.metricEta.textContent = '00:00';
      state.isBusy = false;
      state.currentJobId = null;
      updatePrimaryButtonLabel();
      showResult(job);
      addToHistory(job);
      refreshHealth();
      // Atomic deduction strictly AFTER confirmed job completion
      consumeCreditForCompletedJob(job.id);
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
      refreshCredits();
      showToast('تم إلغاء المعالجة ولم يُخصم أي رصيد.', 'info');
    } else if (job.status === 'failed') {
      showErrorBox(job.error || 'تعذرت المعالجة ولم يُخصم أي رصيد.');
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
      showToast('تعذر الإلغاء، حاول مجدداً.', 'error');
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

    const inFps = job.inputProbe?.fps || '—';
    const outFps = job.outputProbe?.fps || '—';
    els.deltaFps.textContent = `${inFps} → ${outFps}`;
    els.deltaSize.textContent = `${formatBytes(job.inputProbe?.sizeBytes)} → ${formatBytes(job.outputProbe?.sizeBytes)}`;
    els.deltaRes.textContent = job.outputProbe?.resolution || '—';
    els.deltaDur.textContent = `${formatDuration(job.inputProbe?.duration)} → ${formatDuration(job.outputProbe?.duration)}`;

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
      presetLabel: PRESET_DEFAULTS[job.options?.presetId]?.label || 'فيديو',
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
      copyBtn.onclick = () => copyText(`${window.location.origin}${item.outputUrl}`, 'تم نسخ الرابط');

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

  // ---------- Modals ----------
  function openModal(el) {
    el.classList.remove('hidden');
  }

  function closeModal(el) {
    el.classList.add('hidden');
  }

  // ---------- Wire Events ----------
  function bindEvents() {
    els.redeemForm.addEventListener('submit', handleRedeemSubmit);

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

    els.presetCards.forEach((card) => {
      card.addEventListener('click', () => selectPreset(card.dataset.preset));
    });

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

    // Preserved "نسخ الأمر" button (copies internal command without displaying it below header)
    els.copyCmdBtn.addEventListener('click', () => {
      copyText(state.currentCommand, 'تم نسخ الأمر بنجاح');
    });

    els.startProcessBtn.addEventListener('click', triggerStartOrPick);
    els.cancelJobBtn.addEventListener('click', cancelCurrentJob);
    els.dismissErrorBtn.addEventListener('click', () => {
      els.errorState.classList.add('hidden');
      els.idleState.classList.remove('hidden');
    });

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
        ? 'كتم الصوت'
        : 'تفعيل الصوت';
    });

    els.copyDirectLinkBtn.addEventListener('click', () => {
      if (els.directLinkInput.value) {
        copyText(els.directLinkInput.value, 'تم نسخ الرابط');
      }
    });

    els.newVideoBtn.addEventListener('click', () => {
      clearSelectedFile();
      els.resultCard.classList.add('hidden');
      els.activeProgress.classList.add('hidden');
      els.idleState.classList.remove('hidden');
      document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
    });

    els.clearHistoryBtn.addEventListener('click', async () => {
      const items = [...state.history];
      state.history = [];
      saveHistory();
      renderHistory();
      for (const item of items) {
        fetch(`/api/jobs/${encodeURIComponent(item.id)}`, { method: 'DELETE' }).catch(() => {});
      }
      showToast('تم مسح السجل.', 'info');
    });

    // Help modal
    els.helpBtn.addEventListener('click', () => openModal(els.helpModal));
    els.closeHelpModal.addEventListener('click', () => closeModal(els.helpModal));
    els.closeHelpModalFooter.addEventListener('click', () => closeModal(els.helpModal));
    els.helpModal.addEventListener('click', (e) => {
      if (e.target === els.helpModal) closeModal(els.helpModal);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal(els.helpModal);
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
    refreshCredits();
    setInterval(refreshHealth, 15000);
    setInterval(refreshCredits, 60000);
    registerServiceWorker();
  }

  init();
})();
