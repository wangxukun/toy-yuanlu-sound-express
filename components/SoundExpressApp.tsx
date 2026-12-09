'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  TrainFront,
  Compass,
  Map,
  RefreshCw,
  BookMarked,
  Sparkles,
  Moon,
  Sun,
} from 'lucide-react';
import type {
  AuthorRelationState,
  ClipProgressRecord,
  CloudStorageStatus,
  DifficultyPreset,
  EarCheckupResult,
  ErrorLogEntry,
  NavTab,
  PodcastClip,
  RailwayLineId,
  TrainTheme,
  UserProfileData,
} from '@/lib/types';
import { PODCAST_CLIPS } from '@/lib/clips-data';
import { dateKeyToDayOffset, selectDailyExpressClip } from '@/lib/daily-seed';
import {
  detectCrossStationTransfer,
  getDueClipsSorted,
  updateClipProgressRecord,
} from '@/lib/fsrs';
import {
  createDefaultProfile,
  deserializeShardsToState,
  toyBridge,
  type PersistedAppState,
} from '@/lib/toy-bridge';
import { audioEngine } from '@/lib/audio-engine';
import { DeparturesView } from './DeparturesView';
import { LinesView } from './LinesView';
import { WaystationView } from './WaystationView';
import { PassportView } from './PassportView';
import { TrainWorkbench, type SessionCompletionPayload } from './TrainWorkbench';
import { EarCheckupModal } from './EarCheckupModal';
import { PosterModal, type PosterPayload } from './PosterModal';

interface SoundExpressAppProps {
  initialDateKey: string;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'departures', label: '发车', icon: Compass },
  { id: 'lines', label: '线路', icon: Map },
  { id: 'waystation', label: '驿站', icon: RefreshCw },
  { id: 'passport', label: '护照', icon: BookMarked },
];

function applyThemeToDocument(theme: TrainTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('dark', 'theme-sakura');
  if (theme === 'sleeper') {
    root.classList.add('dark');
  } else if (theme === 'sakura') {
    root.classList.add('theme-sakura');
  }
}

function lookupClipWord(clipIdx: number, wordIdx: number): { wordText: string; stationName: string } {
  const clip = PODCAST_CLIPS.find((c) => c.clipIndex === clipIdx);
  const token = clip?.words.find((w) => w.idx === wordIdx);
  return {
    wordText: token?.text.replace(/[.,!?]+$/g, '') ?? `Word #${wordIdx + 1}`,
    stationName: clip?.stationName ?? `站点 #${clipIdx + 1}`,
  };
}

