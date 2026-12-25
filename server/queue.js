'use strict';

const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const {
  probeVideo,
  buildFfmpegArgs,
  buildDisplayCommand,
  estimateOutputDuration,
  translateFfmpegError,
  spawnFfmpegJob,
} = require('./ffmpeg');

function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore cleanup errors
  }
}

class VideoJobQueue extends EventEmitter {
  constructor({ maxConcurrent = 1, uploadsDir, outputsDir, ttlMinutes = 60, getCapabilities, onJobStatus }) {
    super();
    this.maxConcurrent = Math.max(1, maxConcurrent);
    this.uploadsDir = uploadsDir;
    this.outputsDir = outputsDir;
    this.ttlMs = Math.max(5, ttlMinutes) * 60 * 1000;
    this.getCapabilities = getCapabilities;
    this.onJobStatus = typeof onJobStatus === 'function' ? onJobStatus : null;

    this.jobs = new Map();
    this.pending = [];
    this.activeCount = 0;
  }

  _notifyJobStatus(job) {
    if (!this.onJobStatus) return;
    try {
      this.onJobStatus({
        id: job.id,
        ownerId: job.ownerId || null,
        status: job.status,
        createdAt: job.createdAt,
        finishedAt: job.finishedAt,
      });
    } catch {
      // Never break job lifecycle if persistence callback warns
    }
  }

  enqueue(jobData) {
    const now = Date.now();
    const job = {
      id: jobData.id,
      ownerId: jobData.ownerId || null,
      originalName: jobData.originalName,
      downloadName: jobData.downloadName,
      inputPath: jobData.inputPath,
      outputPath: jobData.outputPath,
      options: jobData.options,
      status: 'queued',
      stage: 'في طابور المعالجة',
      progress: 0,
      fps: 0,
      speed: '—',
      etaSec: null,
      elapsedSec: 0,
      encoderUsed: 'libx264',
      usedFallback: false,
      queuePosition: 0,
      inputProbe: null,
      outputProbe: null,
      outputUrl: null,
      commandPreview: buildDisplayCommand(jobData.options),
      error: null,
      createdAt: now,
      startedAt: null,
      finishedAt: null,
      child: null,
      cancelled: false,
    };

    this.jobs.set(job.id, job);
    this._notifyJobStatus(job);
    this.pending.push(job.id);
    this.refreshQueuePositions();
    this.emitJob(job);
    this.processNext();
    return this.publicSnapshot(job);
  }

  countUnfinished(ownerId) {
    const done = ['completed', 'failed', 'cancelled'];
    return [...this.jobs.values()].filter((j) => j.ownerId === ownerId && !done.includes(j.status)).length;
  }

  getJob(id) {
    const job = this.jobs.get(id);
    return job ? this.publicSnapshot(job) : null;
  }

  getJobInternal(id) {
    return this.jobs.get(id) || null;
  }

  getOutputFile(id) {
    const job = this.jobs.get(id);
    if (!job || job.status !== 'completed' || !job.outputPath || !fs.existsSync(job.outputPath)) {
      return null;
    }
    return { path: job.outputPath, downloadName: job.downloadName };
  }

  stats() {
    return {
      active: this.activeCount,
      waiting: this.pending.length,
      totalTracked: this.jobs.size,
      maxConcurrent: this.maxConcurrent,
    };
  }

  refreshQueuePositions() {
    this.pending.forEach((id, index) => {
      const job = this.jobs.get(id);
      if (job) {
        job.queuePosition = index + 1;
        job.stage = index === 0
          ? 'جاهز لبدء المعالجة...'
          : `في طابور المعالجة (الترتيب ${index + 1})`;
        this.emitJob(job);
      }
    });
  }

  processNext() {
    while (this.activeCount < this.maxConcurrent && this.pending.length > 0) {
      const nextId = this.pending.shift();
      const job = this.jobs.get(nextId);
      if (!job || job.cancelled) continue;
      this.refreshQueuePositions();
      this.runJob(job).catch(() => {});
    }
  }

