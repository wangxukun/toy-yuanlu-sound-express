import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEarCheckupResult,
  dateKeyToDayOffset,
  formatDateKey,
  scoreClozeOrInitial,
  scoreTileAssembly,
  selectDailyExpressClip,
} from './daily-seed';
import { PODCAST_CLIPS } from './clips-data';

test('formatDateKey anchors deterministically to UTC+8 and maps cleanly to dayOffset', () => {
  // 2026-05-01T17:00:00Z is 2026-05-02T01:00:00+08:00
  const key = formatDateKey(new Date('2026-05-01T17:00:00.000Z'));
  assert.equal(key, '2026-05-02');
  assert.equal(dateKeyToDayOffset('2026-01-01'), 0);
  assert.equal(dateKeyToDayOffset('2026-01-11'), 10);
});

test('selectDailyExpressClip is deterministic per date and excludes bonus clips', () => {
  const a = selectDailyExpressClip(PODCAST_CLIPS, '2026-05-02');
  const b = selectDailyExpressClip(PODCAST_CLIPS, '2026-05-02');
  assert.equal(a.id, b.id);
  assert.ok(!a.isBonus);
});

test('Zero-UGC tile and cloze scorers normalize punctuation and case', () => {
  const tileRes = scoreTileAssembly(['a', 'lot', 'of', 'time.'], ['A', 'lot', 'off', 'time']);
  assert.equal(tileRes.correctCount, 3);
  assert.equal(tileRes.accuracy, 75);
  assert.deepEqual(tileRes.mismatchedIndices, [2]);

  const clozeRes = scoreClozeOrInitial({ 2: 'of', 5: 'going' }, { 2: 'of', 5: 'going' });
  assert.equal(clozeRes.accuracy, 100);
  assert.equal(clozeRes.wrongWordIndices.length, 0);
});

test('Ear checkup builder maps escalating WPM answers to recommended line and level', () => {
  const c1 = buildEarCheckupResult(
    [
      { wpm: 112, cefr: 'A2', correct: true },
      { wpm: 138, cefr: 'B1', correct: true },
      { wpm: 155, cefr: 'B1', correct: true },
      { wpm: 172, cefr: 'B2', correct: true },
      { wpm: 194, cefr: 'C1', correct: true },
    ],
    '2026-05-02'
  );
  assert.equal(c1.recommendedLevel, 'C1');
  assert.equal(c1.recommendedLine, 'L5');
  assert.equal(c1.maxComfortableWpm, 194);
});
