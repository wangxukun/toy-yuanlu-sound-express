'use client';

import React from 'react';
import { Scissors, Trash2 } from 'lucide-react';

interface TicketWaveformProps {
  waveform: number[];
  durationSec: number;
  currentTime: number;
  punchMarks: number[];
  loopRange: [number, number] | null;
  stationCode: string;
  cefr: string;
  accent: string;
  wpm: number;
  onSeek: (sec: number) => void;
  onAddPunch: (sec: number) => void;
  onClearPunches: () => void;
}

export function TicketWaveform({
  waveform,
  durationSec,
  currentTime,
  punchMarks,
  loopRange,
  stationCode,
  cefr,
  accent,
  wpm,
  onSeek,
  onAddPunch,
  onClearPunches,
}: TicketWaveformProps) {
  const progressPct = Math.min(100, Math.max(0, (currentTime / Math.max(1, durationSec)) * 100));

  const handleBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const targetSec = Number((ratio * durationSec).toFixed(2));
    onSeek(targetSec);
  };

  return (
    <div className="relative rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] px-5 py-4 sm:px-6 sm:py-5">
      <span
        aria-hidden="true"
        className="hidden sm:block absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[var(--yl-canvas)] border-r border-[var(--yl-border)]"
      />
      <span
        aria-hidden="true"
        className="hidden sm:block absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[var(--yl-canvas)] border-l border-[var(--yl-border)]"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-dashed border-[var(--yl-border)]">
        <div className="flex items-center gap-2 text-xs text-[var(--yl-ink-muted)] font-tabular">
          <span className="font-semibold text-[var(--yl-brand-primary)]">{stationCode}</span>
          <span aria-hidden="true">·</span>
          <span>{cefr}</span>
          <span aria-hidden="true">·</span>
          <span>{accent}</span>
          <span aria-hidden="true">·</span>
          <span>{wpm} WPM</span>
        </div>
        <div className="font-tabular text-xs font-medium text-[var(--yl-ink)]">
          {currentTime.toFixed(1)}s / {durationSec.toFixed(1)}s
        </div>
      </div>

      <div className="mt-4">
        <div
          role="slider"
          tabIndex={0}
          aria-label="原声车票进度条，点击可跳转听音位置"
          aria-valuemin={0}
          aria-valuemax={durationSec}
          aria-valuenow={Number(currentTime.toFixed(1))}
          onClick={handleBarClick}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') onSeek(Math.min(durationSec, currentTime + 1));
            if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 1));
          }}
          className="relative h-24 sm:h-28 w-full rounded-xl bg-[var(--yl-canvas)]/80 px-2.5 py-3 flex items-center gap-[2px] cursor-pointer select-none overflow-hidden focus-visible:outline-2 focus-visible:outline-[var(--yl-brand-primary)]"
        >
          {loopRange && (
            <div
              aria-hidden="true"
              className="absolute top-0 bottom-0 bg-[var(--yl-accent-amber)]/15 border-x border-[var(--yl-accent-amber)]/70 pointer-events-none"
              style={{
                left: `${(loopRange[0] / durationSec) * 100}%`,
                width: `${((loopRange[1] - loopRange[0]) / durationSec) * 100}%`,
              }}
            />
          )}

          {waveform.map((amp, i) => {
            const barPct = (i / waveform.length) * 100;
            const passed = barPct <= progressPct;
            return (
              <span
                key={i}
                className="flex-1 rounded-full transition-colors duration-75"
                style={{
                  height: `${Math.max(14, Math.round(amp * 92))}%`,
                  backgroundColor: passed ? 'var(--yl-brand-primary)' : 'var(--yl-border)',
                }}
              />
            );
          })}

          <div
            aria-hidden="true"
            className="absolute top-1.5 bottom-1.5 w-0.5 bg-[var(--yl-accent-amber)] pointer-events-none"
            style={{ left: `${progressPct}%` }}
          />

          {punchMarks.map((sec, idx) => {
            const leftPct = Math.min(97, Math.max(3, (sec / durationSec) * 100));
            return (
              <span
                key={`${sec}-${idx}`}
                title={`卡顿打孔 ${sec.toFixed(1)}s`}
                className="absolute top-1.5 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[var(--yl-brand-surface)] border-2 border-[var(--yl-accent-amber)] shadow-sm pointer-events-none"
                style={{ left: `${leftPct}%` }}
              />
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAddPunch(currentTime > 0.2 ? currentTime : durationSec * 0.42)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-[var(--yl-accent-amber)]/50 bg-[var(--yl-accent-amber)]/10 hover:bg-[var(--yl-accent-amber)]/20 text-[var(--yl-ink)] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Scissors className="w-3.5 h-3.5 text-[var(--yl-accent-amber)]" />
              <span>在此处打孔标疑 ({punchMarks.length})</span>
            </button>

            {punchMarks.length > 0 && (
              <button
                type="button"
                onClick={onClearPunches}
                className="inline-flex items-center gap-1 min-h-[40px] px-2.5 py-2 rounded-lg text-xs text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>清除孔位</span>
              </button>
            )}
          </div>

          <span className="text-xs text-[var(--yl-ink-muted)]">
            {punchMarks.length === 0
              ? '听糊时轻点「打孔标疑」，下一步自动聚焦该句段'
              : `已标记 ${punchMarks.length} 处模糊点：${punchMarks.map((p) => `${p.toFixed(1)}s`).join(' · ')}`}
          </span>
        </div>
      </div>
    </div>
  );
}
