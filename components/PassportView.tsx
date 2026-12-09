'use client';

import React, { useState } from 'react';
import {
  Palette,
  Trophy,
  Cloud,
  Check,
  ExternalLink,
  Sparkles,
  BookOpen,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import type {
  AuthorRelationState,
  CloudStorageStatus,
  TrainTheme,
  UserProfileData,
} from '@/lib/types';
import { toyBridge, UP_UID } from '@/lib/toy-bridge';

interface PassportViewProps {
  profile: UserProfileData;
  authorRelation: AuthorRelationState;
  cloudStatus: CloudStorageStatus;
  onChangeTheme: (theme: TrainTheme) => void;
  onUpdateMockRelation: (next: Omit<AuthorRelationState, 'isMockMode'>) => void;
  onManualSync: (simulateRateLimit?: boolean) => void;
  onOpenCheckup: () => void;
}

const THEME_CARRIAGES: Array<{
  id: TrainTheme;
  name: string;
  desc: string;
  swatches: [string, string, string];
  requiresBonus?: boolean;
}> = [
  {
    id: 'paper',
    name: '复古车票纸感（浅色）',
    desc: '经典米白纸纹、站台深青与黄铜琥珀连读钩',
    swatches: ['#F6F2E9', '#144A3E', '#C47B2B'],
  },
  {
    id: 'sleeper',
    name: '午夜卧铺车厢（深色）',
    desc: '夜航蓝黑暗调、低眩光暖白文字，深夜通勤护眼',
    swatches: ['#10181A', '#2EA691', '#E8A441'],
  },
  {
    id: 'sakura',
    name: 'B站樱花粉专列（彩蛋）',
    desc: '关注或一键三连解锁的春季纪念车厢皮肤',
    swatches: ['#FDF6F8', '#C83E6B', '#D97B4A'],
    requiresBonus: true,
  },
];

const BOARD_TABS: Array<{ id: 1 | 2 | 3; label: string; unit: string }> = [
  { id: 1, label: '今日专列速听榜', unit: '分' },
  { id: 2, label: '声途总里程榜', unit: 'km' },
  { id: 3, label: 'C1 疾风耐力榜', unit: '分' },
];

function ListeningRadarSvg({ radar }: { radar: UserProfileData['radar'] }) {
  const axes = [
    { label: '辅元连读', value: radar.linking },
    { label: '功能词弱读', value: radar.weakForm },
    { label: '爆破吞音', value: radar.elision },
    { label: '高速耐力', value: radar.speed },
    { label: '韵律跟读', value: radar.shadowing },
  ];

  const cx = 150;
  const cy = 140;
  const rMax = 92;

  const pointAt = (idx: number, ratio: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / 5;
    return {
      x: cx + Math.cos(angle) * rMax * ratio,
      y: cy + Math.sin(angle) * rMax * ratio,
    };
  };

  const dataPoints = axes
    .map((a, i) => {
      const pt = pointAt(i, Math.max(0.15, Math.min(1, a.value / 100)));
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox="0 0 300 280"
      className="w-full max-w-[290px] mx-auto"
      role="img"
      aria-label="五维自然语流听力雷达图"
    >
      {[0.25, 0.5, 0.75, 1].map((ring) => {
        const pts = axes
          .map((_, i) => {
            const p = pointAt(i, ring);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        return (
          <polygon
            key={ring}
            points={pts}
            fill="none"
            stroke="var(--yl-border-strong)"
            strokeWidth="1"
            strokeDasharray={ring === 1 ? undefined : '3 3'}
          />
        );
      })}

      {axes.map((_, i) => {
        const edge = pointAt(i, 1);
        return (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={edge.x}
            y2={edge.y}
            stroke="var(--yl-border)"
            strokeWidth="1"
          />
        );
      })}

      <polygon
        points={dataPoints}
        fill="var(--yl-brand-primary)"
        fillOpacity="0.22"
        stroke="var(--yl-brand-primary)"
        strokeWidth="2.4"
      />

      {axes.map((a, i) => {
        const pt = pointAt(i, Math.max(0.15, Math.min(1, a.value / 100)));
        const lbl = pointAt(i, 1.24);
        return (
          <g key={a.label}>
            <circle cx={pt.x} cy={pt.y} r="4" fill="var(--yl-brand-accent)" />
            <text
              x={lbl.x}
              y={lbl.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="var(--yl-ink)"
              fontSize="11"
              fontWeight="600"
            >
              {a.label} {a.value}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function PassportView({
  profile,
  authorRelation,
  cloudStatus,
  onChangeTheme,
  onUpdateMockRelation,
  onManualSync,
  onOpenCheckup,
}: PassportViewProps) {
  const [activeBoard, setActiveBoard] = useState<1 | 2 | 3>(1);
  const [navMessage, setNavMessage] = useState<string | null>(null);

  const boards = toyBridge.getLeaderboards(profile);
  const currentEntries = boards[activeBoard];
  const bonusUnlocked = authorRelation.isFollowing || authorRelation.hasTripleAction;

  const handleNavigateAuthor = async () => {
    const res = await toyBridge.navigateToAuthorSpace();
    setNavMessage(res.message);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--yl-brand-primary)]">
            SOUND PASSPORT · 远路旅行护照与车厢配置
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--yl-ink)] mt-1">
            五维语流雷达、排行榜与主题车厢
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenCheckup}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--yl-brand-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)]"
        >
          <Sparkles className="w-3.5 h-3.5" />
          3 分钟耳朵耐力体检
        </button>
      </div>

      {/* Radar + 3-Board Leaderboards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-5 space-y-4">
          <div>
            <div className="text-xs font-semibold text-[var(--yl-brand-primary)]">
              LISTENING WEAKNESS RADAR
            </div>
            <h2 className="text-lg font-semibold text-[var(--yl-ink)]">五维自然语流诊断雷达</h2>
          </div>

          <ListeningRadarSvg radar={profile.radar} />

          <div className="grid grid-cols-3 gap-2 text-center pt-2 border-t border-dashed border-[var(--yl-border)]">
            <div>
              <div className="text-[11px] text-[var(--yl-ink-muted)]">旅人等级</div>
              <div className="font-tabular text-base font-bold text-[var(--yl-ink)]">
                Lv.{profile.level}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--yl-ink-muted)]">累计里程</div>
              <div className="font-tabular text-base font-bold text-[var(--yl-brand-primary)]">
                {profile.mileageKm} km
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--yl-ink-muted)]">已集邮戳</div>
              <div className="font-tabular text-base font-bold text-[var(--yl-brand-accent)]">
                {profile.stamps.length} 枚
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[var(--yl-ink)] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[var(--yl-brand-accent)]" />
              全站列车三榜排行
            </h2>
            <div className="flex items-center gap-1 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)] p-1">
              {BOARD_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveBoard(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    activeBoard === tab.id
                      ? 'bg-[var(--yl-brand-primary)] text-white'
                      : 'text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[var(--yl-border)] rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/55 overflow-hidden">
            {currentEntries.map((entry) => {
              const unit = BOARD_TABS.find((t) => t.id === activeBoard)?.unit ?? '';
              return (
                <div
                  key={`${activeBoard}-${entry.nickname}`}
                  className={`px-4 py-3 flex items-center justify-between gap-3 ${
                    entry.isSelf ? 'bg-[var(--yl-brand-primary)]/10' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`font-tabular w-6 text-center text-sm font-bold ${
                        entry.rank <= 3
                          ? 'text-[var(--yl-brand-accent)]'
                          : 'text-[var(--yl-ink-muted)]'
                      }`}
                    >
                      0{entry.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--yl-ink)] truncate">
                        {entry.nickname}
                      </div>
                      <div className="text-xs text-[var(--yl-ink-muted)]">{entry.badge}</div>
                    </div>
                  </div>
                  <div className="font-tabular text-sm font-bold text-[var(--yl-brand-primary)] shrink-0">
                    {entry.score} {unit}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 3 Theme Carriages + Author Relation Easter Egg (Non-Blocking Core) */}
      <section className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--yl-ink)] flex items-center gap-2">
              <Palette className="w-4 h-4 text-[var(--yl-brand-primary)]" />
              主题车厢切换（三套专属外观）
            </h2>
            <p className="text-xs sm:text-sm text-[var(--yl-ink-muted)] mt-1">
              所有 5 条核心主线 100% 免费开放；樱花粉车厢与绕口令支线为 B站互动彩蛋，不影响任何核心学习功能。
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {THEME_CARRIAGES.map((themeItem) => {
            const active = profile.theme === themeItem.id;
            const locked = Boolean(themeItem.requiresBonus && !bonusUnlocked);
            return (
              <button
                key={themeItem.id}
                type="button"
                disabled={locked}
                aria-pressed={active}
                onClick={() => onChangeTheme(themeItem.id)}
                className={`rounded-2xl border p-4 text-left transition-all space-y-2.5 ${
                  active
                    ? 'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)]/10 ring-1 ring-[var(--yl-brand-primary)]'
                    : locked
                      ? 'border-[var(--yl-border)] bg-[var(--yl-canvas)]/40 opacity-65 cursor-not-allowed'
                      : 'border-[var(--yl-border)] bg-[var(--yl-canvas)]/55 hover:border-[var(--yl-brand-primary)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {themeItem.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="w-4 h-4 rounded-full border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  {active && <Check className="w-4 h-4 text-[var(--yl-brand-primary)]" />}
                </div>
                <div className="text-sm font-semibold text-[var(--yl-ink)]">{themeItem.name}</div>
                <p className="text-xs text-[var(--yl-ink-muted)] leading-relaxed">
                  {locked ? '开启下方关注或三连彩蛋状态即可启用' : themeItem.desc}
                </p>
              </button>
            );
          })}
        </div>

        {/* Bilibili Author Relation & Mock Preview Switch */}
        <div className="rounded-xl border border-dashed border-[var(--yl-border-strong)] bg-[var(--yl-canvas)]/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[var(--yl-brand-primary)]">
              B站互动彩蛋状态 · {authorRelation.isMockMode ? 'Web 预览可模拟验证' : 'B站 Toy 实机同步'}
            </div>
            <p className="text-xs text-[var(--yl-ink-muted)]">
              关注 UP主「远路漫漫」(UID: {UP_UID}) 或为关联视频一键三连，可解锁樱花粉车厢与绕口令秘境支线。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {authorRelation.isMockMode && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMockRelation({
                      isFollowing: !authorRelation.isFollowing,
                      hasTripleAction: authorRelation.hasTripleAction,
                      fansMedalLevel: !authorRelation.isFollowing ? 6 : 0,
                    })
                  }
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    authorRelation.isFollowing
                      ? 'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)] text-white'
                      : 'border-[var(--yl-border)] bg-[var(--yl-brand-surface)] text-[var(--yl-ink)]'
                  }`}
                >
                  {authorRelation.isFollowing ? '已模拟关注 UP' : '模拟关注解锁彩蛋'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMockRelation({
                      isFollowing: authorRelation.isFollowing,
                      hasTripleAction: !authorRelation.hasTripleAction,
                      fansMedalLevel: authorRelation.fansMedalLevel,
                    })
                  }
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    authorRelation.hasTripleAction
                      ? 'border-[var(--yl-brand-accent)] bg-[var(--yl-brand-accent)] text-white'
                      : 'border-[var(--yl-border)] bg-[var(--yl-brand-surface)] text-[var(--yl-ink)]'
                  }`}
                >
                  {authorRelation.hasTripleAction ? '已模拟一键三连' : '模拟一键三连'}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleNavigateAuthor}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--yl-brand-primary)]/40 bg-[var(--yl-brand-primary)]/10 px-3 py-1.5 text-xs font-semibold text-[var(--yl-brand-primary)] hover:bg-[var(--yl-brand-primary)]/20"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              前往 UP 主空间
            </button>
          </div>
        </div>

        {navMessage && (
          <p className="text-xs text-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)]/10 rounded-xl px-3.5 py-2.5">
            {navMessage}
          </p>
        )}
      </section>

      {/* Cloud Storage Sharding + 3-Platform Guide & Compliance Disclaimer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--yl-ink)] flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[var(--yl-brand-primary)]" />
              B站云存档 128-Key 分片引擎
            </h2>
            <span className="font-tabular text-xs font-semibold text-[var(--yl-brand-primary)]">
              {cloudStatus.usedKeys} / {cloudStatus.maxKeys} Keys
            </span>
          </div>

          <p className="text-xs text-[var(--yl-ink-muted)] leading-relaxed">
            采用专属命名空间 <code className="font-tabular">yuanlu_express:</code> 隔离本地缓存，并按{' '}
            <code className="font-tabular">p_profile / p_daily_log / p_prog_0..3 / p_err_0..9</code>{' '}
            分片压缩，每条键值严格 ≤ 1024B，仅在完成站点或变更配置时触发脏分片增量写入。
          </p>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <button
              type="button"
              onClick={() => onManualSync(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--yl-brand-primary)] px-3.5 py-2 font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              立即同步云分片
            </button>
            <button
              type="button"
              onClick={() => onManualSync(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)] px-3.5 py-2 font-medium text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)]"
            >
              测试 307044 限流退避
            </button>
          </div>

          <div className="text-[11px] font-tabular text-[var(--yl-ink-muted)] pt-2 border-t border-dashed border-[var(--yl-border)] flex flex-wrap gap-x-3 gap-y-1">
            <span>上次同步：{cloudStatus.lastSyncAt ?? '本地缓存实时就绪'}</span>
            <span>·</span>
            <span>待重试分片：{cloudStatus.dirtyKeysCount}</span>
            {cloudStatus.backoffActive && (
              <>
                <span>·</span>
                <span className="text-[var(--yl-brand-accent)] font-semibold">
                  已触发 307044 指数退避保护，本地数据安全保留
                </span>
              </>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-5 space-y-3.5">
          <h2 className="text-base font-semibold text-[var(--yl-ink)] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--yl-brand-accent)]" />
            远路三端协同精听指南
          </h2>
          <div className="space-y-2 text-xs text-[var(--yl-ink-muted)] leading-relaxed">
            <p>
              <strong className="text-[var(--yl-ink)]">1. B站 Toy 碎片速听：</strong>
              每日 3 分钟登车完成盲听检票、连读透视与本地双轨跟读，巩固自然语流反射。
            </p>
            <p>
              <strong className="text-[var(--yl-ink)]">2. B站 UP主「远路漫漫」精讲：</strong>
              站内搜索「远路漫漫」或直达 UID {UP_UID} 观看长视频播客解析与词汇拆解。
            </p>
            <p>
              <strong className="text-[var(--yl-ink)]">3. 远路播客完整长文复盘：</strong>
              通过到站票根档案复制单集标题与 Markdown 笔记，开展 6–15 分钟长音频泛听。
            </p>
          </div>

          <div className="pt-2.5 border-t border-dashed border-[var(--yl-border)] flex items-start gap-2 text-[11px] text-[var(--yl-ink-muted)]">
            <ShieldCheck className="w-4 h-4 text-[var(--yl-brand-primary)] shrink-0 mt-0.5" />
            <span>
              本工具为个人制作的英语精听教学辅助工具，非相关媒体官方产品，音频版权归原权利方所有。
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
