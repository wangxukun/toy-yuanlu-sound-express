'use client';

import React from 'react';
import { ArrowRight, Play, Check, Sparkles } from 'lucide-react';
import type {
  ClipProgressRecord,
  DifficultyPreset,
  PodcastClip,
  SpeechPhenomenon,
  UserProfileData,
} from '@/lib/types';
import { DIFFICULTY_PRESETS, HOT_EXPRESS_IDS, PODCAST_CLIPS } from '@/lib/clips-data';
import { SplitFlapBoard } from './SplitFlapBoard';

interface DeparturesViewProps {
  dailyClip: PodcastClip;
  dateKey: string;
  profile: UserProfileData;
  progressMap: Record<number, ClipProgressRecord>;
  dueCount: number;
  onSelectClip: (clip: PodcastClip) => void;
  onOpenCheckup: () => void;
  onChangePreset: (presetId: DifficultyPreset['id']) => void;
  onJumpToLines: () => void;
}

const PHENOMENON_SHORT: Record<SpeechPhenomenon, string> = {
  linking: '辅元连读',
  weak_form: '弱读减音',
  elision: '爆破吞音',
};

export function DeparturesView({
  dailyClip,
  dateKey,
  profile,
  progressMap,
  dueCount,
  onSelectClip,
  onOpenCheckup,
  onChangePreset,
  onJumpToLines,
}: DeparturesViewProps) {
  const isDailyCompleted = profile.completedDailyDates.includes(dateKey);
  const completedStationsCount = Object.keys(progressMap).length;
  const hotClips = HOT_EXPRESS_IDS.map((id) => PODCAST_CLIPS.find((c) => c.id === id)).filter(
    (c): c is PodcastClip => Boolean(c)
  );

  return (
    <div className="space-y-8 pb-8">
      {/* Split-Flap Mechanical Hero */}
      <SplitFlapBoard
        dailyClip={dailyClip}
        dateKey={dateKey}
        isDailyCompleted={isDailyCompleted}
        onStartDaily={() => onSelectClip(dailyClip)}
        onOpenCheckup={onOpenCheckup}
      />

      {/* Editorial Ledger Metrics Strip */}
      <section aria-label="乘车人关键指标" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-4 sm:p-5">
          <div className="text-xs text-[var(--yl-ink-muted)]">累计听行里程</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-tabular text-2xl sm:text-3xl font-bold text-[var(--yl-ink)]">
              {profile.mileageKm}
            </span>
            <span className="text-xs text-[var(--yl-ink-muted)]">km</span>
          </div>
          <div className="mt-1 text-xs text-[var(--yl-brand-primary)] font-medium">
            Lv.{profile.level} 声途旅人
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-4 sm:p-5">
          <div className="text-xs text-[var(--yl-ink-muted)]">已盖章站点</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-tabular text-2xl sm:text-3xl font-bold text-[var(--yl-ink)]">
              {completedStationsCount}
            </span>
            <span className="text-xs text-[var(--yl-ink-muted)]">/ {PODCAST_CLIPS.length} 站</span>
          </div>
          <div className="mt-1 text-xs text-[var(--yl-ink-muted)]">
            {dueCount > 0 ? `驿站待复测 ${dueCount} 站` : '当前无逾期复习站'}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-4 sm:p-5">
          <div className="text-xs text-[var(--yl-ink-muted)]">连续启程天数</div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-tabular text-2xl sm:text-3xl font-bold text-[var(--yl-ink)]">
              {profile.streakDays}
            </span>
            <span className="text-xs text-[var(--yl-ink-muted)]">天</span>
          </div>
          <div className="mt-1 text-xs text-[var(--yl-ink-muted)]">
            {isDailyCompleted ? '今日专列已完赛' : '今日专列待发车'}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-4 sm:p-5">
          <div className="text-xs text-[var(--yl-ink-muted)]">语流诊断状态</div>
          <div className="mt-1.5 text-lg sm:text-xl font-bold text-[var(--yl-ink)] truncate">
            {profile.earCheckupResult ? `${profile.earCheckupResult.maxComfortableWpm} WPM` : '待体检'}
          </div>
          <button
            type="button"
            onClick={onOpenCheckup}
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--yl-brand-accent)] hover:underline"
          >
            <Sparkles className="w-3 h-3" />
            {profile.earCheckupResult ? '查看或重测登机牌' : '3 分钟测舒适语速'}
          </button>
        </div>
      </section>

      {/* 01–04 Hot Express Editorial Timetable */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--yl-brand-primary)]">
              HOT EXPRESS · 今日热门车次
            </p>
            <h2 className="text-xl sm:text-2xl font-semibold text-[var(--yl-ink)] mt-0.5">
              精选高密度自然语流站点
            </h2>
          </div>
          <button
            type="button"
            onClick={onJumpToLines}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--yl-brand-primary)] hover:underline"
          >
            查看全部 5 条主线
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {hotClips.map((clip, idx) => {
            const prog = progressMap[clip.clipIndex];
            return (
              <article
                key={clip.id}
                className="group rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--yl-brand-primary)] transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-tabular text-[var(--yl-ink-muted)]">
                      <span className="text-sm font-bold text-[var(--yl-brand-accent)]">
                        0{idx + 1}
                      </span>
                      <span className="font-semibold text-[var(--yl-brand-primary)]">
                        {clip.stationCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{clip.cefr}</span>
                      <span aria-hidden="true">·</span>
                      <span>{clip.accent}</span>
                      <span aria-hidden="true">·</span>
                      <span>{clip.wpm} WPM</span>
                    </div>
                    {prog && (
                      <span className="font-tabular text-xs font-semibold text-[var(--yl-brand-primary)]">
                        最高 {prog.bestScore} 分
                      </span>
                    )}
                  </div>

                  <h3 className="text-lg font-semibold text-[var(--yl-ink)] group-hover:text-[var(--yl-brand-primary)] transition-colors">
                    {clip.stationName}
                  </h3>

                  <p className="text-xs sm:text-sm text-[var(--yl-ink-muted)]">
                    {clip.channel} · {clip.program} · {clip.episodeTitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-dashed border-[var(--yl-border)]">
                  <div className="text-xs text-[var(--yl-ink-muted)]">
                    重点训练：{clip.primaryPhenomena.map((p) => PHENOMENON_SHORT[p]).join(' · ')}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectClip(clip)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--yl-brand-primary)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)] transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {prog ? '再次精听' : '登车精听'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 4-Tier Difficulty Presets */}
      <section className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--yl-brand-primary)]">
            CARRIAGE DIFFICULTY · 四档车次配置
          </p>
          <h2 className="text-xl sm:text-2xl font-semibold text-[var(--yl-ink)] mt-0.5">
            自选默认语速、接驳模式与车厢声学滤波
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {DIFFICULTY_PRESETS.map((preset) => {
            const active = profile.preferredPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChangePreset(preset.id)}
                className={`rounded-2xl border p-4 text-left transition-all flex flex-col justify-between gap-3 ${
                  active
                    ? 'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)]/8 shadow-sm'
                    : 'border-[var(--yl-border)] bg-[var(--yl-brand-surface)] hover:border-[var(--yl-brand-primary)]/60'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-tabular text-xs font-semibold text-[var(--yl-brand-primary)]">
                      {preset.cefr} · {preset.speed}x
                    </span>
                    {active && <Check className="w-4 h-4 text-[var(--yl-brand-primary)]" />}
                  </div>
                  <div className="text-base font-semibold text-[var(--yl-ink)]">{preset.name}</div>
                  <p className="text-xs text-[var(--yl-ink-muted)] leading-relaxed">
                    {preset.description}
                  </p>
                </div>

                <div className="text-[11px] font-tabular text-[var(--yl-ink-muted)] pt-2 border-t border-dashed border-[var(--yl-border)]">
                  复听次数：{preset.replayLimit === null ? '不限次' : `建议 ≤ ${preset.replayLimit} 次`}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