  async runJob(job) {
    this.activeCount += 1;
    job.startedAt = Date.now();
    job.queuePosition = 0;

    try {
      // Stage 1: Probe input via ffprobe
      job.status = 'probing';
      job.stage = 'فحص بيانات الفيديو (ffprobe)...';
      job.progress = 2;
      this.emitJob(job);

      const inputProbe = await probeVideo(job.inputPath);
      if (job.cancelled) throw { cancelled: true };
      job.inputProbe = inputProbe;

      const expectedDurationSec = estimateOutputDuration(inputProbe, job.options);
      const caps = this.getCapabilities();
      const preferredEncoder = caps?.hwAccel?.available ? caps.hwAccel.encoder : 'libx264';
      const threads = caps?.threads || 2;

      // Stage 2: Encode with FFmpeg (HW accel if available, automatic fallback to libx264)
      job.status = 'processing';
      job.stage = preferredEncoder === 'libx264'
        ? 'جارٍ المعالجة والضغط عبر FFmpeg...'
        : `جارٍ المعالجة بالتسريع العتادي (${preferredEncoder})...`;
      job.encoderUsed = preferredEncoder;
      this.emitJob(job);

      const runAttempt = async (encoder) => {
        const args = buildFfmpegArgs({
          inputPath: job.inputPath,
          outputPath: job.outputPath,
          opts: job.options,
          probe: inputProbe,
          encoder,
          threads,
        });

        await spawnFfmpegJob({
          args,
          expectedDurationSec,
          registerChild: (child) => {
            job.child = child;
          },
          onProgress: (p) => {
            if (job.cancelled) return;
            const elapsedSec = Math.max(0.1, (Date.now() - job.startedAt) / 1000);
            job.progress = p.done ? 99 : Math.max(2, Math.min(99, p.percent));
            job.fps = Math.round(p.fps || 0);
            job.speed = p.speed || '—';
            job.elapsedSec = Number(elapsedSec.toFixed(1));

            const speedMatch = String(p.speed || '').match(/([\d.]+)x/i);
            const speedFactor = speedMatch ? parseFloat(speedMatch[1]) : 0;
            if (speedFactor > 0.01 && expectedDurationSec > p.outTimeSec) {
              job.etaSec = Math.max(1, Math.round((expectedDurationSec - p.outTimeSec) / speedFactor));
            } else if (job.progress >= 8 && elapsedSec > 1) {
              const estTotal = (elapsedSec / job.progress) * 100;
              job.etaSec = Math.max(1, Math.round(estTotal - elapsedSec));
            }
            this.emitJob(job);
          },
        });
      };

      try {
        await runAttempt(preferredEncoder);
      } catch (err) {
        if (job.cancelled || err?.killed) {
          throw { cancelled: true };
        }
        // Safe automatic fallback to libx264 if hardware encoder failed
        if (preferredEncoder !== 'libx264') {
          safeUnlink(job.outputPath);
          job.encoderUsed = 'libx264';
          job.usedFallback = true;
          job.progress = 2;
          job.stage = 'تعذر التسريع العتادي — التبديل التلقائي إلى libx264...';
          this.emitJob(job);
          await runAttempt('libx264');
        } else {
          throw err;
        }
      }

      if (job.cancelled) throw { cancelled: true };

      // Stage 3: Finalize & probe output
      job.status = 'finalizing';
      job.stage = 'تجهيز الرابط المباشر والتحقق من الجودة...';
      job.progress = 99;
      this.emitJob(job);

      const outputProbe = await probeVideo(job.outputPath);
      const outStat = fs.statSync(job.outputPath);
      outputProbe.sizeBytes = outStat.size;

      job.outputProbe = outputProbe;
      job.outputUrl = `/api/files/${job.id}`;
      job.status = 'completed';
      job.stage = 'اكتملت المعالجة بنجاح';
      job.progress = 100;
      job.etaSec = 0;
      job.finishedAt = Date.now();
      job.elapsedSec = Number(((job.finishedAt - job.startedAt) / 1000).toFixed(1));
      this._notifyJobStatus(job);
      this.emitJob(job);
    } catch (err) {
      if (job.cancelled || err?.cancelled) {
        job.status = 'cancelled';
        job.stage = 'تم إلغاء المعالجة';
        job.error = 'تم إلغاء المهمة وحذف الملفات المؤقتة بنجاح.';
        safeUnlink(job.outputPath);
      } else {
        job.status = 'failed';
        job.stage = 'فشلت المعالجة';
        job.error = err?.stderr
          ? translateFfmpegError(err.stderr)
          : (err?.message || 'حدث خطأ غير متوقع أثناء المعالجة.');
        safeUnlink(job.outputPath);
      }
      job.finishedAt = Date.now();
      job.elapsedSec = job.startedAt
        ? Number(((job.finishedAt - job.startedAt) / 1000).toFixed(1))
        : 0;
      this._notifyJobStatus(job);
      this.emitJob(job);
    } finally {
      job.child = null;
      // Always clean up raw uploaded input file immediately after job finishes
      safeUnlink(job.inputPath);
      job.inputPath = null;
      this.activeCount = Math.max(0, this.activeCount - 1);
      this.processNext();
    }
  }

