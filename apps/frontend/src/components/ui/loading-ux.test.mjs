import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(__dirname, '../..');

test('shared Skeleton primitive and layout-matched loading skeletons exist and remain accessible', () => {
  const skeletonSrc = fs.readFileSync(path.join(__dirname, 'skeleton.tsx'), 'utf8');
  assert.equal(skeletonSrc.includes('animate-pulse'), true);
  assert.equal(skeletonSrc.includes('bg-muted/70'), true);
  assert.equal(skeletonSrc.includes('aria-hidden="true"'), true);

  const sharedSrc = fs.readFileSync(
    path.join(srcRoot, 'components/shared/loading-skeletons.tsx'),
    'utf8',
  );
  for (const name of [
    'DetailHeaderSkeleton',
    'SettingsSkeleton',
    'ListRowsSkeleton',
    'MediaGridSkeleton',
    'PageSurfaceSkeleton',
    'WorkspacePagesSkeleton',
  ]) {
    assert.equal(sharedSrc.includes(`export function ${name}`), true, `Missing ${name}`);
  }
  assert.equal(sharedSrc.includes('role="status"'), true);
});

test('Button primitive supports loading, loadingText, disabled, and aria-busy semantics', () => {
  const buttonSrc = fs.readFileSync(path.join(__dirname, 'button.tsx'), 'utf8');
  assert.equal(buttonSrc.includes('loading?: boolean'), true);
  assert.equal(buttonSrc.includes('loadingText?: string'), true);
  assert.equal(buttonSrc.includes('aria-busy={loading || undefined}'), true);
  assert.equal(
    buttonSrc.includes('disabled={asChild ? disabled : Boolean(disabled || loading)}'),
    true,
  );
  assert.equal(buttonSrc.includes('Loader2'), true);
});

test('representative GET views use layout-matched skeletons instead of bare text spinners', () => {
  const checks = [
    ['features/settings/components/settings-shell.tsx', 'SettingsSkeleton'],
    ['features/settings/components/security-section.tsx', 'ListRowsSkeleton'],
    ['features/notebooks/components/notebook-detail-view.tsx', 'DetailHeaderSkeleton'],
    ['features/topics/components/topic-detail-view.tsx', 'DetailHeaderSkeleton'],
    ['features/assets/asset-library-dialog.tsx', 'MediaGridSkeleton'],
    ['features/reusable-blocks/reusable-blocks-dialog.tsx', 'ListRowsSkeleton'],
    ['features/pages/versions/version-history-dialog.tsx', 'PageSurfaceSkeleton'],
    ['features/pages/components/notebook-pages-workspace.tsx', 'WorkspacePagesSkeleton'],
  ];

  for (const [relPath, expectedComponent] of checks) {
    const src = fs.readFileSync(path.join(srcRoot, relPath), 'utf8');
    assert.equal(
      src.includes(expectedComponent),
      true,
      `${relPath} should render ${expectedComponent}`,
    );
  }
});
