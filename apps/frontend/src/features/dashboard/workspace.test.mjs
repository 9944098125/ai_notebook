import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { isNavItemActive, WORKSPACE_NAV_ITEMS } from '../../config/navigation.ts';
import { ONBOARDING_LAST_STEP_INDEX, ONBOARDING_STEPS } from '../onboarding/constants.ts';
import {
  DEFAULT_DASHBOARD_PREFERENCES,
  getVisibleOrderedSections,
  moveDashboardSection,
  toggleDashboardSection,
} from './constants.ts';

const srcRoot = path.resolve(import.meta.dirname, '..', '..');

test('workspace navigation includes all 8 required destinations and resolves active states accurately', () => {
  const hrefs = WORKSPACE_NAV_ITEMS.map((item) => item.href);
  assert.deepEqual(hrefs, [
    '/dashboard',
    '/topics',
    '/notebooks',
    '/notebooks/independent',
    '/favorites',
    '/notifications',
    '/analytics',
    '/assistant',
    '/settings',
  ]);

  assert.equal(isNavItemActive('/dashboard', '/dashboard'), true);
  assert.equal(isNavItemActive('/notebooks', '/notebooks'), true);
  assert.equal(isNavItemActive('/notebooks/independent', '/notebooks'), false);
  assert.equal(isNavItemActive('/notebooks/independent', '/notebooks/independent'), true);
  assert.equal(isNavItemActive('/account', '/settings'), true);
  assert.equal(isNavItemActive('/settings', '/dashboard'), false);
});

test('dashboard section reordering, visibility toggling, and filtering behave deterministically', () => {
  const initial = DEFAULT_DASHBOARD_PREFERENCES.sectionOrder;
  const moved = moveDashboardSection(initial, 0, 2);
  assert.equal(moved[2], 'overview');
  assert.equal(moved.length, initial.length);
  // Out-of-bounds moves are no-ops
  assert.deepEqual(moveDashboardSection(initial, -1, 2), initial);
  assert.deepEqual(moveDashboardSection(initial, 0, 99), initial);

  const hidden1 = toggleDashboardSection([], 'getting_started');
  assert.deepEqual(hidden1, ['getting_started']);
  const hidden2 = toggleDashboardSection(hidden1, 'getting_started');
  assert.deepEqual(hidden2, []);

  const visible = getVisibleOrderedSections(moved, ['recent_notebooks', 'getting_started']);
  assert.equal(visible.includes('recent_notebooks'), false);
  assert.equal(visible.includes('getting_started'), false);
  assert.equal(visible.length, initial.length - 2);
});

test('onboarding defines 6 ordered steps including preview route for first topic', () => {
  assert.equal(ONBOARDING_STEPS.length, 6);
  assert.equal(ONBOARDING_LAST_STEP_INDEX, 5);
  assert.equal(ONBOARDING_STEPS[0]?.id, 'welcome');
  assert.equal(ONBOARDING_STEPS[2]?.ctaHref, '/topics');
  assert.equal(ONBOARDING_STEPS[5]?.id, 'finish');
});

test('UI/dashboard/onboarding Zustand stores never persist auth tokens', () => {
  const files = [
    path.join(srcRoot, 'stores', 'ui.store.ts'),
    path.join(srcRoot, 'features', 'dashboard', 'dashboard.store.ts'),
    path.join(srcRoot, 'features', 'onboarding', 'onboarding.store.ts'),
  ];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const forbidden of [
      'accessToken',
      'refreshToken',
      'souvenir_access_token',
      'passwordHash',
    ]) {
      assert.equal(
        content.includes(forbidden),
        false,
        `${path.basename(file)} must not reference ${forbidden}`,
      );
    }
  }
});
