import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CostPanel, IMAGE_DEFAULTS, VIDEO_DEFAULTS, canGenerate, clarityAfterModelSwitch,
  estimateImageCost, estimateVideoCost, formatCost,
} from './cost.ts';

test('image defaults: standard 9:16 1K x4 = 160', () => {
  assert.deepEqual(estimateImageCost(IMAGE_DEFAULTS),
    { state: 'ready', points: 160, listPoints: null });
});

test('image count is strictly linear and reversible: 40/80/160', () => {
  const at = (count: number) => estimateImageCost({ ...IMAGE_DEFAULTS, count });
  assert.deepEqual([1, 2, 4].map((n) => (at(n) as { points: number }).points), [40, 80, 160]);
  assert.deepEqual(at(1), at(1));
  assert.throws(() => at(0));
  assert.throws(() => at(5));
});

test('aspect ratio does not affect image cost', () => {
  for (const ratio of ['9:16', '1:1', '16:9'] as const) {
    assert.deepEqual(
      estimateImageCost({ tier: 'standard', clarity: '1K', ratio, count: 1 }),
      { state: 'ready', points: 40, listPoints: null });
  }
});

test('clarity tiers rise non-proportionally: 1K=40 2K=60 4K=90', () => {
  const at = (clarity: '1K' | '2K' | '4K') =>
    (estimateImageCost({ tier: 'standard', clarity, ratio: '9:16', count: 1 }) as { points: number }).points;
  assert.deepEqual([at('1K'), at('2K'), at('4K')], [40, 60, 90]);
});

test('model tiers: fast 1K=25/unit, pro forces 2K at 80/unit, switch back keeps 2K', () => {
  assert.deepEqual(
    estimateImageCost({ tier: 'fast', clarity: '1K', ratio: '9:16', count: 4 }),
    { state: 'ready', points: 100, listPoints: null });
  assert.equal(clarityAfterModelSwitch('pro', '1K'), '2K');
  assert.equal(clarityAfterModelSwitch('standard', '2K'), '2K');
  assert.deepEqual(
    estimateImageCost({ tier: 'pro', clarity: '2K', ratio: '9:16', count: 4 }),
    { state: 'ready', points: 320, listPoints: null });
  assert.deepEqual(
    estimateImageCost({ tier: 'standard', clarity: '2K', ratio: '9:16', count: 4 }),
    { state: 'ready', points: 240, listPoints: null });
});

test('unmeasured tier/clarity combos throw instead of inventing a price', () => {
  assert.throws(() => estimateImageCost({ tier: 'fast', clarity: '4K', ratio: '1:1', count: 1 }));
  assert.throws(() => estimateVideoCost({ quality: '480P', seconds: 5, count: 1 }));
});

test('video defaults 225 / 450, duration linear, 1080P upscale single price', () => {
  assert.deepEqual(estimateVideoCost(VIDEO_DEFAULTS),
    { state: 'ready', points: 225, listPoints: 450 });
  assert.deepEqual(estimateVideoCost({ quality: '720P', seconds: 6, count: 1 }),
    { state: 'ready', points: 270, listPoints: 540 });
  assert.deepEqual(estimateVideoCost({ quality: '1080P-upscale', seconds: 6, count: 1 }),
    { state: 'ready', points: 510, listPoints: null });
});

test('recalculation placeholder is transient "-", empty prompt still shows cost', () => {
  const panel = new CostPanel(estimateImageCost(IMAGE_DEFAULTS));
  assert.equal(formatCost(panel.current), '160');
  assert.equal(formatCost(panel.beginRecalculation()), '-');
  assert.equal(formatCost(panel.settle(estimateImageCost({ ...IMAGE_DEFAULTS, count: 1 }))), '40');
  assert.equal(formatCost(estimateVideoCost(VIDEO_DEFAULTS)), '225 / 450');
  assert.equal(canGenerate(''), false);
  assert.equal(canGenerate('   '), false);
  assert.equal(canGenerate('一只猫坐在窗边'), true);
});
