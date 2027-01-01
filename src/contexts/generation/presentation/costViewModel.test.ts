import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EstimateGenerationCostUseCase } from '../application/index.ts';
import { LocalCostEstimator } from '../infrastructure/index.ts';
import {
  IMAGE_PANEL_DEFAULTS, cardAspectRatio, initialImageQuote,
  paramsAfterTierSwitch, toCostPanelView,
} from './costViewModel.ts';

test('初始视图：默认 160 照常显示，空提示词只禁用生成', () => {
  const useCase = new EstimateGenerationCostUseCase(
    new LocalCostEstimator(), initialImageQuote());
  const view = toCostPanelView(useCase.current());
  assert.equal(view.costLabel, '160');
  assert.equal(view.listLabel, null);
  assert.equal(view.recalculating, false);
  assert.equal(view.generateDisabled, true);
  assert.equal(view.generateHint, '请先填写提示词');
  assert.equal(view.calibrationNote, null);
});

test('改参先「-」重算再落定；填提示词不重算只解禁', async () => {
  const useCase = new EstimateGenerationCostUseCase(
    new LocalCostEstimator(), initialImageQuote());
  const change = useCase.changeImageParams({ ...IMAGE_PANEL_DEFAULTS, count: 1 });
  assert.equal(toCostPanelView(change.pending).costLabel, '-');
  assert.equal(toCostPanelView(change.pending).recalculating, true);
  assert.equal(toCostPanelView(await change.settled).costLabel, '40');
  const filled = toCostPanelView(useCase.setPrompt('一只猫'));
  assert.equal(filled.costLabel, '40');
  assert.equal(filled.generateDisabled, false);
  assert.equal(filled.generateHint, null);
});

test('切专业档自动 2K，切回标准保留 2K；比例只变形不改成本', async () => {
  const pro = paramsAfterTierSwitch('pro', IMAGE_PANEL_DEFAULTS);
  assert.equal(pro.clarity, '2K');
  assert.equal(paramsAfterTierSwitch('standard', pro).clarity, '2K');
  assert.equal(cardAspectRatio('16:9'), '16 / 9');
  assert.equal(cardAspectRatio('auto'), '9 / 16');
  const useCase = new EstimateGenerationCostUseCase(
    new LocalCostEstimator(), initialImageQuote());
  const change = useCase.changeImageParams({ ...IMAGE_PANEL_DEFAULTS, ratio: '1:1' });
  assert.equal(toCostPanelView(await change.settled).costLabel, '160');
});

test('未实测组合保持「-」并标注待校准，不编造数值', async () => {
  const useCase = new EstimateGenerationCostUseCase(
    new LocalCostEstimator(), initialImageQuote());
  const change = useCase.changeImageParams(
    { ...IMAGE_PANEL_DEFAULTS, tier: 'fast', clarity: '4K' });
  const view = toCostPanelView(await change.settled);
  assert.equal(view.costLabel, '-');
  assert.equal(view.calibrationNote, '该组合单价待校准');
});
