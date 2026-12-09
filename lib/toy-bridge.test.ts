import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultProfile,
  deserializeShardsToState,
  MAX_CLOUD_KEYS,
  serializeStateToShards,
  validateShardsLimits,
  type PersistedAppState,
} from './toy-bridge';

test('128-Key cloud sharding respects <=128B key, <=1024B value, and no __ prefix', () => {
  const state: PersistedAppState = {
    profile: {
      ...createDefaultProfile(120),
      level: 5,
      mileageKm: 420,
      theme: 'sleeper',
      completedDailyDates: Array.from({ length: 28 }, (_, i) => `2026-03-${String(i + 1).padStart(2, '0')}`),
      stamps: Array.from({ length: 20 }, (_, i) => `STN-${String(i + 1).padStart(2, '0')}`),
    },
    progress: Object.fromEntries(
      Array.from({ length: 45 }, (_, i) => [
        i,
        {
          clipIndex: i,
          bestScore: 88,
          stars: 2,
          stability: 4.2,
          difficulty: 5.1,
          nextDueDayOffset: 124,
          failFlagsBitmask: 2,
          lastPlayedDayOffset: 120,
        },
      ])
    ),
    errors: Array.from({ length: 75 }, (_, i) => ({
      clipIdx: i % 12,
      wordIdx: i % 15,
      causeType: 'connected_speech' as const,
      phenomenon: 'weak_form' as const,
      dueDayOffset: 123,
      wordText: 'of',
      stationName: '伦敦桥',
    })),
  };

  const shards = serializeStateToShards(state);
  const check = validateShardsLimits(shards);
  assert.equal(check.valid, true, check.violations.join('; '));
  assert.ok(check.keyCount <= MAX_CLOUD_KEYS);

  const restored = deserializeShardsToState(shards, undefined, 120);
  assert.equal(restored.profile.theme, 'sleeper');
  assert.equal(restored.profile.mileageKm, 420);
  assert.equal(Object.keys(restored.progress).length, 45);
  assert.equal(restored.errors.length, 75);
});
