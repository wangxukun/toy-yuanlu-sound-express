import type {
  ClipProgressRecord,
  PodcastClip,
  SpeechPhenomenon,
  TriageCause,
  UserProfileData,
} from './types';

const EPOCH_MS = Date.UTC(2026, 0, 1);

export function getDayOffset(date: Date = new Date()): number {
  const beijingMs = date.getTime() + 8 * 3_600_000;
  const bj = new Date(beijingMs);
  const utcDay = Date.UTC(bj.getUTCFullYear(), bj.getUTCMonth(), bj.getUTCDate());
  return Math.max(0, Math.floor((utcDay - EPOCH_MS) / 86_400_000));
}

export type FsrsRating = 1 | 2 | 3 | 4;

export interface FsrsUpdateInput {
  stability: number;
  difficulty: number;
  elapsedDays: number;
  rating: FsrsRating;
}

export interface FsrsUpdateResult {
  stability: number;
  difficulty: number;
  retrievability: number;
  intervalDays: number;
}

const W = {
  initS: [0.6, 1.4, 3.2, 7.5],
  initD: 5.0,
  meanReversionWeight: 0.14,
  dDelta: [1.45, 0.55, -0.35, -0.95],
  decayFactor: -0.5,
  factor: 19 / 81,
};

export function computeRetrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  if (elapsedDays <= 0) return 1;
  return Math.pow(1 + (W.factor * elapsedDays) / stability, W.decayFactor);
}

export function scheduleFsrs(input: FsrsUpdateInput): FsrsUpdateResult {
  const { rating } = input;
  const elapsed = Math.max(0, input.elapsedDays);
  const isNew = input.stability <= 0;

  if (isNew) {
    const initStability = W.initS[rating - 1];
    const initDifficulty = clamp(W.initD + W.dDelta[rating - 1], 1, 10);
    const intervalDays = Math.max(1, Math.round(initStability));
    return {
      stability: round1(initStability),
      difficulty: round1(initDifficulty),
      retrievability: 1,
      intervalDays,
    };
  }

  const r = computeRetrievability(elapsed, input.stability);
  const rawD = input.difficulty + W.dDelta[rating - 1];
  const revertedD = W.meanReversionWeight * W.initD + (1 - W.meanReversionWeight) * rawD;
  const nextD = clamp(revertedD, 1, 10);

  let nextS: number;
  if (rating === 1) {
    nextS = Math.max(0.5, 0.35 * Math.pow(input.stability, 0.55) * Math.pow(11 - nextD, 0.25));
  } else {
    const ratingMultiplier = rating === 2 ? 0.85 : rating === 3 ? 1.0 : 1.32;
    const gain =
      1 +
      Math.exp(0.75) *
        (11 - nextD) *
        Math.pow(input.stability, -0.22) *
        (Math.exp(0.95 * (1 - r)) - 1) *
        ratingMultiplier;
    nextS = Math.min(365, input.stability * Math.max(1.08, gain));
  }

  const intervalDays = rating === 1 ? 1 : Math.max(1, Math.round(nextS));
  return {
    stability: round1(nextS),
    difficulty: round1(nextD),
    retrievability: round2(r),
    intervalDays,
  };
}

export function scoreToFsrsRating(score: number): FsrsRating {
  if (score < 55) return 1;
  if (score < 75) return 2;
  if (score < 92) return 3;
  return 4;
}

export function causeToBitmask(cause: TriageCause): number {
  if (cause === 'vocab') return 1;
  if (cause === 'connected_speech') return 2;
  return 4;
}

export function updateClipProgressRecord(
  existing: ClipProgressRecord | undefined,
  clipIndex: number,
  score: number,
  causes: TriageCause[],
  todayOffset: number
): ClipProgressRecord {
  const rating = scoreToFsrsRating(score);
  const elapsedDays = existing ? Math.max(0, todayOffset - existing.lastPlayedDayOffset) : 0;
  const fsrs = scheduleFsrs({
    stability: existing ? existing.stability : 0,
    difficulty: existing ? existing.difficulty : 5.0,
    elapsedDays,
    rating,
  });

  const stars = score >= 90 ? 3 : score >= 75 ? 2 : score >= 55 ? 1 : 0;
  const causeMask = causes.reduce((acc, c) => acc | causeToBitmask(c), existing?.failFlagsBitmask ?? 0);

  return {
    clipIndex,
    bestScore: Math.max(existing?.bestScore ?? 0, Math.round(score)),
    stars: Math.max(existing?.stars ?? 0, stars),
    stability: fsrs.stability,
    difficulty: fsrs.difficulty,
    nextDueDayOffset: todayOffset + fsrs.intervalDays,
    failFlagsBitmask: causeMask,
    lastPlayedDayOffset: todayOffset,
  };
}

export interface TransferChallengeMatch {
  phenomenon: SpeechPhenomenon;
  streakCount: number;
  recommendedClip: PodcastClip;
}

export function detectCrossStationTransfer(
  profile: UserProfileData,
  progressMap: Record<number, ClipProgressRecord>,
  allClips: PodcastClip[],
  excludeClipIndex?: number
): TransferChallengeMatch | null {
  const phenomena: SpeechPhenomenon[] = ['weak_form', 'linking', 'elision'];
  let topPhenomenon: SpeechPhenomenon | null = null;
  let maxStreak = 2;

  for (const p of phenomena) {
    const count = profile.phenomenonFailStreaks[p] ?? 0;
    if (count > maxStreak) {
      maxStreak = count;
      topPhenomenon = p;
    }
  }

  if (!topPhenomenon) return null;

  const candidates = allClips.filter(
    (c) =>
      !c.isBonus &&
      c.clipIndex !== excludeClipIndex &&
      c.primaryPhenomena.includes(topPhenomenon!)
  );
  if (candidates.length === 0) return null;

  const unseen = candidates.find((c) => !progressMap[c.clipIndex]);
  const fallback = candidates.sort(
    (a, b) => (progressMap[a.clipIndex]?.bestScore ?? 0) - (progressMap[b.clipIndex]?.bestScore ?? 0)
  )[0];

  return {
    phenomenon: topPhenomenon,
    streakCount: maxStreak,
    recommendedClip: unseen ?? fallback,
  };
}

export function getDueClipsSorted(
  progressMap: Record<number, ClipProgressRecord>,
  allClips: PodcastClip[],
  todayOffset: number
): Array<{ clip: PodcastClip; progress: ClipProgressRecord; retrievability: number; isDue: boolean }> {
  const items: Array<{ clip: PodcastClip; progress: ClipProgressRecord; retrievability: number; isDue: boolean }> = [];

  for (const clip of allClips) {
    const progress = progressMap[clip.clipIndex];
    if (!progress) continue;
    const elapsed = Math.max(0, todayOffset - progress.lastPlayedDayOffset);
    const retrievability = computeRetrievability(elapsed, progress.stability);
    const isDue = progress.nextDueDayOffset <= todayOffset || progress.bestScore < 75;
    items.push({ clip, progress, retrievability, isDue });
  }

  return items.sort((a, b) => {
    if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
    return a.progress.nextDueDayOffset - b.progress.nextDueDayOffset;
  });
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