  cancelJob(id) {
    const job = this.jobs.get(id);
    if (!job) return { ok: false, reason: 'not_found' };

    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
      return { ok: false, reason: 'already_finished' };
    }

    job.cancelled = true;
    job.stage = 'جارٍ الإلغاء وتنظيف الملفات...';

    // Remove from pending queue if waiting
    const pendingIdx = this.pending.indexOf(id);
    if (pendingIdx !== -1) {
      this.pending.splice(pendingIdx, 1);
      job.status = 'cancelled';
      job.stage = 'تم إلغاء المعالجة';
      job.error = 'تم إلغاء المهمة من الطابور.';
      job.finishedAt = Date.now();
      safeUnlink(job.inputPath);
      safeUnlink(job.outputPath);
      this._notifyJobStatus(job);
      this.refreshQueuePositions();
      this.emitJob(job);
      return { ok: true, status: 'cancelled' };
    }

    // Kill running FFmpeg child process safely
    if (job.child) {
      const childRef = job.child;
      try {
        childRef.kill('SIGTERM');
      } catch {
        // Ignore
      }
      setTimeout(() => {
        try {
          if (childRef && !childRef.killed) childRef.kill('SIGKILL');
        } catch {
          // Ignore
        }
      }, 2500).unref();
    }

    this.emitJob(job);
    return { ok: true, status: 'cancelling' };
  }

  deleteJob(id) {
    const job = this.jobs.get(id);
    if (!job) return false;
    if (['queued', 'probing', 'processing', 'finalizing'].includes(job.status)) {
      this.cancelJob(id);
    }
    if (job.cleanupTimer) {
      clearTimeout(job.cleanupTimer);
      job.cleanupTimer = null;
    }
    safeUnlink(job.inputPath);
    safeUnlink(job.outputPath);
    this.jobs.delete(id);
    return true;
  }

  scheduleCleanupAfterDownload(id, delayMs = 10 * 60 * 1000) {
    const job = this.jobs.get(id);
    if (!job || job.status !== 'completed') return;
    if (job.cleanupTimer) return; // Already scheduled
    job.cleanupTimer = setTimeout(() => {
      safeUnlink(job.inputPath);
      safeUnlink(job.outputPath);
      this.jobs.delete(id);
    }, Math.max(30 * 1000, delayMs));
    job.cleanupTimer.unref?.();
  }

  cleanupExpired({ aggressive = false } = {}) {
    const now = Date.now();
    let removedFiles = 0;

    for (const [id, job] of this.jobs.entries()) {
      const isFinished = ['completed', 'failed', 'cancelled'].includes(job.status);
      const refTime = job.finishedAt || job.createdAt;
      if (isFinished && now - refTime > this.ttlMs) {
        if (job.cleanupTimer) {
          clearTimeout(job.cleanupTimer);
          job.cleanupTimer = null;
        }
        safeUnlink(job.inputPath);
        safeUnlink(job.outputPath);
        this.jobs.delete(id);
        removedFiles += 1;
      }
    }

    // Sweep orphaned files in tmp folders (on boot with aggressive=true, clear all stale files)
    const maxAgeMs = aggressive ? 0 : this.ttlMs;
    for (const dir of [this.uploadsDir, this.outputsDir]) {
      try {
        const entries = fs.readdirSync(dir);
        for (const entry of entries) {
          const full = path.join(dir, entry);
          try {
            const stat = fs.statSync(full);
            if (stat.isFile() && (now - stat.mtimeMs >= maxAgeMs)) {
              fs.unlinkSync(full);
              removedFiles += 1;
            }
          } catch {
            // Ignore
          }
        }
      } catch {
        // Ignore
      }
    }

    return removedFiles;
  }

  emitJob(job) {
    this.emit(`job:${job.id}`, this.publicSnapshot(job));
  }

  publicSnapshot(job) {
    return {
      id: job.id,
      originalName: job.originalName,
      downloadName: job.downloadName,
      status: job.status,
      stage: job.stage,
      progress: job.progress,
      fps: job.fps,
      speed: job.speed,
      etaSec: job.etaSec,
      elapsedSec: job.elapsedSec,
      encoderUsed: job.encoderUsed,
      usedFallback: job.usedFallback,
      queuePosition: job.queuePosition,
      options: job.options,
      inputProbe: job.inputProbe,
      outputProbe: job.outputProbe,
      outputUrl: job.outputUrl,
      commandPreview: job.commandPreview,
      error: job.error,
      createdAt: job.createdAt,
      startedAt: job.startedAt,
      finishedAt: job.finishedAt,
    };
  }
}

module.exports = { VideoJobQueue };
