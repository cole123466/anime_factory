import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  IMAGE_DEFAULTS, VIDEO_DEFAULTS, estimateImageCost, estimateVideoCost,
  type CostQuote, type ImageCostParams, type VideoCostParams,
} from '../domain/index.ts';
import {
  EstimateGenerationCostUseCase, type CostEstimatorPort,
} from './estimateCost.ts';

/** 测试替身：直接用 domain 实测单价表应答，模拟本地估算适配器。 */
const localEstimator: CostEstimatorPort = {
  estimateImage: async (params) => estimateImageCost(params),
  estimateVideo: async (params) => estimateVideoCost(params),
};

const makeUseCase = (estimator: CostEstimatorPort = localEstimator) =>
  new EstimateGenerationCostUseCase(estimator, estimateImageCost(IMAGE_DEFAULTS));

test('initial view shows measured default 160, empty prompt disables generate only', () => {
  const useCase = makeUseCase();
  const view = useCase.current();
  assert.equal(view.label, '160');
  assert.equal(view.canGenerate, false);
  assert.equal(view.hint, '请先填写提示词');
  assert.equal(view.error, null);
});

test('param change returns "-" synchronously, then settles to new value', async () => {
  const useCase = makeUseCase();
  const { pending, settled } = useCase.changeImageParams({ ...IMAGE_DEFAULTS, count: 1 });
  assert.equal(pending.label, '-');
  assert.deepEqual(pending.quote, { state: 'recalculating' });
  const done = await settled;
  assert.equal(done.label, '40');
  assert.equal(useCase.current().label, '40');
});

test('prompt edits gate generation without recalculating cost', async () => {
  const useCase = makeUseCase();
  const filled = useCase.setPrompt('一只猫坐在窗边');
  assert.equal(filled.canGenerate, true);
  assert.equal(filled.hint, null);
  assert.equal(filled.label, '160');
  const cleared = useCase.setPrompt('   ');
  assert.equal(cleared.canGenerate, false);
  assert.equal(cleared.label, '160');
});

test('switching to pro tier carries 2K in, switching back keeps 2K', async () => {
  const useCase = makeUseCase();
  const pro = await useCase.switchImageTier('pro', IMAGE_DEFAULTS).settled;
  assert.equal(pro.label, '320');
  const back = await useCase.switchImageTier('standard', {
    tier: 'pro', clarity: '2K', ratio: '9:16', count: 4,
  }).settled;
  assert.equal(back.label, '240');
});

test('video params settle to dual price label, duration change recalculates', async () => {
  const useCase = makeUseCase();
  const first = await useCase.changeVideoParams(VIDEO_DEFAULTS).settled;
  assert.equal(first.label, '225 / 450');
  const longer = useCase.changeVideoParams({ ...VIDEO_DEFAULTS, seconds: 6 });
  assert.equal(longer.pending.label, '-');
  assert.equal((await longer.settled).label, '270 / 540');
});

test('stale estimate never overwrites a newer param change', async () => {
  const gates: Array<(quote: CostQuote) => void> = [];
  const deferred: CostEstimatorPort = {
    estimateImage: (_params: ImageCostParams) =>
      new Promise<CostQuote>((resolve) => gates.push(resolve)),
    estimateVideo: (_params: VideoCostParams) =>
      Promise.reject(new Error('unused')),
  };
  const useCase = makeUseCase(deferred);
  const stale = useCase.changeImageParams({ ...IMAGE_DEFAULTS, count: 1 });
  const fresh = useCase.changeImageParams({ ...IMAGE_DEFAULTS, count: 2 });
  gates[1](estimateImageCost({ ...IMAGE_DEFAULTS, count: 2 }));
  assert.equal((await fresh.settled).label, '80');
  gates[0](estimateImageCost({ ...IMAGE_DEFAULTS, count: 1 }));
  assert.equal((await stale.settled).label, '80');
  assert.equal(useCase.current().label, '80');
});

test('unmeasured combo keeps "-" and surfaces error instead of inventing a price', async () => {
  const useCase = makeUseCase();
  const { settled } = useCase.changeImageParams({
    tier: 'fast', clarity: '4K', ratio: '1:1', count: 1,
  });
  const done = await settled;
  assert.equal(done.label, '-');
  assert.match(done.error ?? '', /unmeasured image unit price/);
  const recovered = await useCase.changeImageParams(IMAGE_DEFAULTS).settled;
  assert.equal(recovered.label, '160');
  assert.equal(recovered.error, null);
});
