'use client';

import React from 'react';
import { Play, Sparkles, Clock, Compass } from 'lucide-react';
import type { PodcastClip } from '@/lib/types';

interface SplitFlapBoardProps {
  dailyClip: PodcastClip;
  dateKey: string;
  isDailyCompleted: boolean;
  onStartDaily: () => void;
  onOpenCheckup: () => void;
}

function FlapChar({ char }: { char: string }) {
  return (
    <span className="split-flap-cell inline-flex h-8 w-6 sm:h-9 sm:w-7 items-center justify-center rounded-[4px] bg-[#1C2426] text-[#F5ECD7] font-tabular text-sm sm:text-base font-semibold tracking-wider shadow-inner">
      {char}
    </span>
  );
}

export function SplitFlapBoard({
  dailyClip,
  dateKey,
  isDailyCompleted,
  onStartDaily,
  onOpenCheckup,
}: SplitFlapBoardProps) {
  const trainNumber = `YL-${dateKey.slice(5).replace('-', '')}`;

  return (
    <section className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--yl-ink-muted)]">
              <span className="font-tabular tracking-wider text-[var(--yl-brand-primary)] font-semibold">
                {dateKey}
              </span>
              <span aria-hidden="true">·</span>
              <span>每日一班全站同题专列</span>
              <span aria-hidden="true">·</span>
              <span>{isDailyCompleted ? '今日已检票完赛' : '待登车检票'}</span>
            </div>

            <h1
              className="text-2xl sm:text-[34px] font-semibold tracking-tight text-[var(--yl-ink)] leading-[1.24]"
              style={{ textWrap: 'balance' }}
            >
              听懂母语播客的连读与弱读，从这一班列车启程
            </h1>

            <p className="text-sm sm:text-base text-[var(--yl-ink-muted)] leading-relaxed max-w-2xl">
              依托远路播客分级原声库，将 12–24 秒高密度真实语流转化为「盲听检票—轨道接驳—连轨透视—双轨跟读—驿站复测」五步实训闭环，开启您的专属旅程。
            </p>
          </div>

          <div className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[var(--yl-ink-muted)]">班次</span>
                <div className="flex items-center gap-1" aria-label={`车次 ${trainNumber}`}>
                  {trainNumber.split('').map((ch, idx) => (
                    <FlapChar key={`${ch}-${idx}`} char={ch} />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs text-[var(--yl-ink-muted)] font-tabular">
                <span>{dailyClip.cefr}</span>
                <span aria-hidden="true">·</span>
                <span>{dailyClip.accent}</span>
                <span aria-hidden="true">·</span>
                <span>{dailyClip.wpm} WPM</span>
                <span aria-hidden="true">·</span>
                <span>{dailyClip.durationSec}s</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[var(--yl-border)]">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[var(--yl-ink)] truncate">
                  {dailyClip.stationName}
                </div>
                <div className="text-xs text-[var(--yl-ink-muted)] truncate">
                  {dailyClip.channel} · {dailyClip.program} · {dailyClip.episodeTitle}
                </div>
              </div>
              <span className="text-xs font-tabular text-[var(--yl-accent-amber)] font-medium whitespace-nowrap shrink-0">
                {dailyClip.lineName}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onStartDaily}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[var(--yl-brand-primary)] hover:bg-[var(--yl-brand-primary-hover)] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--yl-brand-primary)]"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{isDailyCompleted ? '复听今日专列' : '登上今日专列'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenCheckup}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] hover:bg-[var(--yl-canvas)] text-[var(--yl-ink)] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--yl-brand-primary)]"
            >
              <Compass className="w-4 h-4 text-[var(--yl-accent-amber)]" />
              <span>3 分钟耳朵耐力体检</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative bg-[#122624] text-[#F2ECE0] p-6 sm:p-7 flex flex-col justify-between min-h-[260px] lg:h-full overflow-hidden">
          <svg
            viewBox="0 0 420 280"
            className="absolute inset-0 w-full h-full opacity-30 pointer-events-none"
            aria-hidden="true"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              <linearGradient id="railArcGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#E8A441" />
                <stop offset="100%" stopColor="#3CC5CF" />
              </linearGradient>
            </defs>
            <g stroke="#3CC5CF" strokeOpacity="0.22" strokeWidth="0.75">
              <line x1="0" y1="70" x2="420" y2="70" />
              <line x1="0" y1="140" x2="420" y2="140" />
              <line x1="0" y1="210" x2="420" y2="210" />
              <line x1="105" y1="0" x2="105" y2="280" />
              <line x1="210" y1="0" x2="210" y2="280" />
              <line x1="315" y1="0" x2="315" y2="280" />
            </g>
            <path
              d="M0 230 H420 M20 280 V230 A35 35 0 0 1 90 230 V280 M115 280 V230 A35 35 0 0 1 185 230 V280 M210 280 V230 A35 35 0 0 1 280 230 V280 M305 280 V230 A35 35 0 0 1 375 230 V280"
              fill="none"
              stroke="#E8A441"
              strokeOpacity="0.45"
              strokeWidth="1.5"
            />
            <path
              d="M 16 145 Q 75 65, 138 130 T 262 108 T 404 128"
              fill="none"
              stroke="url(#railArcGrad)"
              strokeWidth="2.5"
            />
            <circle cx="75" cy="100" r="4" fill="#E8A441" />
            <circle cx="195" cy="118" r="4" fill="#3CC5CF" />
            <circle cx="332" cy="115" r="4" fill="#E8A441" />
          </svg>

          <div className="relative z-10 flex items-center justify-between text-xs text-[#B9CCC8]">
            <span className="font-tabular tracking-widest uppercase">YUANLU SOUND EXPRESS</span>
            <span className="font-tabular">5 线路 · A2–C1</span>
          </div>

          <div className="relative z-10 my-6 space-y-3">
            <div className="text-xs text-[#E8A441] font-medium">语音连轨透视示例</div>
            <div className="font-editorial text-xl sm:text-2xl leading-relaxed tracking-wide text-[#FBF7EE]">
              <span>pick</span>
              <span className="font-sans text-[#E8A441] text-2xl mx-0.5 align-baseline">‿</span>
              <span>up a cup</span>
              <span className="font-sans text-[#E8A441] text-2xl mx-0.5 align-baseline">‿</span>
              <span className="text-[#9FDCE0]">of</span>
              <span className="text-xs font-tabular text-[#9FDCE0]/85 ml-1">/əv/</span>
              <span> tea</span>
            </div>
            <p className="text-xs text-[#C5D5D2] leading-relaxed">
              书面四个词，真实语流仅用两个节拍连贯滑过。用双耳捕捉连读挂钩与弱读音变，比死背词表快十倍听懂原声播客。
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-3 pt-4 border-t border-white/15 text-xs">
            <div>
              <div className="text-[#9EB5B0]">精选原声</div>
              <div className="font-tabular text-base font-semibold text-white mt-0.5">13 站点</div>
            </div>
            <div>
              <div className="text-[#9EB5B0]">单局实训</div>
              <div className="font-tabular text-base font-semibold text-white mt-0.5 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#E8A441]" />
                <span>2 分钟</span>
              </div>
            </div>
            <div>
              <div className="text-[#9EB5B0]">跟读对比</div>
              <div className="font-tabular text-base font-semibold text-white mt-0.5 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#3CC5CF]" />
                <span>纯本地 YIN</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