export function SoundExpressApp({ initialDateKey }: SoundExpressAppProps) {
  const dateKey = initialDateKey;
  const todayOffset = useMemo(() => dateKeyToDayOffset(dateKey), [dateKey]);
  const dailyClip = useMemo(() => selectDailyExpressClip(PODCAST_CLIPS, dateKey), [dateKey]);

  const [activeTab, setActiveTab] = useState<NavTab>('departures');
  const [selectedLineFilter, setSelectedLineFilter] = useState<RailwayLineId | 'ALL'>('ALL');
  const [activeClip, setActiveClip] = useState<PodcastClip | null>(null);
  const [checkupOpen, setCheckupOpen] = useState(false);
  const [posterPayload, setPosterPayload] = useState<PosterPayload | null>(null);

  const [profile, setProfile] = useState<UserProfileData>(() => createDefaultProfile(todayOffset));
  const [progressMap, setProgressMap] = useState<Record<number, ClipProgressRecord>>({});
  const [errors, setErrors] = useState<ErrorLogEntry[]>([]);
  const [authorRelation, setAuthorRelation] = useState<AuthorRelationState>({
    isFollowing: false,
    hasTripleAction: false,
    fansMedalLevel: 0,
    isMockMode: true,
  });
  const [cloudStatus, setCloudStatus] = useState<CloudStorageStatus>({
    usedKeys: 2,
    maxKeys: 128,
    dirtyKeysCount: 0,
    lastSyncAt: null,
    backoffActive: false,
    lastErrorCode: null,
  });

  // Synchronously hydrate from localStorage first on client mount (ensures immediate theme & state restore on reload),
  // then check live Bilibili Toy cloud storage if running inside Bilibili Toy container.
  useEffect(() => {
    let cancelled = false;

    const localShards = toyBridge.readLocalCache();
    const hasLocal = Object.keys(localShards).length > 0;
    const hydratedLocal = hasLocal
      ? deserializeShardsToState(localShards, lookupClipWord, todayOffset)
      : null;

    if (hydratedLocal) {
      applyThemeToDocument(hydratedLocal.profile.theme);
    }

    const autostart =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1';

    Promise.resolve().then(() => {
      if (cancelled) return;
      if (hydratedLocal) {
        setProfile(hydratedLocal.profile);
        setProgressMap(hydratedLocal.progress);
        setErrors(hydratedLocal.errors);
        setCloudStatus(toyBridge.getCloudStatus(Object.keys(localShards).length));
      }
      if (autostart) {
        setActiveClip(dailyClip);
      }
    });

    toyBridge.getAuthorRelation().then((rel) => {
      if (!cancelled) setAuthorRelation(rel);
    });

    if (toyBridge.isLiveBilibiliEnv()) {
      toyBridge.loadAllShards().then((merged) => {
        if (cancelled || Object.keys(merged).length === 0) return;
        const hydrated = deserializeShardsToState(merged, lookupClipWord, todayOffset);
        applyThemeToDocument(hydrated.profile.theme);
        setProfile(hydrated.profile);
        setProgressMap(hydrated.progress);
        setErrors(hydrated.errors);
        setCloudStatus(toyBridge.getCloudStatus(Object.keys(merged).length));
      });
    }

    return () => {
      cancelled = true;
    };
  }, [dailyClip, todayOffset]);

  const persistState = (
    nextProfile: UserProfileData,
    nextProgress: Record<number, ClipProgressRecord>,
    nextErrors: ErrorLogEntry[],
    simulateRateLimit = false
  ) => {
    const nextState: PersistedAppState = {
      profile: nextProfile,
      progress: nextProgress,
      errors: nextErrors,
    };
    toyBridge.flushDirtyShards(nextState, simulateRateLimit).then((res) => {
      setCloudStatus(res.status);
    });
  };

  const handleChangeTheme = (theme: TrainTheme) => {
    applyThemeToDocument(theme);
    const nextProfile: UserProfileData = { ...profile, theme };
    setProfile(nextProfile);
    persistState(nextProfile, progressMap, errors);
  };

  const handleQuickToggleDark = () => {
    handleChangeTheme(profile.theme === 'sleeper' ? 'paper' : 'sleeper');
  };

  const handleChangePreset = (preferredPreset: DifficultyPreset['id']) => {
    const nextProfile: UserProfileData = { ...profile, preferredPreset };
    setProfile(nextProfile);
    persistState(nextProfile, progressMap, errors);
  };

  const handleSelectClip = (clip: PodcastClip) => {
    audioEngine.stop();
    audioEngine.playSfx('flap');
    setActiveClip(clip);
  };

  const handleCompleteSession = (payload: SessionCompletionPayload) => {
    const { clip, totalScore, assemblyAccuracy, shadowScore, triageRecords, mileageEarned } = payload;

    const causes = triageRecords.map((r) => r.cause);
    const updatedProg = updateClipProgressRecord(
      progressMap[clip.clipIndex],
      clip.clipIndex,
      totalScore,
      causes,
      todayOffset
    );
    const nextProgress: Record<number, ClipProgressRecord> = {
      ...progressMap,
      [clip.clipIndex]: updatedProg,
    };

    const newErrorEntries: ErrorLogEntry[] = triageRecords.map((r) => ({
      clipIdx: clip.clipIndex,
      wordIdx: r.wordIdx,
      causeType: r.cause,
      phenomenon: r.phenomenon,
      dueDayOffset: updatedProg.nextDueDayOffset,
      wordText: r.wordText,
      stationName: clip.stationName,
    }));
    const nextErrors = [...errors, ...newErrorEntries].slice(-300);

    // Update phenomenon consecutive fail streaks for Cross-Station Transfer
    const nextFailStreaks = { ...profile.phenomenonFailStreaks };
    const missedPhenomena = new Set(triageRecords.map((r) => r.phenomenon));
    for (const phen of ['linking', 'weak_form', 'elision'] as const) {
      if (missedPhenomena.has(phen)) {
        nextFailStreaks[phen] = (nextFailStreaks[phen] ?? 0) + 1;
      } else if (clip.primaryPhenomena.includes(phen) && assemblyAccuracy >= 85) {
        nextFailStreaks[phen] = 0;
      }
    }

    const blend = (prev: number, current: number) =>
      Math.min(99, Math.max(20, Math.round(prev * 0.65 + current * 0.35)));

    const nextMileage = profile.mileageKm + mileageEarned;
    const nextLevel = Math.max(1, Math.floor(nextMileage / 120) + 1);
    const isDailyClip = clip.id === dailyClip.id;
    const nextDailyDates =
      isDailyClip && !profile.completedDailyDates.includes(dateKey)
        ? [...profile.completedDailyDates, dateKey]
        : profile.completedDailyDates;
    const nextStamps = profile.stamps.includes(clip.stationCode)
      ? profile.stamps
      : [...profile.stamps, clip.stationCode];

    const nextStreak =
      profile.lastActiveDayOffset === todayOffset
        ? Math.max(1, profile.streakDays)
        : profile.lastActiveDayOffset === todayOffset - 1
          ? profile.streakDays + 1
          : 1;

    const nextProfile: UserProfileData = {
      ...profile,
      level: nextLevel,
      mileageKm: nextMileage,
      streakDays: nextStreak,
      lastActiveDayOffset: todayOffset,
      radar: {
        linking: clip.primaryPhenomena.includes('linking')
          ? blend(profile.radar.linking, assemblyAccuracy)
          : profile.radar.linking,
        weakForm: clip.primaryPhenomena.includes('weak_form')
          ? blend(profile.radar.weakForm, assemblyAccuracy)
          : profile.radar.weakForm,
        elision: clip.primaryPhenomena.includes('elision')
          ? blend(profile.radar.elision, assemblyAccuracy)
          : profile.radar.elision,
        speed: blend(profile.radar.speed, Math.min(99, Math.round((clip.wpm / 195) * totalScore))),
        shadowing: blend(profile.radar.shadowing, shadowScore),
      },
      phenomenonFailStreaks: nextFailStreaks,
      completedDailyDates: nextDailyDates,
      stamps: nextStamps,
    };

    setProfile(nextProfile);
    setProgressMap(nextProgress);
    setErrors(nextErrors);
    persistState(nextProfile, nextProgress, nextErrors);
  };

  const handleCompleteCheckup = (res: EarCheckupResult) => {
    const nextProfile: UserProfileData = {
      ...profile,
      earCheckupResult: res,
      radar: {
        ...profile.radar,
        speed: Math.max(profile.radar.speed, Math.min(99, Math.round((res.maxComfortableWpm / 195) * 100))),
      },
    };
    setProfile(nextProfile);
    persistState(nextProfile, progressMap, errors);
  };

  const handleUpdateMockRelation = (next: Omit<AuthorRelationState, 'isMockMode'>) => {
    toyBridge.saveMockAuthorRelation(next);
    setAuthorRelation({ ...next, isMockMode: true });
  };

  const dueCount = useMemo(
    () => getDueClipsSorted(progressMap, PODCAST_CLIPS, todayOffset).filter((d) => d.isDue).length,
    [progressMap, todayOffset]
  );

  const transferMatch = useMemo(
    () => detectCrossStationTransfer(profile, progressMap, PODCAST_CLIPS, activeClip?.clipIndex),
    [profile, progressMap, activeClip?.clipIndex]
  );

  const handleOpenSessionPoster = (payload: SessionCompletionPayload) => {
    const firstNote = payload.clip.phraseNotes[0];
    setPosterPayload({
      kind: 'session',
      title: payload.clip.stationName,
      subtitle: `${payload.clip.lineName} · ${payload.clip.channel} ${payload.clip.program}`,
      stationCode: payload.clip.stationCode,
      cefr: payload.clip.cefr,
      wpm: payload.clip.wpm,
      score: payload.totalScore,
      mileageKm: profile.mileageKm,
      highlightNote: firstNote
        ? `${firstNote.phrase} ${firstNote.ipa} — ${firstNote.meaning}`
        : payload.clip.translationZh,
      dateKey,
    });
  };

  const handleOpenCheckupPoster = (res: EarCheckupResult) => {
    setPosterPayload({
      kind: 'checkup',
      title: res.personaTitle,
      subtitle: `推荐首刷 ${res.recommendedLine} · ${res.recommendedLevel} 舒适听辨`,
      stationCode: `${res.recommendedLine}-PASS`,
      cefr: res.recommendedLevel,
      wpm: res.maxComfortableWpm,
      score: res.score,
      mileageKm: profile.mileageKm,
      highlightNote: res.diagnosisSummary,
      dateKey: res.date,
    });
  };

  return (
    <div className="min-h-screen bg-[var(--yl-canvas)] text-[var(--yl-ink)] flex flex-col">
      {/* Desktop 3-Zone Top Bar & Compact Mobile Header (Mobile height: 48px) */}
      <header className="sticky top-0 z-30 h-12 md:h-16 border-b border-[var(--yl-border)] bg-[var(--yl-brand-surface)]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Identity */}
          <button
            type="button"
            onClick={() => {
              audioEngine.stop();
              setActiveClip(null);
              setActiveTab('departures');
            }}
            className="flex items-center gap-2.5 text-left shrink-0"
          >
            <span className="w-8 h-8 rounded-xl bg-[var(--yl-brand-primary)] text-white flex items-center justify-center shadow-sm">
              <TrainFront className="w-4 h-4" />
            </span>
            <div className="leading-tight">
              <div className="text-sm sm:text-base font-bold tracking-tight text-[var(--yl-ink)]">
                远路·声音列车
              </div>
              <div className="hidden sm:block text-[10px] font-tabular tracking-wider text-[var(--yl-ink-muted)]">
                YUANLU SOUND EXPRESS
              </div>
            </div>
          </button>

          {/* Zone 2: Desktop Center 4-Tab Nav */}
          <nav aria-label="主导航" className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isCurrent = !activeClip && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    audioEngine.stop();
                    setActiveClip(null);
                    setActiveTab(item.id);
                  }}
                  className={`relative inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                    isCurrent
                      ? 'bg-[var(--yl-brand-primary)] text-white font-semibold'
                      : 'text-[var(--yl-ink-muted)] hover:bg-[var(--yl-canvas)] hover:text-[var(--yl-ink)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                  {item.id === 'waystation' && dueCount > 0 && (
                    <span
                      className={`font-tabular text-[11px] font-bold ${
                        isCurrent ? 'text-white/90' : 'text-[var(--yl-brand-accent)]'
                      }`}
                    >
                      ({dueCount})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Right Utility Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCheckupOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)] transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--yl-brand-accent)]" />
              3 分钟体检
            </button>

            <button
              type="button"
              onClick={handleQuickToggleDark}
              aria-label={profile.theme === 'sleeper' ? '切换为复古车票纸感浅色主题' : '切换为午夜卧铺车厢深色主题'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)] text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)] transition-colors"
            >
              {profile.theme === 'sleeper' ? (
                <Sun className="w-4 h-4 text-[var(--yl-brand-accent)]" />
              ) : (
                <Moon className="w-4 h-4 text-[var(--yl-brand-primary)]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-20 md:pb-10">
        {activeClip ? (
          <TrainWorkbench
            key={activeClip.id}
            clip={activeClip}
            presetId={profile.preferredPreset}
            dateKey={dateKey}
            transferMatch={transferMatch}
            onExit={() => setActiveClip(null)}
            onCompleteSession={handleCompleteSession}
            onOpenPoster={handleOpenSessionPoster}
            onSelectClip={handleSelectClip}
          />
        ) : activeTab === 'departures' ? (
          <DeparturesView
            dailyClip={dailyClip}
            dateKey={dateKey}
            profile={profile}
            progressMap={progressMap}
            dueCount={dueCount}
            onSelectClip={handleSelectClip}
            onOpenCheckup={() => setCheckupOpen(true)}
            onChangePreset={handleChangePreset}
            onJumpToLines={() => {
              setSelectedLineFilter('ALL');
              setActiveTab('lines');
            }}
          />
        ) : activeTab === 'lines' ? (
          <LinesView
            key={selectedLineFilter}
            initialLineId={selectedLineFilter}
            progressMap={progressMap}
            authorRelation={authorRelation}
            onSelectClip={handleSelectClip}
            onGoToPassport={() => setActiveTab('passport')}
          />
        ) : activeTab === 'waystation' ? (
          <WaystationView
            todayOffset={todayOffset}
            profile={profile}
            progressMap={progressMap}
            errors={errors}
            onSelectClip={handleSelectClip}
            onJumpToLines={() => {
              setSelectedLineFilter('ALL');
              setActiveTab('lines');
            }}
          />
        ) : (
          <PassportView
            profile={profile}
            authorRelation={authorRelation}
            cloudStatus={cloudStatus}
            onChangeTheme={handleChangeTheme}
            onUpdateMockRelation={handleUpdateMockRelation}
            onManualSync={(simulateRateLimit) =>
              persistState(profile, progressMap, errors, simulateRateLimit)
            }
            onOpenCheckup={() => setCheckupOpen(true)}
          />
        )}
      </main>

      {/* Mobile Compact Fixed Bottom 4-Tab Bar (height: 56px; combined mobile sticky = 104px <= 126px / 15%) */}
      <nav
        aria-label="移动端底部导航"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-[var(--yl-border)] bg-[var(--yl-brand-surface)]/95 backdrop-blur-md grid grid-cols-4"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isCurrent = !activeClip && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                audioEngine.stop();
                setActiveClip(null);
                setActiveTab(item.id);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                isCurrent ? 'text-[var(--yl-brand-primary)] font-semibold' : 'text-[var(--yl-ink-muted)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <EarCheckupModal
        open={checkupOpen}
        dateKey={dateKey}
        onClose={() => setCheckupOpen(false)}
        onComplete={handleCompleteCheckup}
        onOpenBoardingPass={(res) => {
          setCheckupOpen(false);
          handleOpenCheckupPoster(res);
        }}
        onJumpToLine={(lineId) => {
          setSelectedLineFilter(lineId);
          setActiveClip(null);
          setActiveTab('lines');
        }}
      />

      <PosterModal payload={posterPayload} onClose={() => setPosterPayload(null)} />
    </div>
  );
}
