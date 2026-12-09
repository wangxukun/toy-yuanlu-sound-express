import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPitchYin,
  evaluateDualTrackShadowing,
  normalizePitchContour,
} from './yin-pitch';

test('YIN detects clean sine wave fundamental frequency within 60-520Hz', () => {
  const sampleRate = 44100;
  const freq = 220; // A3
  const buf = new Float32Array(2048);
  for (let i = 0; i < buf.length; i++) {
    buf[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate) * 0.4;
  }

  const res = detectPitchYin(buf, sampleRate, { minFreq: 60, maxFreq: 520 });
  assert.ok(res.frequencyHz !== null);
  assert.ok(Math.abs(res.frequencyHz - freq) < 3, `Expected ~220Hz, got ${res.frequencyHz}`);
  assert.ok(res.confidence > 0.8);
});

test('YIN rejects silence cleanly without false pitch', () => {
  const silent = new Float32Array(2048);
  const res = detectPitchYin(silent, 44100);
  assert.equal(res.frequencyHz, null);
  assert.equal(res.confidence, 0);
});

test('Dual-track shadowing scores identical contour high and inverted contour low', () => {
  const ref = normalizePitchContour([140, 160, 190, 210, 180, 150, 135, 130], 32);
  const identical = evaluateDualTrackShadowing(ref, ref);
  assert.ok(identical.overallScore >= 95);
  assert.equal(identical.stars, 3);

  const inverted = ref.map((v) => Number((1 - v).toFixed(3)));
  const poor = evaluateDualTrackShadowing(ref, inverted);
  assert.ok(poor.overallScore < identical.overallScore);
});
