export interface YinResult {
  frequencyHz: number | null;
  confidence: number;
  rms: number;
}

export function detectPitchYin(
  buffer: Float32Array,
  sampleRate: number,
  options?: { minFreq?: number; maxFreq?: number; threshold?: number; silenceRms?: number }
): YinResult {
  const minFreq = options?.minFreq ?? 60;
  const maxFreq = options?.maxFreq ?? 520;
  const threshold = options?.threshold ?? 0.16;
  const silenceRms = options?.silenceRms ?? 0.012;

  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / buffer.length);
  if (rms < silenceRms) {
    return { frequencyHz: null, confidence: 0, rms };
  }

  const halfLen = Math.floor(buffer.length / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(halfLen - 1, Math.ceil(sampleRate / minFreq));

  if (minTau >= maxTau) {
    return { frequencyHz: null, confidence: 0, rms };
  }

  const diff = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < halfLen; i++) {
      const delta = buffer[i] - buffer[i + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  const cmndf = new Float32Array(maxTau + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  let bestTau = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  if (bestTau === -1) {
    let minVal = 1;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmndf[tau] < minVal) {
        minVal = cmndf[tau];
        bestTau = tau;
      }
    }
    if (minVal > 0.38 || bestTau === -1) {
      return { frequencyHz: null, confidence: 0, rms };
    }
  }

  let refinedTau = bestTau;
  if (bestTau > minTau && bestTau < maxTau) {
    const s0 = cmndf[bestTau - 1];
    const s1 = cmndf[bestTau];
    const s2 = cmndf[bestTau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-6) {
      refinedTau = bestTau + (s2 - s0) / denom;
    }
  }

  const frequencyHz = sampleRate / refinedTau;
  if (frequencyHz < minFreq || frequencyHz > maxFreq || !Number.isFinite(frequencyHz)) {
    return { frequencyHz: null, confidence: 0, rms };
  }

  const confidence = Math.max(0, Math.min(1, 1 - cmndf[bestTau]));
  return { frequencyHz, confidence, rms };
}

export function normalizePitchContour(hzSeries: Array<number | null>, targetLen = 64): number[] {
  const voiced = hzSeries.filter((v): v is number => v !== null && v > 0);
  if (voiced.length === 0) {
    return new Array(targetLen).fill(0);
  }

  const logValues = voiced.map((f) => Math.log2(f));
  const minLog = Math.min(...logValues);
  const maxLog = Math.max(...logValues);
  const span = Math.max(0.35, maxLog - minLog);

  const out: number[] = [];
  for (let i = 0; i < targetLen; i++) {
    const srcIdx = Math.min(hzSeries.length - 1, Math.floor((i / targetLen) * hzSeries.length));
    const val = hzSeries[srcIdx];
    if (val === null || val <= 0) {
      out.push(0);
    } else {
      const norm = (Math.log2(val) - minLog) / span;
      out.push(Number((0.15 + Math.max(0, Math.min(1, norm)) * 0.8).toFixed(3)));
    }
  }
  return out;
}

export interface ShadowingEvaluation {
  overallScore: number;
  stars: 1 | 2 | 3;
  rhythmSync: number;
  pitchMatch: number;
  stressAlignment: number;
  isSilentWarning: boolean;
  feedbackText: string;
}

export function evaluateDualTrackShadowing(
  referenceContour: number[],
  userContour: number[]
): ShadowingEvaluation {
  const len = Math.min(referenceContour.length, userContour.length);
  if (len === 0) {
    return {
      overallScore: 0,
      stars: 1,
      rhythmSync: 0,
      pitchMatch: 0,
      stressAlignment: 0,
      isSilentWarning: true,
      feedbackText: '未检测到有效人声，请检查设备静音拨片或麦克风权限。',
    };
  }

  const userVoicedCount = userContour.filter((v) => v > 0.05).length;
  if (userVoicedCount < Math.max(3, Math.floor(len * 0.08))) {
    return {
      overallScore: 0,
      stars: 1,
      rhythmSync: 0,
      pitchMatch: 0,
      stressAlignment: 0,
      isSilentWarning: true,
      feedbackText: '录音波形近乎平坦：请检查手机侧边静音开关、蓝牙耳机路由或浏览器麦克风授权。',
    };
  }

  let overlapMatches = 0;
  for (let i = 0; i < len; i++) {
    const refActive = referenceContour[i] > 0.05;
    const usrActive = userContour[i] > 0.05;
    if (refActive === usrActive) overlapMatches++;
  }
  const rhythmSync = Math.round((overlapMatches / len) * 100);

  const refPairs: number[] = [];
  const usrPairs: number[] = [];
  for (let i = 0; i < len; i++) {
    if (referenceContour[i] > 0.05 && userContour[i] > 0.05) {
      refPairs.push(referenceContour[i]);
      usrPairs.push(userContour[i]);
    }
  }

  let pitchMatch = 62;
  if (refPairs.length >= 4) {
    const meanR = refPairs.reduce((a, b) => a + b, 0) / refPairs.length;
    const meanU = usrPairs.reduce((a, b) => a + b, 0) / usrPairs.length;
    let num = 0;
    let denR = 0;
    let denU = 0;
    for (let i = 0; i < refPairs.length; i++) {
      const dr = refPairs[i] - meanR;
      const du = usrPairs[i] - meanU;
      num += dr * du;
      denR += dr * dr;
      denU += du * du;
    }
    const corr = denR > 0 && denU > 0 ? num / Math.sqrt(denR * denU) : 0;
    pitchMatch = Math.round(Math.max(45, Math.min(98, 65 + corr * 33)));
  }

  const refPeakIdx = referenceContour.indexOf(Math.max(...referenceContour));
  const usrPeakIdx = userContour.indexOf(Math.max(...userContour));
  const peakDist = Math.abs(refPeakIdx - usrPeakIdx) / len;
  const stressAlignment = Math.round(Math.max(50, Math.min(98, (1 - peakDist * 1.4) * 100)));

  const overallScore = Math.round(rhythmSync * 0.35 + pitchMatch * 0.4 + stressAlignment * 0.25);
  const stars: 1 | 2 | 3 = overallScore >= 84 ? 3 : overallScore >= 68 ? 2 : 1;

  const feedbackText =
    stars === 3
      ? '语调起伏与重音节拍高度贴合！弱读轻重过渡非常自然。'
      : stars === 2
        ? '主体节奏同步不错，试着在功能词处压低音量、放轻重音。'
        : '建议先放慢至 0.85x 对比「原声 / 我声」交替听辨，再模仿重音峰位。';

  return {
    overallScore,
    stars,
    rhythmSync,
    pitchMatch,
    stressAlignment,
    isSilentWarning: false,
    feedbackText,
  };
}
