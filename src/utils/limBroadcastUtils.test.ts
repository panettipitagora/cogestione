import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LIM_BROADCAST,
  doesLimBroadcastMatch,
  formatLimBroadcastTargetLabel,
} from './limBroadcastUtils.ts';
import type { LimBroadcast } from '../types.ts';

test('doesLimBroadcastMatch targets all, classi, laboratori, and specific classes accurately', () => {
  const allBroadcast: LimBroadcast = {
    ...DEFAULT_LIM_BROADCAST,
    targetScope: 'all',
  };
  assert.equal(doesLimBroadcastMatch({ broadcast: allBroadcast, isLabMode: false, limClass: '1G' }), true);
  assert.equal(doesLimBroadcastMatch({ broadcast: allBroadcast, isLabMode: true, limClass: '1G' }), true);

  const classiOnly: LimBroadcast = {
    ...DEFAULT_LIM_BROADCAST,
    targetScope: 'classi',
  };
  assert.equal(doesLimBroadcastMatch({ broadcast: classiOnly, isLabMode: false, limClass: '4 ITIA_A' }), true);
  assert.equal(doesLimBroadcastMatch({ broadcast: classiOnly, isLabMode: true, limClass: '4 ITIA_A' }), false);

  const labOnly: LimBroadcast = {
    ...DEFAULT_LIM_BROADCAST,
    targetScope: 'laboratori',
  };
  assert.equal(doesLimBroadcastMatch({ broadcast: labOnly, isLabMode: true, limClass: '1G' }), true);
  assert.equal(doesLimBroadcastMatch({ broadcast: labOnly, isLabMode: true, limClass: null }), true);
  assert.equal(doesLimBroadcastMatch({ broadcast: labOnly, isLabMode: false, limClass: '1G' }), false);

  const specific: LimBroadcast = {
    ...DEFAULT_LIM_BROADCAST,
    targetScope: 'specific_classes',
    targetClasses: ['1G', '4 ITIA_A'],
  };
  assert.equal(doesLimBroadcastMatch({ broadcast: specific, isLabMode: false, limClass: '1G' }), true);
  assert.equal(doesLimBroadcastMatch({ broadcast: specific, isLabMode: false, limClass: '2B' }), false);
  assert.equal(doesLimBroadcastMatch({ broadcast: specific, isLabMode: true, limClass: '1G' }), false);
});

test('formatLimBroadcastTargetLabel returns clear Italian scope summary', () => {
  assert.equal(
    formatLimBroadcastTargetLabel(DEFAULT_LIM_BROADCAST),
    'Tutte le Aule (/staff) e Laboratori'
  );
  assert.equal(
    formatLimBroadcastTargetLabel({
      ...DEFAULT_LIM_BROADCAST,
      targetScope: 'specific_classes',
      targetClasses: ['1G', '4 ITIA_A'],
    }),
    'Classi: 1G, 4 ITIA_A'
  );
});
