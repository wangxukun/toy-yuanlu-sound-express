'use client';

import React, { useMemo, useState } from 'react';
import { Play, Lock, Sparkles, Compass } from 'lucide-react';
import type {
  AuthorRelationState,
  CefrLevel,
  ClipProgressRecord,
  PodcastClip,
  RailwayLineId,
  SpeechPhenomenon,
} from '@/lib/types';
import { PODCAST_CLIPS, RAILWAY_LINES } from '@/lib/clips-data';

interface LinesViewProps {
  initialLineId: RailwayLineId | 'ALL';
  progressMap: Record<number, ClipProgressRecord>;
  authorRelation: AuthorRelationState;
  onSelectClip: (clip: PodcastClip) => void;
  onGoToPassport: () => void;
}

const CEFR_FILTERS: Array<CefrLevel | 'ALL'> = ['ALL', 'A2', 'B1', 'B2', 'C1'];

const PHENOMENON_LABEL: Record<SpeechPhenomenon, string> = {
  linking: '辅元连读',
  weak_form: '功能词弱读',
  elision: '爆破吞音',
};

export function LinesView({
  initialLineId,
  progressMap,
  authorRelation,
  onSelectClip,
  onGoToPassport,
}: LinesViewProps) {
  const [selectedLine, setSelectedLine] = useState<RailwayLineId | 'ALL'>(initialLineId);
  const [cefrFilter, setCefrFilter] = useState<CefrLevel | 'ALL'>('ALL');

  const bonusUnlocked = authorRelation.isFollowing || authorRelation.hasTripleAction;

  const filteredClips = useMemo(() => {
    return PODCAST_CLIPS.filter((c) => {
      if (selectedLine !== 'ALL' && c.lineId !== selectedLine) return false;
      if (cefrFilter !== 'ALL' && c.cefr !== cefrFilter) return false;
      return true;
    });
  }, [selectedLine, cefrFilter]);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--yl-brand-primary)]">
            RAILWAY NETWORK · 远路五条主题精听主线
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--yl-ink)] mt-1">
            全球播客分级线路时刻表
          </h1>
          <p className="text-sm text-[var(--yl-ink-muted)] mt-1">
            5 条核心主线 100% 免费开放，按口音、语速与 CEFR 等级自由换乘。
          </p>
        </div>

        {/* CEFR Filter */}
        <div className="flex items-center gap-1 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-1">
          {CEFR_FILTERS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setCefrFilter(lvl)}
              className={`rounded-lg px-3 py-1.5 text-xs font-tabular font-semibold transition-colors ${
                cefrFilter === lvl
                  ? 'bg-[var(--yl-brand-primary)] text-white'
                  : 'text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)]'
              }`}
            >
              {lvl === 'ALL' ? '全部等级' : lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Railway Line Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        <button
          type="button"
          onClick={() => setSelectedLine('ALL')}
          className={`rounded-2xl border p-4 text-left transition-all ${
            selectedLine === 'ALL'
              ? 'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)]/10'
              : 'border-[var(--yl-border)] bg-[var(--yl-brand-surface)] hover:border-[var(--yl-brand-primary)]/60'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-tabular text-[var(--yl-brand-primary)] font-semibold">
            <span>ALL LINES</span>
            <span>{PODCAST_CLIPS.length} 站</span>
          </div>
          <div className="text-base font-semibold text-[var(--yl-ink)] mt-1">全网联运总表</div>
          <p className="text-xs text-[var(--yl-ink-muted)] mt-1">
            浏览伦敦、经典慢车、北美跨洲、环球口音与国际新闻全部原声站点。
          </p>
        </button>

        {RAILWAY_LINES.map((line) => {
          const isSelected = selectedLine === line.id;
          const lineClips = PODCAST_CLIPS.filter((c) => c.lineId === line.id);
          const clearedCount = lineClips.filter((c) => Boolean(progressMap[c.clipIndex])).length;
          const locked = Boolean(line.isBonus && !bonusUnlocked);

          return (
            <button
              key={line.id}
              type="button"
              onClick={() => setSelectedLine(line.id)}
              className={`rounded-2xl border p-4 text-left transition-all ${
                isSelected
                  ? 'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)]/10'
                  : 'border-[var(--yl-border)] bg-[var(--yl-brand-surface)] hover:border-[var(--yl-brand-primary)]/60'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-tabular">
                <span className="font-semibold" style={{ color: line.accentHex }}>
                  {line.code} · {line.cefrRange}
                </span>
                <span className="text-[var(--yl-ink-muted)]">
                  {locked ? (
                    <span className="inline-flex items-center gap-1 text-[var(--yl-brand-accent)]">
                      <Lock className="w-3 h-3" /> 彩蛋支线
                    </span>
                  ) : (
                    `${clearedCount}/${lineClips.length} 已盖章`
                  )}
                </span>
              </div>
              <div className="text-base font-semibold text-[var(--yl-ink)] mt-1">{line.name}</div>
              <p className="text-xs text-[var(--yl-ink-muted)] mt-1 line-clamp-2">{line.subtitle}</p>
              <div className="text-[11px] text-[var(--yl-ink-muted)] mt-2 pt-2 border-t border-dashed border-[var(--yl-border)] truncate">
                {line.accentSummary}
              </div>
            </button>
          );
        })}
      </div>

      {/* Station Timetable List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-[var(--yl-ink-muted)]">
          <span>共匹配 {filteredClips.length} 个精听站点</span>
          <span className="font-tabular">按语速与线路编排</span>
        </div>

        <div className="divide-y divide-[var(--yl-border)] rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] overflow-hidden">
          {filteredClips.map((clip) => {
            const prog = progressMap[clip.clipIndex];
            const isLockedBonus = Boolean(clip.isBonus && !bonusUnlocked);
            return (
              <div
                key={clip.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--yl-canvas)]/45 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-tabular text-[var(--yl-ink-muted)]">
                    <span className="font-semibold text-[var(--yl-brand-primary)]">
                      {clip.stationCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{clip.lineName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{clip.cefr}</span>
                    <span aria-hidden="true">·</span>
                    <span>{clip.accent}</span>
                    <span aria-hidden="true">·</span>
                    <span>{clip.wpm} WPM</span>
                    <span aria-hidden="true">·</span>
                    <span>{clip.durationSec}s</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base sm:text-lg font-semibold text-[var(--yl-ink)]">
                      {clip.stationName}
                    </h3>
                    {prog && (
                      <span className="font-tabular text-xs font-semibold text-[var(--yl-brand-accent)]">
                        {'★'.repeat(prog.stars)} {prog.bestScore}分
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[var(--yl-ink-muted)]">
                    {clip.channel} · {clip.program} · {clip.episodeTitle} · 重点：
                    {clip.primaryPhenomena.map((p) => PHENOMENON_LABEL[p]).join(' · ')}
                  </p>
                </div>

                <div className="shrink-0">
                  {isLockedBonus ? (
                    <button
                      type="button"
                      onClick={onGoToPassport}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--yl-brand-accent)] bg-[var(--yl-brand-accent)]/10 px-4 py-2 text-xs font-semibold text-[var(--yl-brand-accent)] hover:bg-[var(--yl-brand-accent)]/20"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      护照页开启彩蛋
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectClip(clip)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--yl-brand-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)] transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {prog ? '复听提分' : '发车精听'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {filteredClips.length === 0 && (
            <div className="p-8 text-center space-y-2">
              <Compass className="w-6 h-6 text-[var(--yl-ink-muted)] mx-auto" />
              <p className="text-sm text-[var(--yl-ink-muted)]">
                当前线路与等级筛选下暂无站点，可切换至「全部等级」查看完整时刻表。
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
