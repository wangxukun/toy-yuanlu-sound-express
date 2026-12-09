'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Volume2, Repeat, Sparkles, AlertTriangle, Star } from 'lucide-react';
import type { PodcastClip } from '@/lib/types';
import { audioEngine } from '@/lib/audio-engine';
import { evaluateDualTrackShadowing, type ShadowingEvaluation } from '@/lib/yin-pitch';

interface PitchShadowCanvasProps {
  clip: PodcastClip;
  onShadowComplete: (evaluation: ShadowingEvaluation) => void;
}

export function PitchShadowCanvas({ clip, onShadowComplete }: PitchShadowCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [liveHz, setLiveHz] = useState<number | null>(null);
  const [userContour, setUserContour] = useState<number[]>([]);
  const [evaluation, setEvaluation] = useState<ShadowingEvaluation | null>(null);
  const [micWarning, setMicWarning] = useState<string | null>(null);
  const [hasRecordingAudio, setHasRecordingAudio] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const w = canvas.clientWidth || 600;
    const h = canvas.clientHeight || 190;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, w, h);

    const isDark = document.documentElement.classList.contains('dark');
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(23,29,28,0.08)';
    ctx.lineWidth = 1;
    for (let row = 1; row <= 3; row++) {
      const y = (h / 4) * row;
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.lineTo(w - 12, y);
      ctx.stroke();
    }

    const drawTrack = (
      points: number[],
      color: string,
      fillAlpha: string,
      lineWidth: number
    ) => {
      if (points.length < 2) return;
      const padX = 16;
      const padY = 18;
      const usableW = w - padX * 2;
      const usableH = h - padY * 2;

      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      let segmentStarted = false;
      ctx.beginPath();
      points.forEach((val, idx) => {
        const x = padX + (idx / Math.max(1, points.length - 1)) * usableW;
        if (val <= 0.04) {
          segmentStarted = false;
          return;
        }
        const y = padY + (1 - val) * usableH;
        if (!segmentStarted) {
          ctx.moveTo(x, y);
          segmentStarted = true;
        } else {
          ctx.lineTo(x, y);
        }
      });
      ctx.stroke();

      ctx.fillStyle = fillAlpha;
      points.forEach((val, idx) => {
        if (val <= 0.04) return;
        const x = padX + (idx / Math.max(1, points.length - 1)) * usableW;
        const y = padY + (1 - val) * usableH;
        ctx.fillRect(x - 1.5, y, 3, h - padY - y);
      });
    };

    drawTrack(
      clip.referencePitch,
      isDark ? '#3CC5CF' : '#0D7A84',
      isDark ? 'rgba(60, 197, 207, 0.08)' : 'rgba(13, 122, 132, 0.07)',
      3
    );

    if (userContour.length > 1) {
      drawTrack(
        userContour,
        isDark ? '#E8A441' : '#C47617',
        isDark ? 'rgba(232, 164, 65, 0.12)' : 'rgba(196, 118, 23, 0.10)',
        3.2
      );
    }
  }, [clip.referencePitch, userContour]);

  const handleToggleRecord = async () => {
    setMicWarning(null);
    if (isRecording) {
      const { contour, audioUrl } = audioEngine.stopShadowRecording();
      setIsRecording(false);
      setLiveHz(null);
      setUserContour(contour);
      setHasRecordingAudio(Boolean(audioUrl));

      const evalRes = evaluateDualTrackShadowing(clip.referencePitch, contour);
      setEvaluation(evalRes);
      if (evalRes.isSilentWarning) {
        setMicWarning(evalRes.feedbackText);
      } else {
        audioEngine.playSfx('chime');
        onShadowComplete(evalRes);
      }
      return;
    }

    audioEngine.stop();
    setEvaluation(null);
    const res = await audioEngine.startShadowRecording((livePts, hz) => {
      setUserContour(livePts);
      setLiveHz(hz);
    });

    if (!res.ok) {
      setMicWarning(res.error ?? '麦克风未能启动');
      return;
    }
    setIsRecording(true);
  };

  const handleSimulateContour = () => {
    setMicWarning(null);
    audioEngine.stop();
    const simulated = clip.referencePitch.map((v, i) => {
      if (v <= 0.04) return 0;
      const offset = Math.sin(i * 0.45) * 0.07;
      return Number(Math.max(0.14, Math.min(0.95, v + offset)).toFixed(3));
    });
    setUserContour(simulated);
    const evalRes = evaluateDualTrackShadowing(clip.referencePitch, simulated);
    setEvaluation(evalRes);
    audioEngine.playSfx('chime');
    onShadowComplete(evalRes);
  };

  const handlePlayNativeShadow = () => {
    const startW = clip.words[clip.shadowSegment.startWordIdx];
    const endW = clip.words[clip.shadowSegment.endWordIdx];
    if (!startW || !endW) return;
    audioEngine.playClip(clip, {
      startTime: startW.start,
      loopRange: [startW.start, endW.end],
      speed: 0.95,
      onTimeUpdate: () => {},
    });
    setTimeout(() => audioEngine.stop(), (endW.end - startW.start) * 1050 + 250);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/70 p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--yl-ink-muted)]">
          <span>示范跟读黄金句（约 {clip.shadowSegment.durationSec}s · 纯本地 YIN 基频分析，绝不上传录音）</span>
          {liveHz !== null && (
            <span className="font-tabular font-semibold text-[var(--yl-accent-amber)]">
              实时基频 {Math.round(liveHz)} Hz
            </span>
          )}
        </div>
        <p className="text-base sm:text-lg font-medium text-[var(--yl-ink)] leading-relaxed">
          “{clip.shadowSegment.text}”
        </p>
      </div>

      <div className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-[var(--yl-ink-muted)]">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-[var(--yl-accent-teal)] inline-block rounded" />
              原声参考轨 (f₀)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-[var(--yl-accent-amber)] inline-block rounded" />
              我的跟读轨
            </span>
          </div>
          <span className="font-tabular">60–520 Hz 人声区间</span>
        </div>

        <canvas
          ref={canvasRef}
          data-testid="pitch-shadow-canvas"
          className="w-full h-[180px] sm:h-[200px] block rounded-lg bg-[var(--yl-canvas)]/55"
        />
      </div>

      {micWarning && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--yl-accent-amber)]/50 bg-[var(--yl-accent-amber)]/10 p-3.5 text-xs text-[var(--yl-ink)]">
          <AlertTriangle className="w-4 h-4 text-[var(--yl-accent-amber)] shrink-0 mt-0.5" />
          <p className="leading-relaxed">{micWarning}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handlePlayNativeShadow}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] hover:bg-[var(--yl-canvas)] text-sm font-medium text-[var(--yl-ink)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Volume2 className="w-4 h-4 text-[var(--yl-accent-teal)]" />
          <span>听示范原声</span>
        </button>

        <button
          type="button"
          onClick={handleToggleRecord}
          className={`inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            isRecording
              ? 'bg-[#B9382C] hover:bg-[#9E2D22] text-white'
              : 'bg-[var(--yl-brand-primary)] hover:bg-[var(--yl-brand-primary-hover)] text-white'
          }`}
        >
          {isRecording ? (
            <>
              <Square className="w-4 h-4 fill-current" />
              <span>停止录音并比对</span>
            </>
          ) : (
            <>
              <Mic className="w-4 h-4" />
              <span>开始双轨跟读录音</span>
            </>
          )}
        </button>

        {hasRecordingAudio && (
          <button
            type="button"
            onClick={() => audioEngine.playRecordedVoice()}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] hover:bg-[var(--yl-canvas)] text-sm font-medium text-[var(--yl-ink)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Repeat className="w-4 h-4 text-[var(--yl-accent-amber)]" />
            <span>回放我的声音</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleSimulateContour}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-dashed border-[var(--yl-border)] hover:border-[var(--yl-brand-primary)] text-xs font-medium text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5 text-[var(--yl-accent-amber)]" />
          <span>通勤静音模式 · 示范轨对比</span>
        </button>
      </div>

      {evaluation && !evaluation.isSilentWarning && (
        <div className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[var(--yl-ink)]">本地双轨语调评定</span>
              <span className="inline-flex items-center gap-0.5 text-[var(--yl-accent-amber)]" aria-label={`${evaluation.stars} 星`}>
                {[1, 2, 3].map((n) => (
                  <Star
                    key={n}
                    className={`w-4 h-4 ${n <= evaluation.stars ? 'fill-current' : 'opacity-25'}`}
                  />
                ))}
              </span>
            </div>
            <span className="font-tabular text-lg font-bold text-[var(--yl-brand-primary)]">
              {evaluation.overallScore} 分
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs pt-2 border-t border-[var(--yl-border)]">
            <div>
              <div className="text-[var(--yl-ink-muted)]">语速节拍同步</div>
              <div className="font-tabular text-sm font-semibold text-[var(--yl-ink)] mt-0.5">
                {evaluation.rhythmSync}%
              </div>
            </div>
            <div>
              <div className="text-[var(--yl-ink-muted)]">语调曲线贴合</div>
              <div className="font-tabular text-sm font-semibold text-[var(--yl-ink)] mt-0.5">
                {evaluation.pitchMatch}%
              </div>
            </div>
            <div>
              <div className="text-[var(--yl-ink-muted)]">重音峰位对齐</div>
              <div className="font-tabular text-sm font-semibold text-[var(--yl-ink)] mt-0.5">
                {evaluation.stressAlignment}%
              </div>
            </div>
          </div>

          <p className="text-xs text-[var(--yl-ink-muted)] leading-relaxed">
            {evaluation.feedbackText} 如需精确到单个音素的 AI 发音诊断，可在远路播客 Android 客户端与微信小程序中继续深度跟读。
          </p>
        </div>
      )}
    </div>
  );
}
