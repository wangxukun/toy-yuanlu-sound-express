'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Play,
  Pause,
  RotateCcw,
  Repeat,
  Volume2,
  Eye,
  EyeOff,
  CheckCircle2,
  Sparkles,
  Award,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Share2,
  Compass,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import type {
  AmbientFilterMode,
  AssemblyMode,
  DifficultyPreset,
  PodcastClip,
  SpeechPhenomenon,
  TriageCause,
} from '@/lib/types';
import { DIFFICULTY_PRESETS } from '@/lib/clips-data';
import { audioEngine } from '@/lib/audio-engine';
import { scoreClozeOrInitial, scoreTileAssembly } from '@/lib/daily-seed';
import type { TransferChallengeMatch } from '@/lib/fsrs';
import type { ShadowingEvaluation } from '@/lib/yin-pitch';
import { toyBridge, UP_UID } from '@/lib/toy-bridge';
import { TicketWaveform } from './TicketWaveform';
import { PitchShadowCanvas } from './PitchShadowCanvas';

export interface SessionCompletionPayload {
  clip: PodcastClip;
  totalScore: number;
  gistCorrect: boolean;
  assemblyAccuracy: number;
  shadowScore: number;
  triageRecords: Array<{ wordIdx: number; wordText: string; cause: TriageCause; phenomenon: SpeechPhenomenon }>;
  mileageEarned: number;
  stars: number;
}

interface TrainWorkbenchProps {
  clip: PodcastClip;
  presetId: DifficultyPreset['id'];
  dateKey: string;
  transferMatch: TransferChallengeMatch | null;
  onExit: () => void;
  onCompleteSession: (payload: SessionCompletionPayload) => void;
  onOpenPoster: (payload: SessionCompletionPayload) => void;
  onSelectClip: (clip: PodcastClip) => void;
}

const STEP_META = [
  { num: 1, title: '盲听检票', sub: '主旨与卡顿打孔' },
  { num: 2, title: '轨道接驳', sub: '零UGC精准拼装' },
  { num: 3, title: '连轨透视', sub: '语音拆解与归因' },
  { num: 4, title: '双轨跟读', sub: '本地音高曲线' },
  { num: 5, title: '到站盖章', sub: '档案与战绩卡' },
] as const;

const SPEED_OPTIONS = [0.75, 0.85, 1.0, 1.15, 1.25];

const AMBIENT_OPTIONS: Array<{ id: AmbientFilterMode; label: string; desc: string }> = [
  { id: 'quiet', label: '静音头等车厢', desc: '纯净原声' },
  { id: 'rain_cafe', label: '窗外轻雨咖啡', desc: '轻度环境底噪' },
  { id: 'station_radio', label: '复古站台广播', desc: '300-3400Hz 带通' },
];

const PHENOMENON_LABELS: Record<SpeechPhenomenon, string> = {
  linking: '辅元连读',
  weak_form: '功能词弱读',
  elision: '爆破音吞音',
};

const CAUSE_OPTIONS: Array<{ id: TriageCause; label: string; hint: string }> = [
  { id: 'vocab', label: '陌生生词', hint: '看到文本也不认识' },
  { id: 'connected_speech', label: '熟词未辨·连读弱读', hint: '认识词但语流里没听出' },
  { id: 'syntax', label: '语法断句误解', hint: '意群或时态结构理解偏差' },
];

