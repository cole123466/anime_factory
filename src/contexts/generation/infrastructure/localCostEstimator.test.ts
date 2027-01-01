import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IMAGE_DEFAULTS, VIDEO_DEFAULTS } from '../domain/index.ts';
import { EstimateGenerationCostUseCase } from '../application/index.ts';
import { LocalCostEstimator } from './localCostEstimator.ts';

test('image: measured combos quote from the domain price table', async () => {
  const estimator = new LocalCostEstimator();
  assert.deepEqual(await estimator.estimateImage(IMAGE_DEFAULTS),
    { state: 'ready', points: 160, listPoints: null });
  assert.deepEqual(
    await estimator.estimateImage({ tier: 'fast', clarity: '1K', ratio: '1:1', count: 2 }),
    { state: 'ready', points: 50, listPoints: null });
  assert.deepEqual(
    await estimator.estimateImage({ tier: 'pro', clarity: '2K', ratio: '16:9', count: 1 }),
    { state: 'ready', points: 80, listPoints: null });
  // 比例不影响成本（实测）。
  assert.deepEqual(
    await estimator.estimateImage({ ...IMAGE_DEFAULTS, ratio: '16:9', count: 1 }),
    await estimator.estimateImage({ ...IMAGE_DEFAULTS, ratio: '9:16', count: 1 }));
});

test('video: 720P dual price and 1080P-upscale single price', async () => {
  const estimator = new LocalCostEstimator();
  assert.deepEqual(await estimator.estimateVideo(VIDEO_DEFAULTS),
    { state: 'ready', points: 225, listPoints: 450 });
  assert.deepEqual(
    await estimator.estimateVideo({ quality: '1080P-upscale', seconds: 6, count: 1 }),
    { state: 'ready', points: 510, listPoints: null });
});

test('unmeasured combos reject instead of inventing a price', async () => {
  const estimator = new LocalCostEstimator();
  await assert.rejects(
    estimator.estimateImage({ tier: 'fast', clarity: '4K', ratio: '1:1', count: 1 }),
    /unmeasured image unit price/);
  await assert.rejects(
    estimator.estimateImage({ tier: 'pro', clarity: '1K', ratio: '1:1', count: 1 }),
    /unmeasured image unit price/);
  await assert.rejects(
    estimator.estimateVideo({ quality: '480P', seconds: 5, count: 1 }),
    /unmeasured video unit price/);
  await assert.rejects(
    estimator.estimateImage({ ...IMAGE_DEFAULTS, count: 5 }), /count/);
});

test('simulated latency is opt-in and validated', async () => {
  const slept: number[] = [];
  const estimator = new LocalCostEstimator({
    latencyMs: 800,
    sleep: async (ms) => { slept.push(ms); },
  });
  await estimator.estimateImage(IMAGE_DEFAULTS);
  assert.deepEqual(slept, [800]);
  // 未实测组合先算后等：抛错不触发模拟延迟。
  await assert.rejects(
    estimator.estimateVideo({ quality: '480P', seconds: 5, count: 1 }),
    /unmeasured/);
  assert.deepEqual(slept, [800]);
  assert.throws(() => new LocalCostEstimator({ latencyMs: -1 }), /latencyMs/);
  assert.throws(() => new LocalCostEstimator({ latencyMs: Number.NaN }), /latencyMs/);
});

test('adapter plugs into the use case port end to end', async () => {
  const useCase = new EstimateGenerationCostUseCase(
    new LocalCostEstimator(),
    await new LocalCostEstimator().estimateImage(IMAGE_DEFAULTS),
  );
  assert.equal(useCase.current().label, '160');
  const change = useCase.changeVideoParams(VIDEO_DEFAULTS);
  assert.equal(change.pending.label, '-');
  assert.equal((await change.settled).label, '225 / 450');
  const unmeasured = await useCase.changeImageParams({
    tier: 'fast', clarity: '2K', ratio: '1:1', count: 1,
  }).settled;
  assert.equal(unmeasured.label, '-');
  assert.match(unmeasured.error ?? '', /unmeasured image unit price/);
});
