import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  BOOK_SPREAD_MIN_WIDTH_PX,
  detectPresetId,
  formatDimensions,
  getSpreadIndices,
  isDarkHexColor,
  mapPreferenceBackgroundToPageBackground,
  mmToUnit,
  pickNeighborPageId,
  presetDimensionsForOrientation,
  reorderItems,
  resolveEditorSurfaceColor,
  resolveEditorTextSizeClass,
  resolveRuledLineStepPx,
  resolveRuledTextOffsetPx,
  unitToMm,
} from './constants.ts';
import { pageSettingsSchema, validateDimensionsInUnit } from './schemas.ts';

test('unit conversions between mm, cm, and in round accurately', () => {
  assert.equal(mmToUnit(210, 'cm'), 21);
  assert.equal(unitToMm(21, 'cm'), 210);
  assert.equal(mmToUnit(254, 'in'), 10);
  assert.equal(unitToMm(10, 'in'), 254);
  assert.equal(formatDimensions(210, 297, 'mm'), '210 × 297 mm');
  assert.equal(formatDimensions(210, 297, 'cm'), '21 × 29.7 cm');
});

test('preset detection and orientation swaps behave deterministically', () => {
  assert.equal(detectPresetId(210, 297), 'a4');
  assert.equal(detectPresetId(297, 210), 'a4');
  assert.equal(detectPresetId(148, 210), 'a5');
  assert.equal(detectPresetId(216, 279), 'letter');
  assert.equal(detectPresetId(216, 356), 'legal');
  assert.equal(detectPresetId(180, 240), 'custom');

  assert.deepEqual(presetDimensionsForOrientation('a4', 'landscape'), {
    widthMm: 297,
    heightMm: 210,
  });
});

test('validateDimensionsInUnit and pageSettingsSchema enforce bounds and valid hex colors', () => {
  assert.equal(validateDimensionsInUnit(210, 297, 'mm'), null);
  assert.equal(validateDimensionsInUnit(21, 29.7, 'cm'), null);
  assert.equal(validateDimensionsInUnit(8.5, 11, 'in'), null);
  assert.ok(validateDimensionsInUnit(0, 200, 'mm'));
  assert.ok(validateDimensionsInUnit(-10, 200, 'mm'));
  assert.ok(validateDimensionsInUnit(20, 200, 'mm'));
  assert.ok(validateDimensionsInUnit(1200, 200, 'mm'));
  assert.ok(validateDimensionsInUnit(200, 200, 'cm'));

  assert.equal(
    pageSettingsSchema.safeParse({
      title: 'Notes',
      width: 210,
      height: 297,
      unit: 'mm',
      orientation: 'portrait',
      backgroundType: 'ruled',
      backgroundColor: '#fdfcf9',
      showPageNumber: true,
    }).success,
    true,
  );
  assert.equal(
    pageSettingsSchema.safeParse({
      title: '',
      width: 210,
      height: 297,
      unit: 'mm',
      orientation: 'portrait',
      backgroundType: 'ruled',
      backgroundColor: 'not-a-color',
      showPageNumber: true,
    }).success,
    false,
  );
});

test('reorderItems, pickNeighborPageId, and isDarkHexColor behave safely', () => {
  assert.deepEqual(reorderItems(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(reorderItems(['a', 'b', 'c'], 0, 5), ['a', 'b', 'c']);

  const pages = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }];
  assert.equal(pickNeighborPageId(pages, 'p2'), 'p3');
  assert.equal(pickNeighborPageId(pages, 'p3'), 'p2');
  assert.equal(pickNeighborPageId([{ id: 'only' }], 'only'), null);

  assert.equal(isDarkHexColor('#1e2024'), true);
  assert.equal(isDarkHexColor('#fdfcf9'), false);
});

test('editor preference helpers reconcile legacy enums and resolve surface theme/text size safely', () => {
  assert.equal(mapPreferenceBackgroundToPageBackground('blank'), 'plain');
  assert.equal(mapPreferenceBackgroundToPageBackground('plain'), 'plain');
  assert.equal(mapPreferenceBackgroundToPageBackground('lined'), 'ruled');
  assert.equal(mapPreferenceBackgroundToPageBackground('ruled'), 'ruled');
  assert.equal(mapPreferenceBackgroundToPageBackground('grid'), 'grid');
  assert.equal(mapPreferenceBackgroundToPageBackground('dotted'), 'grid');
  assert.equal(mapPreferenceBackgroundToPageBackground('unknown-value'), 'plain');

  assert.equal(resolveEditorSurfaceColor('#ffffff', 'match-app'), '#ffffff');
  assert.equal(resolveEditorSurfaceColor('#ffffff', 'paper'), '#fdfcf9');
  assert.equal(resolveEditorSurfaceColor('#ffffff', 'sepia'), '#f5ecd8');
  assert.equal(resolveEditorSurfaceColor('#ffffff', 'night'), '#1e2024');

  assert.equal(resolveEditorTextSizeClass('small'), 'souvenir-prose--sm');
  assert.equal(resolveEditorTextSizeClass('medium'), 'souvenir-prose--md');
  assert.equal(resolveEditorTextSizeClass('large'), 'souvenir-prose--lg');

  assert.equal(resolveRuledLineStepPx('small'), 28);
  assert.equal(resolveRuledLineStepPx('medium'), 32);
  assert.equal(resolveRuledLineStepPx('large'), 36);
  assert.equal(resolveRuledTextOffsetPx('small'), 3);
  assert.equal(resolveRuledTextOffsetPx('medium'), 4);
  assert.equal(resolveRuledTextOffsetPx('large'), 4);
});

test('getSpreadIndices pairs facing pages deterministically for physical book spreads', () => {
  assert.equal(BOOK_SPREAD_MIN_WIDTH_PX, 1440);
  assert.deepEqual(getSpreadIndices(-1, 0), { spreadStart: 0, leftIndex: -1, rightIndex: null });
  assert.deepEqual(getSpreadIndices(0, 1), { spreadStart: 0, leftIndex: 0, rightIndex: null });
  assert.deepEqual(getSpreadIndices(0, 2), { spreadStart: 0, leftIndex: 0, rightIndex: 1 });
  assert.deepEqual(getSpreadIndices(1, 2), { spreadStart: 0, leftIndex: 0, rightIndex: 1 });
  assert.deepEqual(getSpreadIndices(0, 5), { spreadStart: 0, leftIndex: 0, rightIndex: 1 });
  assert.deepEqual(getSpreadIndices(2, 5), { spreadStart: 2, leftIndex: 2, rightIndex: 3 });
  assert.deepEqual(getSpreadIndices(3, 5), { spreadStart: 2, leftIndex: 2, rightIndex: 3 });
  assert.deepEqual(getSpreadIndices(4, 5), { spreadStart: 4, leftIndex: 4, rightIndex: null });
});
