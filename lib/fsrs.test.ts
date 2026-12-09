import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRetrievability,
  detectCrossStationTransfer,
  getDueClipsSorted,
  scheduleFsrs,
  updateClipProgressRecord,
} from './fsrs';
import { PODCAST_CLIPS } from './clips-data';
import { createDefaultProfile } from './toy-bridge';

test('FSRS schedules longer stability for higher ratings and resets on lapse', () => {
  const firstGood = scheduleFsrs({ stability: 0, difficulty: 5, elapsedDays: 0, rating: 3 });
  assert.ok(firstGood.stability > 2);
  assert.ok(firstGood.intervalDays >= 3);

  const secondEasy = scheduleFsrs({
    stability: firstGood.stability,
    difficulty: firstGood.difficulty,
    elapsedDays: 3,
    rating: 4,
  });
  assert.ok(secondEasy.stability > firstGood.stability);
  assert.ok(secondEasy.difficulty < firstGood.difficulty);

  const lapse = scheduleFsrs({
    stability: secondEasy.stability,
    difficulty: secondEasy.difficulty,
    elapsedDays: 5,
    rating: 1,
  });
  assert.equal(lapse.intervalDays, 1);
  assert.ok(lapse.stability < secondEasy.stability);
});

test('FSRS retrievability decays monotonically with elapsed days', () => {
  const r0 = computeRetrievability(0, 5);
  const r3 = computeRetrievability(3, 5);
  const r10 = computeRetrievability(10, 5);
  assert.equal(r0, 1);
  assert.ok(r3 < r0 && r3 > r10 && r10 > 0);
});

test('Cross-Station Transfer triggers at >= 3 consecutive misses and picks unseen clip', () => {
  const profile = createDefaultProfile(100);
  profile.phenomenonFailStreaks.weak_form = 3;

  const firstClip = PODCAST_CLIPS.find((c) => !c.isBonus && c.primaryPhenomena.includes('weak_form'))!;
  const progressMap = {
    [firstClip.clipIndex]: updateClipProgressRecord(undefined, firstClip.clipIndex, 62, ['connected_speech'], 100),
  };

  const match = detectCrossStationTransfer(profile, progressMap, PODCAST_CLIPS, firstClip.clipIndex);
  assert.ok(match);
  assert.equal(match.phenomenon, 'weak_form');
  assert.notEqual(match.recommendedClip.clipIndex, firstClip.clipIndex);
  assert.ok(!progressMap[match.recommendedClip.clipIndex]);

  const queue = getDueClipsSorted(progressMap, PODCAST_CLIPS, 100);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].isDue, true);
});