function deterministicShuffle(items: string[], seed: number): string[] {
  const arr = [...items];
  let s = (seed + 1) * 9301 + 49297;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function TrainWorkbench({
  clip,
  presetId,
  transferMatch,
  onExit,
  onCompleteSession,
  onOpenPoster,
  onSelectClip,
}: TrainWorkbenchProps) {
  const preset = useMemo(
    () => DIFFICULTY_PRESETS.find((p) => p.id === presetId) ?? DIFFICULTY_PRESETS[1],
    [presetId]
  );

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [speed, setSpeed] = useState<number>(preset.speed);
  const [ambient, setAmbient] = useState<AmbientFilterMode>(preset.defaultAmbient);
  const [loopActive, setLoopActive] = useState(false);
  const [punchMarks, setPunchMarks] = useState<number[]>([]);

  // Step 1: Gist
  const [gistChoice, setGistChoice] = useState<number | null>(null);

  // Step 2: Assembly
  const [assemblyMode, setAssemblyMode] = useState<AssemblyMode>(preset.defaultAssemblyMode);
  const [chosenTiles, setChosenTiles] = useState<Array<{ id: string; text: string }>>([]);
  const [clozeAnswers, setClozeAnswers] = useState<Record<number, string>>({});
  const [initialAnswers, setInitialAnswers] = useState<Record<number, string>>({});
  const [assemblyChecked, setAssemblyChecked] = useState(false);
  const [assemblyAccuracy, setAssemblyAccuracy] = useState<number>(0);
  const [wrongWordIndices, setWrongWordIndices] = useState<number[]>([]);

  // Step 3: X-Ray & Triage
  const [showLinking, setShowLinking] = useState(true);
  const [showWeakForms, setShowWeakForms] = useState(true);
  const [showElision, setShowElision] = useState(true);
  const [showTranslation, setShowTranslation] = useState(true);
  const [selectedTriageWordIdx, setSelectedTriageWordIdx] = useState<number | null>(null);
  const [triageMap, setTriageMap] = useState<Record<number, TriageCause>>({});

  // Step 4: Shadowing
  const [shadowEval, setShadowEval] = useState<ShadowingEvaluation | null>(null);

  // Step 5: Completion & Episode Ticket Archive
  const [completedPayload, setCompletedPayload] = useState<SessionCompletionPayload | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [navHint, setNavHint] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      audioEngine.stop();
    };
  }, []);

  const focusWords = useMemo(
    () =>
      clip.words.filter(
        (w) => w.idx >= clip.focusSegment.startWordIdx && w.idx <= clip.focusSegment.endWordIdx
      ),
    [clip]
  );

  const focusRange = useMemo<[number, number]>(() => {
    const first = focusWords[0];
    const last = focusWords[focusWords.length - 1];
    return [first?.start ?? 0, last?.end ?? clip.durationSec];
  }, [focusWords, clip.durationSec]);

  const clozeWords = useMemo(
    () => clip.words.filter((w) => w.isClozeTarget),
    [clip.words]
  );

  const tileBank = useMemo(() => {
    const expectedTexts = focusWords.map((w) => w.text.replace(/[.,!?]+$/g, ''));
    const all = [...expectedTexts, ...clip.focusSegment.distractors];
    const shuffled = deterministicShuffle(all, clip.clipIndex * 17 + focusWords.length);
    return shuffled.map((text, i) => ({ id: `${clip.id}-tile-${i}`, text }));
  }, [clip.id, clip.clipIndex, clip.focusSegment.distractors, focusWords]);

  const activeLoopRange: [number, number] | null = loopActive ? focusRange : null;

  const handleTogglePlay = () => {
    if (isPlaying) {
      audioEngine.stop();
      setIsPlaying(false);
      return;
    }
    const startAt =
      currentTime >= clip.durationSec - 0.15
        ? activeLoopRange
          ? activeLoopRange[0]
          : 0
        : currentTime;
    audioEngine.playClip(clip, {
      startTime: startAt,
      loopRange: activeLoopRange,
      speed,
      ambient,
      onTimeUpdate: (t, playing) => {
        setCurrentTime(t);
        setIsPlaying(playing);
      },
    });
  };

  const handlePlayFrom = (sec: number, loop: [number, number] | null = activeLoopRange) => {
    setCurrentTime(sec);
    audioEngine.playClip(clip, {
      startTime: sec,
      loopRange: loop,
      speed,
      ambient,
      onTimeUpdate: (t, playing) => {
        setCurrentTime(t);
        setIsPlaying(playing);
      },
    });
  };

  const handleSeek = (sec: number) => {
    setCurrentTime(sec);
    if (isPlaying) {
      audioEngine.seekTo(sec);
    }
  };

  const handleChangeSpeed = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    audioEngine.setSpeed(nextSpeed);
  };

  const handleChangeAmbient = (nextAmbient: AmbientFilterMode) => {
    setAmbient(nextAmbient);
    audioEngine.setAmbientMode(nextAmbient);
  };

  const handleToggleLoop = () => {
    const next = !loopActive;
    setLoopActive(next);
    if (isPlaying) {
      handlePlayFrom(next ? focusRange[0] : currentTime, next ? focusRange : null);
    }
  };

  const handleAddPunch = (sec: number) => {
    audioEngine.playSfx('punch');
    setPunchMarks((prev) => {
      const next = [...prev, Number(sec.toFixed(1))].sort((a, b) => a - b);
      return next.slice(-8);
    });
  };

  const handleCheckAssembly = () => {
    if (assemblyMode === 'tiles') {
      const expected = focusWords.map((w) => w.text.replace(/[.,!?]+$/g, ''));
      const chosen = chosenTiles.map((t) => t.text);
      const res = scoreTileAssembly(expected, chosen);
      setAssemblyAccuracy(res.accuracy);
      const wrongIdxs = res.mismatchedIndices.map((mIdx) => focusWords[mIdx]?.idx ?? 0);
      setWrongWordIndices(wrongIdxs);
      setAssemblyChecked(true);
      audioEngine.playSfx(res.accuracy >= 80 ? 'chime' : 'flap');
    } else if (assemblyMode === 'cloze') {
      const expectedMap: Record<number, string> = {};
      clozeWords.forEach((w) => {
        expectedMap[w.idx] = w.text;
      });
      const res = scoreClozeOrInitial(expectedMap, clozeAnswers);
      setAssemblyAccuracy(res.accuracy);
      setWrongWordIndices(res.wrongWordIndices);
      setAssemblyChecked(true);
      audioEngine.playSfx(res.accuracy >= 80 ? 'chime' : 'flap');
    } else {
      const expectedMap: Record<number, string> = {};
      clozeWords.forEach((w) => {
        expectedMap[w.idx] = w.text;
      });
      const res = scoreClozeOrInitial(expectedMap, initialAnswers);
      setAssemblyAccuracy(res.accuracy);
      setWrongWordIndices(res.wrongWordIndices);
      setAssemblyChecked(true);
      audioEngine.playSfx(res.accuracy >= 80 ? 'chime' : 'flap');
    }
  };

  const handleAssignTriage = (wordIdx: number, cause: TriageCause) => {
    audioEngine.playSfx('flap');
    setTriageMap((prev) => ({ ...prev, [wordIdx]: cause }));
  };

  const handleFinalizeStation = (overrideShadow?: ShadowingEvaluation | null) => {
    audioEngine.stop();
    setIsPlaying(false);
    audioEngine.playSfx('stamp');

    const activeShadow = overrideShadow ?? shadowEval;
    const gistOk = gistChoice === clip.gist.correctIndex;
    const gistPart = gistOk ? 100 : gistChoice !== null ? 55 : 65;
    const assemblyPart = assemblyChecked ? assemblyAccuracy : 75;
    const shadowPart = activeShadow ? activeShadow.overallScore : 78;

    const totalScore = Math.round(gistPart * 0.25 + assemblyPart * 0.45 + shadowPart * 0.3);
    const stars = totalScore >= 90 ? 3 : totalScore >= 75 ? 2 : 1;
    const speedMultiplier = speed >= 1.15 ? 1.35 : speed >= 1.0 ? 1.1 : 1.0;
    const mileageEarned = Math.round((12 + stars * 6) * speedMultiplier);

    const triageRecords: SessionCompletionPayload['triageRecords'] = [];
    const loggedIndices = new Set<number>();

    for (const [idxStr, cause] of Object.entries(triageMap)) {
      const idx = Number(idxStr);
      const token = clip.words.find((w) => w.idx === idx);
      if (!token) continue;
      loggedIndices.add(idx);
      const phen: SpeechPhenomenon = token.weakForm
        ? 'weak_form'
        : token.elisionChar
          ? 'elision'
          : token.linkToNext
            ? 'linking'
            : clip.primaryPhenomena[0] ?? 'linking';
      triageRecords.push({
        wordIdx: idx,
        wordText: token.text.replace(/[.,!?]+$/g, ''),
        cause,
        phenomenon: phen,
      });
    }

    for (const wIdx of wrongWordIndices) {
      if (loggedIndices.has(wIdx)) continue;
      const token = clip.words.find((w) => w.idx === wIdx);
      if (!token) continue;
      const phen: SpeechPhenomenon = token.weakForm
        ? 'weak_form'
        : token.elisionChar
          ? 'elision'
          : token.linkToNext
            ? 'linking'
            : clip.primaryPhenomena[0] ?? 'linking';
      triageRecords.push({
        wordIdx: wIdx,
        wordText: token.text.replace(/[.,!?]+$/g, ''),
        cause: 'connected_speech',
        phenomenon: phen,
      });
    }

    const payload: SessionCompletionPayload = {
      clip,
      totalScore,
      gistCorrect: gistOk,
      assemblyAccuracy: assemblyPart,
      shadowScore: shadowPart,
      triageRecords,
      mileageEarned,
      stars,
    };
    setCompletedPayload(payload);
    setStep(5);
    onCompleteSession(payload);
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  const handleNavigateAuthor = async () => {
    const res = await toyBridge.navigateToAuthorSpace();
    setNavHint(res.message);
  };

  const activeWordIdx = useMemo(() => {
    const found = clip.words.find((w) => currentTime >= w.start && currentTime <= w.end);
    return found?.idx ?? -1;
  }, [clip.words, currentTime]);

  const markdownNotes = useMemo(() => {
    const notes = clip.phraseNotes
      .map((n) => `- **${n.phrase}** (${n.ipa}): ${n.meaning} — ${n.tip}`)
      .join('\n');
    return `### 远路·声音列车 精听笔记\n- 站点：${clip.stationName} (${clip.stationCode} · ${clip.cefr} · ${clip.wpm} WPM)\n- 节目：${clip.channel} / ${clip.program} · ${clip.episodeTitle} (${clip.timestampRange})\n- 原文：${clip.fullText}\n- 译文：${clip.translationZh}\n\n#### 语流要点\n${notes}`;
  }, [clip]);

  return (
    <div className="space-y-5 pb-8">
      {/* Top Workbench Return & Station Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            audioEngine.stop();
            onExit();
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          返回发车大厅
        </button>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--yl-ink-muted)] font-tabular">
          <span className="font-semibold text-[var(--yl-brand-primary)]">{clip.stationCode}</span>
          <span aria-hidden="true">·</span>
          <span>{clip.stationName}</span>
          <span aria-hidden="true">·</span>
          <span>{clip.lineName}</span>
          <span aria-hidden="true">·</span>
          <span>{preset.name}</span>
        </div>
      </div>

      {/* 5-Step Progress Rail */}
      <nav
        aria-label="五步精听实训流程"
        className="grid grid-cols-5 gap-1.5 sm:gap-2 rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-2"
      >
        {STEP_META.map((item) => {
          const isCurrent = step === item.num;
          const isPassed = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => {
                if (item.num === 5 && !completedPayload) {
                  handleFinalizeStation();
                  return;
                }
                audioEngine.playSfx('flap');
                setStep(item.num);
              }}
              className={`rounded-xl px-2 py-2 sm:px-3 sm:py-2.5 text-left transition-all ${
                isCurrent
                  ? 'bg-[var(--yl-brand-primary)] text-white shadow-sm'
                  : isPassed
                    ? 'bg-[var(--yl-canvas)] text-[var(--yl-ink)] hover:bg-[var(--yl-canvas)]/80'
                    : 'text-[var(--yl-ink-muted)] hover:bg-[var(--yl-canvas)]/60'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className="font-tabular text-[11px] font-bold opacity-80">0{item.num}</span>
                <span className="text-xs sm:text-sm font-semibold truncate">{item.title}</span>
              </div>
              <p
                className={`hidden md:block text-[11px] mt-0.5 truncate ${
                  isCurrent ? 'text-white/80' : 'text-[var(--yl-ink-muted)]'
                }`}
              >
                {item.sub}
              </p>
            </button>
          );
        })}
      </nav>

      {/* Shared Audio Ticket Waveform & Transport Deck (Steps 1–3) */}
      {step <= 3 && (
        <div className="space-y-3">
          <TicketWaveform
            waveform={clip.waveform}
            durationSec={clip.durationSec}
            currentTime={currentTime}
            punchMarks={punchMarks}
            loopRange={activeLoopRange}
            stationCode={clip.stationCode}
            cefr={clip.cefr}
            accent={clip.accent}
            wpm={clip.wpm}
            onSeek={handleSeek}
            onAddPunch={handleAddPunch}
            onClearPunches={() => setPunchMarks([])}
          />

          <div className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--yl-brand-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)] transition-colors"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                {isPlaying ? '暂停播放' : '播放原声'}
              </button>

              <button
                type="button"
                onClick={() => handlePlayFrom(0, null)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)] px-3 py-2.5 text-xs font-medium text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重听本段
              </button>

              <button
                type="button"
                onClick={handleToggleLoop}
                aria-pressed={loopActive}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors ${
                  loopActive
                    ? 'border-[var(--yl-brand-accent)] bg-[var(--yl-brand-accent)]/15 text-[var(--yl-brand-accent)] font-semibold'
                    : 'border-[var(--yl-border)] bg-[var(--yl-canvas)] text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)]'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
                {loopActive ? 'A-B 精听循环中' : 'A-B 重点循环'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Speed Selector */}
              <div className="flex items-center gap-1 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)] p-1">
                {SPEED_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => handleChangeSpeed(rate)}
                    className={`rounded-lg px-2 py-1 text-xs font-tabular font-medium transition-colors ${
                      Math.abs(speed - rate) < 0.01
                        ? 'bg-[var(--yl-brand-primary)] text-white'
                        : 'text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)]'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>

              {/* Ambient Filter Selector */}
              <div className="flex items-center gap-1 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)] p-1">
                <Volume2 className="w-3.5 h-3.5 text-[var(--yl-ink-muted)] ml-1.5 mr-0.5" />
                {AMBIENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.desc}
                    onClick={() => handleChangeAmbient(opt.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      ambient === opt.id
                        ? 'bg-[var(--yl-brand-primary)] text-white'
                        : 'text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 1: Blind Ticket Check */}
      {step === 1 && (
        <section className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--yl-brand-primary)]">
                STEP 01 · 盲听检票
              </p>
              <h2 className="text-lg sm:text-xl font-semibold text-[var(--yl-ink)] mt-1">
                先盲听全段，用检票孔标出卡顿处，再完成主旨检票
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleAddPunch(currentTime > 0 ? currentTime : Number((clip.durationSec * 0.42).toFixed(1)))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--yl-brand-accent)] bg-[var(--yl-brand-accent)]/10 px-3.5 py-2 text-xs font-semibold text-[var(--yl-brand-accent)] hover:bg-[var(--yl-brand-accent)]/20 transition-colors"
            >
              在当前进度打一个卡顿孔
            </button>
          </div>

          <div className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/70 p-4 sm:p-5 space-y-3.5">
            <p className="text-sm sm:text-base font-medium text-[var(--yl-ink)]">{clip.gist.prompt}</p>
            <div className="grid grid-cols-1 gap-2.5">
              {clip.gist.options.map((option, idx) => {
                const isSelected = gistChoice === idx;
                const isCorrect = idx === clip.gist.correctIndex;
                let stateClass =
                  'border-[var(--yl-border)] bg-[var(--yl-brand-surface)] text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)]';
                if (gistChoice !== null) {
                  if (isCorrect) {
                    stateClass =
                      'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)]/10 text-[var(--yl-ink)] font-semibold';
                  } else if (isSelected) {
                    stateClass =
                      'border-[var(--yl-danger)] bg-[var(--yl-danger)]/10 text-[var(--yl-danger)]';
                  }
                }
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setGistChoice(idx);
                      audioEngine.playSfx(idx === clip.gist.correctIndex ? 'chime' : 'flap');
                    }}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-all ${stateClass}`}
                  >
                    <span>
                      <span className="font-tabular font-semibold mr-2.5 text-[var(--yl-ink-muted)]">
                        {String.fromCharCode(65 + idx)}.
                      </span>
                      {option}
                    </span>
                    {gistChoice !== null && isCorrect && (
                      <CheckCircle2 className="w-4 h-4 text-[var(--yl-brand-primary)] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {gistChoice !== null && (
              <div className="rounded-lg bg-[var(--yl-brand-surface)] border border-[var(--yl-border)] p-3 text-xs sm:text-sm text-[var(--yl-ink-muted)] leading-relaxed">
                <span className="font-semibold text-[var(--yl-ink)] mr-1.5">
                  {gistChoice === clip.gist.correctIndex ? '检票通过：' : '主旨提示：'}
                </span>
                {clip.gist.explanation}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-[var(--yl-ink-muted)]">
              已打卡顿孔：<span className="font-tabular font-semibold text-[var(--yl-ink)]">{punchMarks.length}</span> 处
              {punchMarks.length > 0 && ` (${punchMarks.map((p) => `${p.toFixed(1)}s`).join(' · ')})`}
            </p>
            <button
              type="button"
              onClick={() => {
                audioEngine.playSfx('flap');
                setStep(2);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--yl-brand-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)] transition-colors"
            >
              进入第二步 · 轨道接驳
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: Active Track Assembly (3 Zero-UGC Modes) */}
      {step === 2 && (
        <section className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--yl-brand-primary)]">
                STEP 02 · 轨道接驳（零 UGC 合规交互）
              </p>
              <h2 className="text-lg sm:text-xl font-semibold text-[var(--yl-ink)] mt-1">
                按语流还原关键听辨片段，可自由切换三种难度模式
              </h2>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)] p-1">
              {(
                [
                  { id: 'tiles', label: 'Lv.1 车票词块' },
                  { id: 'cloze', label: 'Lv.2 空缺补票' },
                  { id: 'initial', label: 'Lv.3 首字母校对' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setAssemblyMode(m.id);
                    setAssemblyChecked(false);
                    audioEngine.playSfx('flap');
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    assemblyMode === m.id
                      ? 'bg-[var(--yl-brand-primary)] text-white'
                      : 'text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mode A: Ticket Tiles */}
          {assemblyMode === 'tiles' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-dashed border-[var(--yl-border-strong)] bg-[var(--yl-canvas)]/70 p-4 min-h-[84px]">
                <div className="flex items-center justify-between text-xs text-[var(--yl-ink-muted)] mb-2.5">
                  <span>
                    目标轨段（共 {focusWords.length} 词，已拼 {chosenTiles.length} 词 · 含 2 个近音干扰词）
                  </span>
                  {chosenTiles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setChosenTiles([]);
                        setAssemblyChecked(false);
                      }}
                      className="text-[var(--yl-brand-accent)] hover:underline"
                    >
                      清空重排
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {chosenTiles.length === 0 ? (
                    <span className="text-sm text-[var(--yl-ink-muted)]">
                      点击下方车票词块，按听到的顺序接入轨道…
                    </span>
                  ) : (
                    chosenTiles.map((tile, idx) => {
                      const expectedWord = focusWords[idx]?.text.replace(/[.,!?]+$/g, '') ?? '';
                      const isWrong =
                        assemblyChecked &&
                        tile.text.toLowerCase() !== expectedWord.toLowerCase();
                      return (
                        <button
                          key={`${tile.id}-placed`}
                          type="button"
                          onClick={() => {
                            setChosenTiles((prev) => prev.filter((t) => t.id !== tile.id));
                            setAssemblyChecked(false);
                          }}
                          className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
                            isWrong
                              ? 'border-[var(--yl-danger)] bg-[var(--yl-danger)]/10 text-[var(--yl-danger)]'
                              : assemblyChecked
                                ? 'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)]/10 text-[var(--yl-brand-primary)]'
                                : 'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-surface)] text-[var(--yl-ink)]'
                          }`}
                        >
                          {tile.text}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {tileBank.map((tile) => {
                  const used = chosenTiles.some((t) => t.id === tile.id);
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      disabled={used}
                      onClick={() => {
                        if (chosenTiles.length >= focusWords.length) return;
                        audioEngine.playSfx('flap');
                        setChosenTiles((prev) => [...prev, tile]);
                        setAssemblyChecked(false);
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-all ${
                        used
                          ? 'border-[var(--yl-border)] bg-[var(--yl-canvas)] text-[var(--yl-ink-muted)] opacity-35 cursor-not-allowed'
                          : 'border-[var(--yl-border-strong)] bg-[var(--yl-brand-surface)] text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)] hover:-translate-y-0.5'
                      }`}
                    >
                      {tile.text}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mode B: Platform Cloze */}
          {assemblyMode === 'cloze' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/70 p-4 leading-8 text-base text-[var(--yl-ink)]">
                {clip.words.map((w) => {
                  if (!w.isClozeTarget) {
                    return (
                      <span key={w.idx} className="mr-1.5">
                        {w.text}
                      </span>
                    );
                  }
                  const slotIdx = clozeWords.findIndex((cw) => cw.idx === w.idx);
                  const chosen = clozeAnswers[w.idx];
                  const isWrong = assemblyChecked && wrongWordIndices.includes(w.idx);
                  return (
                    <span
                      key={w.idx}
                      className={`inline-flex items-center mx-1 px-2.5 py-0.5 rounded-md border font-medium text-sm ${
                        isWrong
                          ? 'border-[var(--yl-danger)] bg-[var(--yl-danger)]/10 text-[var(--yl-danger)]'
                          : assemblyChecked && chosen
                            ? 'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)]/12 text-[var(--yl-brand-primary)]'
                            : 'border-[var(--yl-brand-accent)] bg-[var(--yl-brand-surface)] text-[var(--yl-ink)]'
                      }`}
                    >
                      <span className="font-tabular text-[11px] text-[var(--yl-ink-muted)] mr-1.5">
                        0{slotIdx + 1}
                      </span>
                      {chosen || '______'}
                    </span>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {clozeWords.map((w, slotIdx) => {
                  const options = w.clozeOptions ?? [w.text];
                  const chosen = clozeAnswers[w.idx];
                  return (
                    <div
                      key={w.idx}
                      role="group"
                      aria-label={`空位 0${slotIdx + 1}`}
                      className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/60 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs text-[var(--yl-ink-muted)]">
                        <span className="font-tabular font-semibold text-[var(--yl-brand-primary)]">
                          空位 0{slotIdx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePlayFrom(Math.max(0, w.start - 0.5), [Math.max(0, w.start - 0.5), Math.min(clip.durationSec, w.end + 0.7)])}
                          className="text-[var(--yl-brand-accent)] hover:underline"
                        >
                          单听此处
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {options.map((opt) => {
                          const selected = chosen === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => {
                                audioEngine.playSfx('flap');
                                setClozeAnswers((prev) => ({ ...prev, [w.idx]: opt }));
                                setAssemblyChecked(false);
                              }}
                              className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
                                selected
                                  ? 'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)] text-white'
                                  : 'border-[var(--yl-border)] bg-[var(--yl-brand-surface)] text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)]'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mode C: Initial-Letter Local-Only Check */}
          {assemblyMode === 'initial' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-[var(--yl-ink-muted)] rounded-xl bg-[var(--yl-canvas)]/70 border border-[var(--yl-border)] px-3.5 py-2.5">
                <span>
                  根据首字母提示拼出关键连读/弱读词 · 仅本地瞬时校对，不保存或上传任何自由输入文本
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {clozeWords.map((w, slotIdx) => {
                  const clean = w.text.replace(/[.,!?]+$/g, '');
                  const firstLetter = clean.slice(0, 1);
                  const val = initialAnswers[w.idx] ?? '';
                  const isWrong = assemblyChecked && wrongWordIndices.includes(w.idx);
                  return (
                    <div
                      key={w.idx}
                      className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/60 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs text-[var(--yl-ink-muted)]">
                        <span className="font-tabular font-semibold text-[var(--yl-brand-primary)]">
                          空位 0{slotIdx + 1} · 首字母 {firstLetter.toUpperCase()} ({clean.length} 字母)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setInitialAnswers((prev) => ({ ...prev, [w.idx]: clean }))
                          }
                          className="text-[var(--yl-brand-accent)] hover:underline"
                        >
                          看提示
                        </button>
                      </div>
                      <input
                        type="text"
                        aria-label={`空位 0${slotIdx + 1} 拼写`}
                        value={val}
                        onChange={(e) => {
                          setInitialAnswers((prev) => ({ ...prev, [w.idx]: e.target.value }));
                          setAssemblyChecked(false);
                        }}
                        placeholder={`${firstLetter}${'_'.repeat(Math.max(1, clean.length - 1))}`}
                        className={`w-full rounded-lg border bg-[var(--yl-brand-surface)] px-3 py-2 text-sm text-[var(--yl-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--yl-brand-primary)] ${
                          isWrong ? 'border-[var(--yl-danger)]' : 'border-[var(--yl-border)]'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Check Action & Feedback */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--yl-border)]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleCheckAssembly}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--yl-brand-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 transition-opacity"
              >
                <CheckCircle2 className="w-4 h-4" />
                校对轨道拼接
              </button>

              {assemblyChecked && (
                <span className="text-sm font-tabular font-semibold text-[var(--yl-ink)]">
                  接驳准确率 {assemblyAccuracy}%
                  {wrongWordIndices.length > 0 && (
                    <span className="text-xs font-normal text-[var(--yl-ink-muted)] ml-2">
                      （已自动标记 {wrongWordIndices.length} 处听辨偏差，可在下一步透视）
                    </span>
                  )}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (!assemblyChecked) handleCheckAssembly();
                setStep(3);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--yl-brand-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)] transition-colors"
            >
              进入第三步 · 连轨透视
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: Speech Coupling X-Ray & 3-Cause Triage */}
      {step === 3 && (
        <section className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-5 sm:p-7 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--yl-brand-primary)]">
                STEP 03 · 连轨透视与错因归因
              </p>
              <h2 className="text-lg sm:text-xl font-semibold text-[var(--yl-ink)] mt-1">
                点击任意单词点读并拆解连读 / 弱读 / 吞音，标注你的卡顿原因
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setShowLinking((v) => !v)}
                className={`rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
                  showLinking
                    ? 'border-[var(--yl-brand-accent)] bg-[var(--yl-brand-accent)]/12 text-[var(--yl-brand-accent)]'
                    : 'border-[var(--yl-border)] text-[var(--yl-ink-muted)]'
                }`}
              >
                连读弧 ‿
              </button>
              <button
                type="button"
                onClick={() => setShowWeakForms((v) => !v)}
                className={`rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
                  showWeakForms
                    ? 'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)]/12 text-[var(--yl-brand-primary)]'
                    : 'border-[var(--yl-border)] text-[var(--yl-ink-muted)]'
                }`}
              >
                弱读音标 /ə/
              </button>
              <button
                type="button"
                onClick={() => setShowElision((v) => !v)}
                className={`rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
                  showElision
                    ? 'border-[var(--yl-danger)] bg-[var(--yl-danger)]/10 text-[var(--yl-danger)]'
                    : 'border-[var(--yl-border)] text-[var(--yl-ink-muted)]'
                }`}
              >
                吞音 (t)
              </button>
              <button
                type="button"
                onClick={() => setShowTranslation((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--yl-border)] px-2.5 py-1.5 font-medium text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)]"
              >
                {showTranslation ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                译文
              </button>
            </div>
          </div>

          {/* Interactive Word-Level Connected-Speech X-Ray */}
          <div className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/75 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-end gap-y-4 gap-x-1 leading-none">
              {clip.words.map((w) => {
                const isActive = activeWordIdx === w.idx;
                const isSelected = selectedTriageWordIdx === w.idx;
                const isMissed = wrongWordIndices.includes(w.idx);
                const taggedCause = triageMap[w.idx];
                const hasElision = showElision && Boolean(w.elisionChar);
                const displayWord =
                  hasElision && w.elisionChar
                    ? w.text.replace(
                        new RegExp(`${w.elisionChar}(?=[.,!?]*$)`, 'i'),
                        `(${w.elisionChar})`
                      )
                    : w.text;

                return (
                  <React.Fragment key={w.idx}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTriageWordIdx(w.idx);
                        handlePlayFrom(w.start, [w.start, Math.min(clip.durationSec, w.end + 1.1)]);
                      }}
                      className={`group inline-flex flex-col items-center rounded-lg px-1.5 py-1 transition-all ${
                        isActive
                          ? 'bg-[var(--yl-brand-primary)] text-white shadow-sm'
                          : isSelected
                            ? 'bg-[var(--yl-brand-accent)]/20 text-[var(--yl-ink)] ring-1 ring-[var(--yl-brand-accent)]'
                            : isMissed || taggedCause
                              ? 'bg-[var(--yl-danger)]/10 text-[var(--yl-ink)]'
                              : 'hover:bg-[var(--yl-brand-surface)] text-[var(--yl-ink)]'
                      }`}
                    >
                      <span className="text-base sm:text-lg font-medium">{displayWord}</span>
                      {showWeakForms && (w.weakForm || w.ipa) && (
                        <span
                          className={`font-tabular text-[11px] mt-1 ${
                            isActive
                              ? 'text-white/85'
                              : w.weakForm
                                ? 'text-[var(--yl-brand-primary)] font-semibold'
                                : 'text-[var(--yl-ink-muted)]'
                          }`}
                        >
                          {w.weakForm ?? w.ipa}
                        </span>
                      )}
                    </button>
                    {showLinking && w.linkToNext && (
                      <span
                        aria-label="连读标记"
                        className="text-[var(--yl-brand-accent)] font-bold text-lg self-center pb-3 -mx-0.5 select-none"
                      >
                        ‿
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {showTranslation && (
              <p className="pt-3 border-t border-dashed border-[var(--yl-border)] text-sm text-[var(--yl-ink-muted)] leading-relaxed">
                {clip.translationZh}
              </p>
            )}
          </div>

          {/* 3-Cause Triage Bar */}
          <div className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/55 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[var(--yl-brand-accent)]" />
                <h3 className="text-sm font-semibold text-[var(--yl-ink)]">
                  三类卡顿错因归因（驱动 FSRS 复习与异站防背诵迁移）
                </h3>
              </div>
              <span className="text-xs text-[var(--yl-ink-muted)]">
                当前选中：
                <strong className="text-[var(--yl-ink)] ml-1">
                  {selectedTriageWordIdx !== null
                    ? clip.words[selectedTriageWordIdx]?.text
                    : clozeWords[0]?.text ?? clip.words[0]?.text}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {CAUSE_OPTIONS.map((cause) => {
                const targetIdx = selectedTriageWordIdx ?? clozeWords[0]?.idx ?? 0;
                const active = triageMap[targetIdx] === cause.id;
                return (
                  <button
                    key={cause.id}
                    type="button"
                    onClick={() => handleAssignTriage(targetIdx, cause.id)}
                    className={`rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                      active
                        ? 'border-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)] text-white'
                        : 'border-[var(--yl-border)] bg-[var(--yl-brand-surface)] text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)]'
                    }`}
                  >
                    <div className="text-sm font-semibold">{cause.label}</div>
                    <div
                      className={`text-xs mt-0.5 ${
                        active ? 'text-white/80' : 'text-[var(--yl-ink-muted)]'
                      }`}
                    >
                      {cause.hint}
                    </div>
                  </button>
                );
              })}
            </div>

            {Object.keys(triageMap).length > 0 && (
              <p className="text-xs text-[var(--yl-ink-muted)]">
                已归因 {Object.keys(triageMap).length} 处卡顿词，将自动写入云端错因档案与 FSRS 复测队列。
              </p>
            )}
          </div>

          {/* Phrase Notes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {clip.phraseNotes.map((note) => (
              <div
                key={note.phrase}
                className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/50 p-4 space-y-1.5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold text-sm text-[var(--yl-ink)]">{note.phrase}</span>
                  <span className="font-tabular text-xs text-[var(--yl-brand-primary)]">{note.ipa}</span>
                </div>
                <p className="text-xs font-medium text-[var(--yl-ink)]">{note.meaning}</p>
                <p className="text-xs text-[var(--yl-ink-muted)] leading-relaxed">{note.tip}</p>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => {
                audioEngine.stop();
                setIsPlaying(false);
                audioEngine.playSfx('flap');
                setStep(4);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--yl-brand-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)] transition-colors"
            >
              进入第四步 · 双轨音高跟读
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 4: Local Dual-Track Pitch Shadowing */}
      {step === 4 && (
        <section className="space-y-4">
          <PitchShadowCanvas
            clip={clip}
            onShadowComplete={(res) => {
              setShadowEval(res);
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-4">
            <p className="text-xs sm:text-sm text-[var(--yl-ink-muted)]">
              {shadowEval
                ? `已完成双轨跟读（综合贴合 ${shadowEval.overallScore}%），可立即到站盖章入库。`
                : '可先录音或使用通勤静音示范轨完成评分，也可直接到站盖章结算。'}
            </p>
            <button
              type="button"
              onClick={() => handleFinalizeStation(shadowEval)}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--yl-brand-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)] transition-colors"
            >
              <Award className="w-4 h-4" />
              到站盖章并生成档案
            </button>
          </div>
        </section>
      )}

      {/* STEP 5: Arrival Stamp, Cross-Station Transfer & Episode Ticket Archive */}
      {step === 5 && completedPayload && (
        <section className="space-y-5">
          <div className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--yl-brand-primary)]">
                  STATION CLEARED · 本站已盖章入库
                </p>
                <h2 className="text-2xl sm:text-3xl font-semibold text-[var(--yl-ink)]">
                  {clip.stationName}
                </h2>
                <p className="text-sm text-[var(--yl-ink-muted)]">
                  {clip.lineName} · {clip.cefr} · {clip.accent} · {clip.wpm} WPM
                </p>
              </div>

              <div className="rounded-2xl border-2 border-dashed border-[var(--yl-brand-accent)] bg-[var(--yl-canvas)] px-5 py-3 text-center">
                <div className="text-[11px] font-tabular tracking-widest text-[var(--yl-ink-muted)]">
                  STAMP SCORE
                </div>
                <div className="font-tabular text-3xl font-bold text-[var(--yl-brand-primary)]">
                  {completedPayload.totalScore}
                </div>
                <div className="text-xs font-semibold text-[var(--yl-brand-accent)]">
                  {'★'.repeat(completedPayload.stars)}
                  {'☆'.repeat(3 - completedPayload.stars)} · +{completedPayload.mileageEarned} km
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/70 p-4">
                <div className="text-xs text-[var(--yl-ink-muted)]">盲听主旨检票</div>
                <div className="mt-1 text-lg font-semibold text-[var(--yl-ink)]">
                  {completedPayload.gistCorrect ? '一次命中' : '已完成校准'}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/70 p-4">
                <div className="text-xs text-[var(--yl-ink-muted)]">轨道接驳准确度</div>
                <div className="mt-1 font-tabular text-lg font-semibold text-[var(--yl-ink)]">
                  {completedPayload.assemblyAccuracy}%
                </div>
              </div>
              <div className="rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)]/70 p-4">
                <div className="text-xs text-[var(--yl-ink-muted)]">双轨韵律跟读</div>
                <div className="mt-1 font-tabular text-lg font-semibold text-[var(--yl-ink)]">
                  {completedPayload.shadowScore}%
                </div>
              </div>
            </div>

            {/* Cross-Station Anti-Memorization Transfer Banner */}
            {transferMatch && (
              <div className="rounded-xl border border-[var(--yl-brand-accent)] bg-[var(--yl-brand-accent)]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--yl-brand-accent)]">
                    <Sparkles className="w-4 h-4" />
                    触发「异站迁移验证」防背诵机制
                  </div>
                  <p className="text-sm text-[var(--yl-ink)]">
                    你在「{PHENOMENON_LABELS[transferMatch.phenomenon]}」连续出现 {transferMatch.streakCount} 次错因，系统已为你抽取未做过的新站点{' '}
                    <strong>{transferMatch.recommendedClip.stationName}</strong> 验证真实听觉迁移。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectClip(transferMatch.recommendedClip)}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[var(--yl-brand-accent)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Compass className="w-3.5 h-3.5" />
                  立即异站验证
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenPoster(completedPayload)}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--yl-brand-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--yl-brand-primary-hover)] transition-colors"
              >
                <Share2 className="w-4 h-4" />
                生成《声途漫游战绩卡》
              </button>

              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)] px-4 py-2.5 text-sm font-medium text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)] transition-colors"
              >
                返回发车大厅
              </button>
            </div>
          </div>

          {/* Collapsible Episode Ticket Archive Card (Zero External Links) */}
          <div className="rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => setArchiveOpen((v) => !v)}
              aria-expanded={archiveOpen}
              className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[var(--yl-canvas)]/50 transition-colors"
            >
              <div>
                <div className="text-xs font-semibold text-[var(--yl-brand-primary)]">
                  EPISODE TICKET ARCHIVE · 原声节目票根档案
                </div>
                <div className="text-sm sm:text-base font-semibold text-[var(--yl-ink)] mt-0.5">
                  {clip.channel} · {clip.program} — {clip.episodeTitle}
                </div>
              </div>
              {archiveOpen ? (
                <ChevronUp className="w-5 h-5 text-[var(--yl-ink-muted)] shrink-0" />
              ) : (
                <ChevronDown className="w-5 h-5 text-[var(--yl-ink-muted)] shrink-0" />
              )}
            </button>

            {archiveOpen && (
              <div className="px-5 pb-5 pt-2 border-t border-dashed border-[var(--yl-border)] space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl bg-[var(--yl-canvas)]/70 p-3">
                    <div className="text-[var(--yl-ink-muted)]">所属频道与栏目</div>
                    <div className="font-semibold text-[var(--yl-ink)] mt-0.5">
                      {clip.channel} · {clip.program}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[var(--yl-canvas)]/70 p-3">
                    <div className="text-[var(--yl-ink-muted)]">单集标题与片段时间轴</div>
                    <div className="font-semibold text-[var(--yl-ink)] mt-0.5 font-tabular">
                      {clip.episodeTitle} ({clip.timestampRange})
                    </div>
                  </div>
                  <div className="rounded-xl bg-[var(--yl-canvas)]/70 p-3">
                    <div className="text-[var(--yl-ink-muted)]">授权分级</div>
                    <div className="font-semibold text-[var(--yl-ink)] mt-0.5">
                      {clip.licenseTier === 'public_open' ? '开放许可 / 公版原声' : '精听教学短句片段'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleCopyText('title', `${clip.channel} ${clip.program} - ${clip.episodeTitle}`)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)] px-3.5 py-2 text-xs font-medium text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)]"
                  >
                    {copiedKey === 'title' ? <Check className="w-3.5 h-3.5 text-[var(--yl-brand-primary)]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'title' ? '已复制节目名' : '复制节目名'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyText('md', markdownNotes)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--yl-border)] bg-[var(--yl-canvas)] px-3.5 py-2 text-xs font-medium text-[var(--yl-ink)] hover:border-[var(--yl-brand-primary)]"
                  >
                    {copiedKey === 'md' ? <Check className="w-3.5 h-3.5 text-[var(--yl-brand-primary)]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'md' ? '已复制 Markdown 笔记' : '复制 Markdown 精听笔记'}
                  </button>

                  <button
                    type="button"
                    onClick={handleNavigateAuthor}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--yl-brand-primary)]/40 bg-[var(--yl-brand-primary)]/10 px-3.5 py-2 text-xs font-semibold text-[var(--yl-brand-primary)] hover:bg-[var(--yl-brand-primary)]/20"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    前往 B站「远路漫漫」空间 (UID {UP_UID})
                  </button>
                </div>

                {navHint && (
                  <p className="text-xs text-[var(--yl-brand-primary)] bg-[var(--yl-brand-primary)]/8 rounded-lg px-3 py-2">
                    {navHint}
                  </p>
                )}

                <p className="text-[11px] text-[var(--yl-ink-muted)] leading-relaxed">
                  版权声明：本工具为个人制作的英语精听教学辅助工具，非相关媒体官方产品，音频版权归原权利方所有。
                </p>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
