import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSI_ISTITUTO } from '../data/schoolData';
import {
  buildLimClassPath,
  buildLimLabPath,
  buildLimRefereePath,
  buildLimSetupPath,
  filterLimClassCatalog,
  formatLimClassSlug,
  LIM_CLASS_CATALOG,
  parseLimRoute,
  resolveLimClassFromSlug,
} from './limRouteUtils';

test('parseLimRoute detects setup route under root and /cogestione base', () => {
  assert.deepEqual(parseLimRoute('/staff', '', '/'), {
    isLimMode: true,
    isLabMode: false,
    isExternalRefereeMode: false,
    limClass: null,
  });
  assert.deepEqual(parseLimRoute('/cogestione/staff', '', '/cogestione/'), {
    isLimMode: true,
    isLabMode: false,
    isExternalRefereeMode: false,
    limClass: null,
  });
  assert.deepEqual(parseLimRoute('/cogestione/staff/', '', '/cogestione/'), {
    isLimMode: true,
    isLabMode: false,
    isExternalRefereeMode: false,
    limClass: null,
  });
});

test('parseLimRoute detects Modalità Laboratorio and Portale Arbitri Esterni routes cleanly', () => {
  assert.deepEqual(parseLimRoute('/staff/laboratorio', '', '/'), {
    isLimMode: true,
    isLabMode: true,
    isExternalRefereeMode: false,
    limClass: null,
  });
  assert.deepEqual(parseLimRoute('/cogestione/staff/laboratorio/', '', '/cogestione/'), {
    isLimMode: true,
    isLabMode: true,
    isExternalRefereeMode: false,
    limClass: null,
  });
  assert.deepEqual(parseLimRoute('/cogestione/staff', '?mode=laboratorio', '/cogestione/'), {
    isLimMode: true,
    isLabMode: true,
    isExternalRefereeMode: false,
    limClass: null,
  });
  assert.equal(buildLimLabPath('/cogestione/'), '/cogestione/staff/laboratorio');

  assert.deepEqual(parseLimRoute('/staff/arbitri', '', '/'), {
    isLimMode: false,
    isLabMode: false,
    isExternalRefereeMode: true,
    limClass: null,
  });
  assert.deepEqual(parseLimRoute('/cogestione/staff/arbitri/', '', '/cogestione/'), {
    isLimMode: false,
    isLabMode: false,
    isExternalRefereeMode: true,
    limClass: null,
  });
  assert.deepEqual(parseLimRoute('/cogestione/staff', '?mode=arbitri', '/cogestione/'), {
    isLimMode: false,
    isLabMode: false,
    isExternalRefereeMode: true,
    limClass: null,
  });
  assert.equal(buildLimRefereePath('/'), '/staff/arbitri');
  assert.equal(buildLimRefereePath('/cogestione/'), '/cogestione/staff/arbitri');
});

test('parseLimRoute resolves locked LIM class from path slug or encoded spaces', () => {
  assert.deepEqual(parseLimRoute('/staff/1G', '', '/'), {
    isLimMode: true,
    isLabMode: false,
    isExternalRefereeMode: false,
    limClass: '1G',
  });
  assert.deepEqual(parseLimRoute('/cogestione/staff/1g', '', '/cogestione/'), {
    isLimMode: true,
    isLabMode: false,
    isExternalRefereeMode: false,
    limClass: '1G',
  });
  assert.deepEqual(parseLimRoute('/cogestione/staff/4-ITIA_A', '', '/cogestione/'), {
    isLimMode: true,
    isLabMode: false,
    isExternalRefereeMode: false,
    limClass: '4 ITIA_A',
  });
  assert.deepEqual(parseLimRoute('/cogestione/staff/4%20ITIA_A', '', '/cogestione/'), {
    isLimMode: true,
    isLabMode: false,
    isExternalRefereeMode: false,
    limClass: '4 ITIA_A',
  });
  assert.deepEqual(parseLimRoute('/cogestione/staff', '?classe=2B', '/cogestione/'), {
    isLimMode: true,
    isLabMode: false,
    isExternalRefereeMode: false,
    limClass: '2B',
  });
});

test('parseLimRoute ignores non-staff routes and falls back cleanly on unknown class', () => {
  assert.deepEqual(parseLimRoute('/cogestione/', '', '/cogestione/'), {
    isLimMode: false,
    isLabMode: false,
    isExternalRefereeMode: false,
    limClass: null,
  });
  assert.deepEqual(parseLimRoute('/staff/99Z', '', '/'), {
    isLimMode: true,
    isLabMode: false,
    isExternalRefereeMode: false,
    limClass: null,
  });
});

test('all 47 official classes round-trip through formatLimClassSlug and resolveLimClassFromSlug', () => {
  for (const cls of CLASSI_ISTITUTO) {
    const slug = formatLimClassSlug(cls);
    assert.equal(resolveLimClassFromSlug(slug), cls);
  }
  assert.equal(buildLimSetupPath('/cogestione/'), '/cogestione/staff');
  assert.equal(buildLimClassPath('1G', '/cogestione/'), '/cogestione/staff/1G');
  assert.equal(buildLimClassPath('4 ITIA_A', '/cogestione/'), '/cogestione/staff/4-ITIA_A');
});

test('LIM_CLASS_CATALOG and filterLimClassCatalog group 35 Panetti + 12 Pitagora classes with normalized search', () => {
  assert.equal(LIM_CLASS_CATALOG.length, 47);
  assert.equal(filterLimClassCatalog('', 'Panetti').length, 35);
  assert.equal(filterLimClassCatalog('', 'Pitagora').length, 12);

  const itia4 = filterLimClassCatalog('4itia', 'Tutte').map((i) => i.classe);
  assert.deepEqual(itia4, ['4 ITIA_A', '4 ITIA_B', '4 ITIA_C']);

  const itcaPitagora = filterLimClassCatalog('3 itca', 'Pitagora').map((i) => i.classe);
  assert.deepEqual(itcaPitagora, ['3 ITCA_A', '3 ITCA_B', '3 ITCA_C']);
  assert.equal(filterLimClassCatalog('3 itca', 'Panetti').length, 0);
});
