import type { AmbientFilterMode, PodcastClip } from './types';
import { detectPitchYin, normalizePitchContour } from './yin-pitch';

type TimeCallback = (currentTime: number, playing: boolean) => void;

class SoundExpressAudioEngine {
  private ctx: AudioContext | null = null;
  private isPlaying = false;
  private currentTime = 0;
  private clip: PodcastClip | null = null;
  private speed = 1.0;
  private loopRange: [number, number] | null = null;
  private rafId: number | null = null;
  private lastFrameTs = 0;
  private onTimeUpdate: TimeCallback | null = null;
  private ambientMode: AmbientFilterMode = 'quiet';

  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;

  private micStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordedAudioUrl: string | null = null;
  private pitchSamples: Array<number | null> = [];
  private analyser: AnalyserNode | null = null;
  private pitchRafId: number | null = null;

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playSfx(kind: 'flap' | 'punch' | 'chime' | 'stamp'): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === 'flap') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.035);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.045);
    } else if (kind === 'punch') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.05);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (kind === 'stamp') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (kind === 'chime') {
      [659.25, 523.25].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t0 = now + i * 0.16;
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.09, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.48);
      });
    }
  }

  public setSpeed(rate: number): void {
    this.speed = Math.max(0.75, Math.min(1.25, rate));
  }

  public setAmbientMode(mode: AmbientFilterMode): void {
    this.ambientMode = mode;
    if (this.isPlaying) {
      this.stopAmbient();
      if (mode !== 'quiet') {
        this.startAmbient(mode);
      }
    }
  }

  private startAmbient(mode: AmbientFilterMode): void {
    if (mode === 'quiet') return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    this.stopAmbient();

    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.06;
    }

    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (mode === 'rain_cafe') {
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      gain.gain.value = 0.14;
    } else {
      filter.type = 'bandpass';
      filter.frequency.value = 1350;
      filter.Q.value = 0.85;
      gain.gain.value = 0.11;
    }

    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();

    this.ambientSource = source;
    this.ambientFilter = filter;
    this.ambientGain = gain;
  }

  private stopAmbient(): void {
    try {
      this.ambientSource?.stop();
      this.ambientSource?.disconnect();
      this.ambientFilter?.disconnect();
      this.ambientGain?.disconnect();
    } catch {
      // ignore
    }
    this.ambientSource = null;
    this.ambientFilter = null;
    this.ambientGain = null;
  }

  private speakTextSegment(text: string, lang: string, rate: number): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang;
      utter.rate = Math.max(0.75, Math.min(1.3, rate));
      utter.pitch = this.ambientMode === 'station_radio' ? 1.06 : 1.0;

      const voices = window.speechSynthesis.getVoices();
      const matched =
        voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (matched) utter.voice = matched;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore
    }
  }

  public playClip(
    clip: PodcastClip,
    options: {
      startTime?: number;
      loopRange?: [number, number] | null;
      speed?: number;
      ambient?: AmbientFilterMode;
      onTimeUpdate: TimeCallback;
    }
  ): void {
    this.stop();
    this.ensureAudioContext();

    this.clip = clip;
    this.speed = options.speed ?? this.speed;
    this.loopRange = options.loopRange ?? null;
    this.ambientMode = options.ambient ?? this.ambientMode;
    this.onTimeUpdate = options.onTimeUpdate;

    const startAt = options.startTime ?? (this.loopRange ? this.loopRange[0] : 0);
    this.currentTime = startAt;
    this.isPlaying = true;
    this.lastFrameTs = performance.now();

    if (this.ambientMode !== 'quiet') {
      this.startAmbient(this.ambientMode);
    }

    const sliceText = this.getSliceText(clip, startAt, this.loopRange ? this.loopRange[1] : clip.durationSec);
    this.speakTextSegment(sliceText, clip.speechLang, this.speed);

    const tick = (now: number) => {
      if (!this.isPlaying || !this.clip) return;
      const dt = Math.min(0.1, (now - this.lastFrameTs) / 1000);
      this.lastFrameTs = now;
      this.currentTime += dt * this.speed;

      const endLimit = this.loopRange ? this.loopRange[1] : this.clip.durationSec;
      if (this.currentTime >= endLimit) {
        if (this.loopRange) {
          this.currentTime = this.loopRange[0];
          const loopText = this.getSliceText(this.clip, this.loopRange[0], this.loopRange[1]);
          this.speakTextSegment(loopText, this.clip.speechLang, this.speed);
        } else {
          this.currentTime = this.clip.durationSec;
          this.isPlaying = false;
          this.stopAmbient();
          this.onTimeUpdate?.(this.currentTime, false);
          return;
        }
      }

      this.onTimeUpdate?.(this.currentTime, true);
      this.rafId = requestAnimationFrame(tick);
    };

    this.onTimeUpdate?.(this.currentTime, true);
    this.rafId = requestAnimationFrame(tick);
  }

  private getSliceText(clip: PodcastClip, startSec: number, endSec: number): string {
    const wordsInSlice = clip.words.filter((w) => w.end >= startSec - 0.05 && w.start <= endSec + 0.05);
    return wordsInSlice.length > 0 ? wordsInSlice.map((w) => w.text).join(' ') : clip.fullText;
  }

  public seekTo(seconds: number): void {
    if (!this.clip) return;
    this.currentTime = Math.max(0, Math.min(this.clip.durationSec, seconds));
    this.onTimeUpdate?.(this.currentTime, this.isPlaying);
    if (this.isPlaying) {
      const sliceText = this.getSliceText(
        this.clip,
        this.currentTime,
        this.loopRange ? this.loopRange[1] : this.clip.durationSec
      );
      this.speakTextSegment(sliceText, this.clip.speechLang, this.speed);
    }
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.stopAmbient();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    this.onTimeUpdate?.(this.currentTime, false);
  }

  public getSupportedRecordingMimeType(): string {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
      return '';
    }
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ];
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    }
    return '';
  }

  public async startShadowRecording(
    onLiveContour: (normalizedContour: number[], currentHz: number | null) => void
  ): Promise<{ ok: boolean; mimeType: string; error?: string }> {
    const ctx = this.ensureAudioContext();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || !ctx) {
      return { ok: false, mimeType: '', error: '当前环境不支持麦克风采集，可使用下方「通勤静音模式 · 示范轨对比」体验评分。' };
    }

    try {
      this.stopShadowRecording();
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const source = ctx.createMediaStreamSource(this.micStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      this.analyser = analyser;

      this.pitchSamples = [];
      this.recordedChunks = [];

      const mimeType = this.getSupportedRecordingMimeType();
      try {
        this.mediaRecorder = mimeType
          ? new MediaRecorder(this.micStream, { mimeType })
          : new MediaRecorder(this.micStream);
        this.mediaRecorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) this.recordedChunks.push(ev.data);
        };
        this.mediaRecorder.start(100);
      } catch {
        this.mediaRecorder = null;
      }

      const buf = new Float32Array(analyser.fftSize);
      const sampleLoop = () => {
        if (!this.analyser) return;
        this.analyser.getFloatTimeDomainData(buf);
        const res = detectPitchYin(buf, ctx.sampleRate, { minFreq: 60, maxFreq: 520 });
        this.pitchSamples.push(res.frequencyHz);
        const preview = normalizePitchContour(this.pitchSamples, Math.min(64, Math.max(8, this.pitchSamples.length)));
        onLiveContour(preview, res.frequencyHz);
        this.pitchRafId = requestAnimationFrame(sampleLoop);
      };
      this.pitchRafId = requestAnimationFrame(sampleLoop);

      return { ok: true, mimeType: mimeType || 'default' };
    } catch {
      return {
        ok: false,
        mimeType: '',
        error: '未获取到麦克风权限（可检查系统权限设置，或点击「通勤静音模式 · 示范轨对比」体验评分）。',
      };
    }
  }

  public stopShadowRecording(): { contour: number[]; audioUrl: string | null } {
    if (this.pitchRafId !== null) {
      cancelAnimationFrame(this.pitchRafId);
      this.pitchRafId = null;
    }
    this.analyser = null;

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }

    if (this.recordedChunks.length > 0) {
      if (this.recordedAudioUrl) URL.revokeObjectURL(this.recordedAudioUrl);
      const blob = new Blob(this.recordedChunks, {
        type: this.mediaRecorder?.mimeType || 'audio/webm',
      });
      this.recordedAudioUrl = URL.createObjectURL(blob);
    }

    const contour = normalizePitchContour(this.pitchSamples, 64);
    return { contour, audioUrl: this.recordedAudioUrl };
  }

  public playRecordedVoice(): boolean {
    if (!this.recordedAudioUrl) return false;
    const audio = new Audio(this.recordedAudioUrl);
    audio.play().catch(() => {});
    return true;
  }
}

export const audioEngine = new SoundExpressAudioEngine();
