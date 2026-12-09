'use client';

import React, { useMemo, useState } from 'react';
import { RefreshCw, Compass, Sparkles, Play, AlertCircle, CheckCircle2 } from 'lucide-react';
import type {
  ClipProgressRecord,
  ErrorLogEntry,
  PodcastClip,
  SpeechPhenomenon,
  TriageCause,
  UserProfileData,
} from '@/lib/types';
import { PODCAST_CLIPS } from '@/lib/clips-data';
import { detectCrossStationTransfer, getDueClipsSorted } from '@/lib/fsrs';

interface WaystationViewProps {
  todayOffset: number;
  profile: UserProfileData;
  progressMap: Record<number, ClipProgressRecord>;
  errors: ErrorLogEntry[];
  onSelectClip: (clip: PodcastClip) => void;
  onJumpToLines: () => void;
}

const CAUSE_LABEL: Record<TriageCause, string> = {
  vocab: '陌生生词',
  connected_speech: '熟词未辨·连读弱读',
  syntax: '语法断句误解',
};

const PHENOMENON_LABEL: Record<SpeechPhenomenon, string> = {
  linking: '辅元连读',
  weak_form: '功能词弱读',
  elision: '爆破吞音',
};

export function WaystationView({
  todayOffset,
  profile,
  progressMap,
  errors,
  onSelectClip,
  onJumpToLines,
}: WaystationViewProps) {
  const [causeFilter, setCauseFilter] = useState<TriageCause | 'ALL'>('ALL');

  const dueQueue = useMemo(
    () => getDueClipsSorted(progressMap, PODCAST_CLIPS, todayOffset),
    [progressMap, todayOffset]
  );

  const transferMatch = useMemo(
    () => detectCrossStationTransfer(profile, progressMap, PODCAST_CLIPS),
    [profile, progressMap]
  );

  const filteredErrors = useMemo(() => {
    const rev = [...errors].reverse();
    if (causeFilter === 'ALL') return rev;
    return rev.filter((e) => e.causeType === causeFilter);
  }, [errors, causeFilter]);

  const clearedCount = Object.keys(progressMap).length;
  const dueNowCount = dueQueue.filter((d) => d.isDue).length;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--yl-brand-primary)]">
            FSRS WAYSTATION · 驿站复习与错因归档
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--yl-ink)] mt-1">
            动态遗忘曲线复测中心
          </h1>
          <p className="text-sm text-[var(--yl-ink-muted)] mt-1">
            基于 FSRS 稳定性与难度均值回归自动调度复习间隔，并针对连续错因触发异站防背诵迁移。
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-tabular text-[var(--yl-ink-muted)] rounded-xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] px-4 py-2.5">
          <span>
            已入库 <strong className="text-[var(--yl-ink)]">{clearedCount}</strong> 站
          </span>
          <span aria-hidden="true">·</span>
          <span>
            待复测 <strong className="text-[var(--yl-brand-accent)]">{dueNowCount}</strong> 站
          </span>
          <span aria-hidden="true">·</span>
          <span>
            错因记录 <strong className="text-[var(--yl-ink)]">{errors.length}</strong> 条
          </span>
        </div>
      </div>

      {/* Cross-Station Transfer Banner */}
      {transferMatch && (
        <section className="rounded-2xl border border-[var(--yl-brand-accent)] bg-[var(--yl-brand-accent)]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--yl-brand-accent)]">
              <Sparkles className="w-4 h-4" />
              异站迁移挑战已触发 · 反机械背诵机制
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-[var(--yl-ink)]">
              「{PHENOMENON_LABEL[transferMatch.phenomenon]}」已连续错因 {transferMatch.streakCount} 次
            </h2>
            <p className="text-xs sm:text-sm text-[var(--yl-ink-muted)]">
              为避免靠记忆背熟旧文本，系统为你随机抽取了同一语音现象的新站点：
              <strong className="text-[var(--yl-ink)] ml-1">
                {transferMatch.recommendedClip.stationName}（{transferMatch.recommendedClip.cefr} ·{' '}
                {transferMatch.recommendedClip.wpm} WPM）
              </strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectClip(transferMatch.recommendedClip)}
            className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-[var(--yl-brand-accent)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90"
          >
            <Compass className="w-4 h-4" />
            登车迁移验证
          </button>
        </section>
      )}

      {/* FSRS Scheduled Review Queue */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[var(--yl-ink)] flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-[var(--yl-brand-primary)]" />
            FSRS 复测队列
          </h2>
          <span className="text-xs text-[var(--yl-ink-muted)]">
            按记忆提取率 R 与下一次复习日排序
          </span>
        </div>

        {dueQueue.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--yl-border-strong)] bg-[var(--yl-brand-surface)] p-8 text-center space-y-3">
            <CheckCircle2 className="w-7 h-7 text-[var(--yl-brand-primary)] mx-auto" />
            <div className="text-base font-semibold text-[var(--yl-ink)]">
              驿站尚未入库精听站点
            </div>
            <p className="text-sm text-[var(--yl-ink-muted)] max-w-md mx-auto">
              完成任意一站五步精听实训并到站盖章后，系统将自动计算 FSRS 记忆稳定性 S、难度 D 与下次最佳复测日。
            </p>
            <button
              type="button"
              onClick={onJumpToLines}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--yl-brand-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)]"
            >
              前往线路选择首站
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--yl-border)] rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] overflow-hidden">
            {dueQueue.map(({ clip, progress, retrievability, isDue }) => {
              const daysUntil = Math.max(0, progress.nextDueDayOffset - todayOffset);
              const rPct = Math.round(retrievability * 100);
              return (
                <div
                  key={clip.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-tabular text-[var(--yl-ink-muted)]">
                      <span className="font-semibold text-[var(--yl-brand-primary)]">
                        {clip.stationCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{clip.cefr}</span>
                      <span aria-hidden="true">·</span>
                      <span>最佳 {progress.bestScore} 分</span>
                      <span aria-hidden="true">·</span>
                      <span>稳定性 S={progress.stability.toFixed(1)}d</span>
                      <span aria-hidden="true">·</span>
                      <span>难度 D={progress.difficulty.toFixed(1)}</span>
                      <span aria-hidden="true">·</span>
                      <span>提取率 R={rPct}%</span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <h3 className="text-base font-semibold text-[var(--yl-ink)]">
                        {clip.stationName}
                      </h3>
                      <span
                        className={`text-xs font-semibold ${
                          isDue ? 'text-[var(--yl-brand-accent)]' : 'text-[var(--yl-brand-primary)]'
                        }`}
                      >
                        {isDue ? '建议今日复测' : `${daysUntil} 天后复测`}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectClip(clip)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[var(--yl-brand-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)]"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {isDue ? '立即复测' : '提前温习'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3-Cause Error Archive */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-[var(--yl-ink)] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[var(--yl-brand-accent)]" />
            三类卡顿错因档案
          </h2>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-1 text-xs">
            {(
              [
                { id: 'ALL', label: '全部错因' },
                { id: 'connected_speech', label: '连读弱读' },
                { id: 'vocab', label: '陌生生词' },
                { id: 'syntax', label: '语法断句' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCauseFilter(f.id)}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  causeFilter === f.id
                    ? 'bg-[var(--yl-brand-primary)] text-white'
                    : 'text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredErrors.length === 0 ? (
          <div className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-6 text-center text-sm text-[var(--yl-ink-muted)]">
            当前筛选分类下暂无卡顿错因记录。在精听第三步「连轨透视」中标注卡顿词后，将在此集中沉淀。
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredErrors.slice(0, 12).map((err, idx) => {
              const targetClip = PODCAST_CLIPS.find((c) => c.clipIndex === err.clipIdx);
              return (
                <div
                  key={`${err.clipIdx}-${err.wordIdx}-${idx}`}
                  className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-4 flex items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-base text-[var(--yl-ink)]">
                        {err.wordText}
                      </span>
                      <span className="text-xs text-[var(--yl-brand-accent)] font-medium">
                        {CAUSE_LABEL[err.causeType]}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--yl-ink-muted)] truncate">
                      {err.stationName} · {PHENOMENON_LABEL[err.phenomenon]}
                    </div>
                  </div>
                  {targetClip && (
                    <button
                      type="button"
                      onClick={() => onSelectClip(targetClip)}
                      className="shrink-0 rounded-lg border border-[var(--yl-border)] bg-[var(--yl-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)]"
                    >
                      回站精听
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
