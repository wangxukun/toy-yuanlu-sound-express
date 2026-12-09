import type {
  CefrLevel,
  EarCheckupResult,
  PodcastClip,
} from './types';

/**
 * Deterministic YYYY-MM-DD date key anchored to UTC+8 (Beijing Time) so SSR (UTC)
 * and browsers in any timezone produce the exact same Daily Express date with zero hydration mismatch.
 */
export function formatDateKey(date: Date = new Date()): string {
  const beijingMs = date.getTime() + 8 * 3_600_000;
  const bj = new Date(beijingMs);
  const y = bj.getUTCFullYear();
  const m = String(bj.getUTCMonth() + 1).padStart(2, '0');
  const d = String(bj.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dateKeyToDayOffset(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return 0;
  const epochMs = Date.UTC(2026, 0, 1);
  const targetMs = Date.UTC(y, m - 1, d);
  return Math.max(0, Math.floor((targetMs - epochMs) / 86_400_000));
}

export function selectDailyExpressClip(clips: PodcastClip[], dateKey: string): PodcastClip {
  const pool = clips.filter((c) => !c.isBonus);
  if (pool.length === 0) return clips[0];
  let hash = 2166136261;
  const seed = `yuanlu-sound-express-${dateKey}`;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = Math.abs(hash) % pool.length;
  return pool[idx];
}

export function normalizeWordForCompare(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '')
    .trim();
}

export function scoreTileAssembly(expectedWords: string[], chosenWords: string[]): {
  correctCount: number;
  totalCount: number;
  accuracy: number;
  mismatchedIndices: number[];
} {
  const totalCount = expectedWords.length;
  if (totalCount === 0) {
    return { correctCount: 0, totalCount: 0, accuracy: 100, mismatchedIndices: [] };
  }
  let correctCount = 0;
  const mismatchedIndices: number[] = [];
  for (let i = 0; i < totalCount; i++) {
    const exp = normalizeWordForCompare(expectedWords[i]);
    const got = normalizeWordForCompare(chosenWords[i] ?? '');
    if (exp === got) {
      correctCount++;
    } else {
      mismatchedIndices.push(i);
    }
  }
  return {
    correctCount,
    totalCount,
    accuracy: Math.round((correctCount / totalCount) * 100),
    mismatchedIndices,
  };
}

export function scoreClozeOrInitial(
  expectedMap: Record<number, string>,
  answerMap: Record<number, string>
): {
  correctCount: number;
  totalCount: number;
  accuracy: number;
  wrongWordIndices: number[];
} {
  const keys = Object.keys(expectedMap).map(Number);
  const totalCount = keys.length;
  if (totalCount === 0) {
    return { correctCount: 0, totalCount: 0, accuracy: 100, wrongWordIndices: [] };
  }
  let correctCount = 0;
  const wrongWordIndices: number[] = [];
  for (const idx of keys) {
    const exp = normalizeWordForCompare(expectedMap[idx]);
    const got = normalizeWordForCompare(answerMap[idx] ?? '');
    if (exp === got) {
      correctCount++;
    } else {
      wrongWordIndices.push(idx);
    }
  }
  return {
    correctCount,
    totalCount,
    accuracy: Math.round((correctCount / totalCount) * 100),
    wrongWordIndices,
  };
}

export interface EarCheckupStepAnswer {
  wpm: number;
  cefr: CefrLevel;
  correct: boolean;
}

export function buildEarCheckupResult(
  answers: EarCheckupStepAnswer[],
  dateKey: string
): EarCheckupResult {
  const total = Math.max(1, answers.length);
  const correctAnswers = answers.filter((a) => a.correct);
  const score = Math.round((correctAnswers.length / total) * 100);
  const maxComfortableWpm =
    correctAnswers.length > 0
      ? Math.max(...correctAnswers.map((a) => a.wpm))
      : 112;

  if (score >= 90 && maxComfortableWpm >= 180) {
    return {
      date: dateKey,
      recommendedLine: 'L5',
      recommendedLevel: 'C1',
      maxComfortableWpm,
      personaTitle: '疾风特快 · 跨洲车长',
      diagnosisSummary:
        '你的双耳已能稳接 185+ WPM 高密度新闻语流与连续失爆，建议直上 L5 国际新闻特快并叠加「复古站台广播滤波」挑战极限。',
      score,
    };
  }
  if (score >= 70 && maxComfortableWpm >= 155) {
    return {
      date: dateKey,
      recommendedLine: 'L3',
      recommendedLevel: 'B2',
      maxComfortableWpm,
      personaTitle: '北美跨洲 · 语流捕手',
      diagnosisSummary:
        '你能流畅跟上中高速播客主线，但在美音连续弱读与快节奏辅元连读处偶有掉帧。推荐主刷 L3 北美跨洲线与 L1 伦敦职场车次。',
      score,
    };
  }
  if (score >= 45) {
    return {
      date: dateKey,
      recommendedLine: 'L1',
      recommendedLevel: 'B1',
      maxComfortableWpm,
      personaTitle: '伦敦通勤 · 进阶常客',
      diagnosisSummary:
        '可轻松听懂慢速原声与日常实词，但遇到 of / can / to 功能词被吞掉时容易脱轨。推荐从 L1 伦敦通勤线 6 Minute English 切入。',
      score,
    };
  }
  return {
    date: dateKey,
    recommendedLine: 'L2',
    recommendedLevel: 'A2',
    maxComfortableWpm,
    personaTitle: '经典慢车 · 启程旅人',
    diagnosisSummary:
      '你正处于建立「听觉切分感」的黄金起步期！建议从 L2 经典文学慢车与 L4 环球换乘枢纽开启 0.85x 不变调精听之旅。',
    score,
  };
}
