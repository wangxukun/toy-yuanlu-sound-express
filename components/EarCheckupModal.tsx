'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, Play, Pause, Compass, Share2, CheckCircle2, RotateCcw } from 'lucide-react';
import type { EarCheckupResult, RailwayLineId } from '@/lib/types';
import { EAR_CHECKUP_CLIP_IDS, PODCAST_CLIPS, RAILWAY_LINES } from '@/lib/clips-data';
import { audioEngine } from '@/lib/audio-engine';
import { buildEarCheckupResult, type EarCheckupStepAnswer } from '@/lib/daily-seed';

interface EarCheckupModalProps {
  open: boolean;
  dateKey: string;
  onClose: () => void;
  onComplete: (result: EarCheckupResult) => void;
  onOpenBoardingPass: (result: EarCheckupResult) => void;
  onJumpToLine: (lineId: RailwayLineId) => void;
}

export function EarCheckupModal({
  open,
  dateKey,
  onClose,
  onComplete,
  onOpenBoardingPass,
  onJumpToLine,
}: EarCheckupModalProps) {
  const checkupClips = useMemo(
    () =>
      EAR_CHECKUP_CLIP_IDS.map((id) => PODCAST_CLIPS.find((c) => c.id === id)).filter(
        (c): c is NonNullable<typeof c> => Boolean(c)
      ),
    []
  );

  const [stepIdx, setStepIdx] = useState(0);
  const [answers, setAnswers] = useState<EarCheckupStepAnswer[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [result, setResult] = useState<EarCheckupResult | null>(null);

  useEffect(() => {
    if (!open) {
      audioEngine.stop();
    }
    return () => {
      audioEngine.stop();
    };
  }, [open]);

  if (!open) return null;

  const currentClip = checkupClips[stepIdx] ?? checkupClips[0];
  const recommendedLineInfo = result
    ? RAILWAY_LINES.find((l) => l.id === result.recommendedLine)
    : null;

  const handleClose = () => {
    audioEngine.stop();
    setIsPlaying(false);
    onClose();
  };

  const handleRestart = () => {
    audioEngine.stop();
    setIsPlaying(false);
    setStepIdx(0);
    setAnswers([]);
    setResult(null);
  };

  const handleTogglePlay = () => {
    if (!currentClip) return;
    if (isPlaying) {
      audioEngine.stop();
      setIsPlaying(false);
      return;
    }
    audioEngine.playClip(currentClip, {
      startTime: 0,
      speed: 1.0,
      ambient: 'quiet',
      onTimeUpdate: (_t, playing) => {
        setIsPlaying(playing);
      },
    });
  };

  const handlePickOption = (optionIndex: number) => {
    if (!currentClip) return;
    audioEngine.stop();
    setIsPlaying(false);

    const correct = optionIndex === currentClip.gist.correctIndex;
    audioEngine.playSfx(correct ? 'chime' : 'flap');

    const nextAnswers: EarCheckupStepAnswer[] = [
      ...answers,
      {
        wpm: currentClip.wpm,
        cefr: currentClip.cefr,
        correct,
      },
    ];
    setAnswers(nextAnswers);

    if (stepIdx + 1 >= checkupClips.length) {
      const built = buildEarCheckupResult(nextAnswers, dateKey);
      setResult(built);
      onComplete(built);
    } else {
      setStepIdx((prev) => prev + 1);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="3 分钟耳朵耐力体检"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-xl rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--yl-border)] bg-[var(--yl-canvas)]/70">
          <div>
            <p className="text-[11px] font-tabular font-semibold tracking-wider text-[var(--yl-brand-primary)]">
              EAR STAMINA CHECKUP · 3 分钟耳朵耐力体检
            </p>
            <h2 className="text-base sm:text-lg font-semibold text-[var(--yl-ink)]">
              {result ? '《远路·环球听力登机牌》已签发' : `第 ${stepIdx + 1} / ${checkupClips.length} 站语速阶梯`}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="关闭体检弹窗"
            className="rounded-lg p-1.5 text-[var(--yl-ink-muted)] hover:bg-[var(--yl-brand-surface)] hover:text-[var(--yl-ink)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {!result && currentClip ? (
            <div className="space-y-5">
              {/* Escalating WPM Progress Bar */}
              <div className="grid grid-cols-5 gap-1.5">
                {checkupClips.map((c, idx) => (
                  <div
                    key={c.id}
                    className={`rounded-lg px-2 py-1.5 text-center border text-[11px] font-tabular ${
                      idx === stepIdx
                        ? 'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)] text-white font-semibold'
                        : idx < stepIdx
                          ? 'border-[var(--yl-brand-primary)]/40 bg-[var(--yl-brand-primary)]/12 text-[var(--yl-brand-primary)]'
                          : 'border-[var(--yl-border)] bg-[var(--yl-canvas)] text-[var(--yl-ink-muted)]'
                    }`}
                  >
                    {c.wpm} WPM
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/75 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-tabular text-[var(--yl-ink-muted)]">
                    {currentClip.stationCode} · {currentClip.cefr} · {currentClip.accent} · {currentClip.wpm} WPM
                  </div>
                  <div className="text-sm font-semibold text-[var(--yl-ink)] mt-0.5">
                    {currentClip.stationName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--yl-brand-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)]"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                  {isPlaying ? '暂停试听' : '播放原声'}
                </button>
              </div>

              <div className="space-y-2.5">
                <p className="text-sm font-medium text-[var(--yl-ink)]">{currentClip.gist.prompt}</p>
                {currentClip.gist.options.map((opt, idx) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handlePickOption(idx)}
                    className="w-full rounded-xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] px-4 py-3 text-left text-sm text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)] hover:bg-[var(--yl-canvas)]/70 transition-colors"
                  >
                    <span className="font-tabular font-semibold text-[var(--yl-ink-muted)] mr-2.5">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          ) : result ? (
            <div className="space-y-5">
              <div className="rounded-2xl border-2 border-dashed border-[var(--yl-brand-primary)]/45 bg-[var(--yl-canvas)] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-tabular text-[var(--yl-brand-primary)] font-semibold">
                      BOARDING PASS · {result.date}
                    </div>
                    <h3 className="text-xl sm:text-2xl font-bold text-[var(--yl-ink)] mt-1">
                      {result.personaTitle}
                    </h3>
                  </div>
                  <div className="text-right">
                    <div className="font-tabular text-2xl font-bold text-[var(--yl-brand-accent)]">
                      {result.maxComfortableWpm} WPM
                    </div>
                    <div className="text-xs text-[var(--yl-ink-muted)]">
                      推荐等级 {result.recommendedLevel} · 得分 {result.score}%
                    </div>
                  </div>
                </div>

                <p className="text-sm text-[var(--yl-ink-muted)] leading-relaxed">
                  {result.diagnosisSummary}
                </p>

                {recommendedLineInfo && (
                  <div className="flex items-center gap-2 text-xs font-medium text-[var(--yl-brand-primary)] pt-2 border-t border-dashed border-[var(--yl-border)]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      推荐首刷主线：{recommendedLineInfo.code} {recommendedLineInfo.name}（{recommendedLineInfo.accentSummary}）
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--yl-border)] px-3.5 py-2 text-xs font-medium text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  重新体检
                </button>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenBoardingPass(result)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)]/10 px-4 py-2 text-xs font-semibold text-[var(--yl-brand-primary)] hover:bg-[var(--yl-brand-primary)]/20"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    保存登机牌海报
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onJumpToLine(result.recommendedLine);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--yl-brand-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)]"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    前往推荐主线
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
