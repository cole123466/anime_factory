import {
  IMAGE_DEFAULTS, clarityAfterModelSwitch, estimateImageCost,
  type AspectRatio, type CostQuote, type ImageClarity, type ImageCostParams,
  type ImageModelTier,
} from '../domain/index.ts';
import type { CostView } from '../application/index.ts';

/**
 * generation presentation 视图模型（stacked #8，依赖 domain #5 /
 * application #6 / infrastructure #7）：把用例的 CostView 投影成组件
 * 直接渲染的字段，组件不拼业务规则。实测语义见 domain/cost.ts：
 * - 成本在参数面板底部右侧、生成按钮左侧，闪电图标 + 数字，
 *   无「预计消耗」文案；改参先显示「-」重算占位再落定。
 * - 空提示词成本照常显示数值，只禁用生成（提示「请先填写提示词」）。
 * - 比例不影响成本，但节点卡片随比例变形。
 * - 切专业档清晰度自动 2K，切回保留当前清晰度。
 * 未实测单价组合（极速 2K/4K、专业 1K/4K）不编造数值：成本保持
 * 「-」并标注待校准。档位命名为原创（标准/极速/专业）。
 */

export type { AspectRatio, ImageClarity, ImageCostParams, ImageModelTier };

export const IMAGE_PANEL_DEFAULTS: ImageCostParams = IMAGE_DEFAULTS;

/** 组合根注入用例的初始报价：默认参数的实测成本（160）。 */
export function initialImageQuote(): CostQuote {
  return estimateImageCost(IMAGE_DEFAULTS);
}

export const TIER_OPTIONS: readonly { value: ImageModelTier; label: string }[] = [
  { value: 'standard', label: '标准' },
  { value: 'fast', label: '极速' },
  { value: 'pro', label: '专业' },
];

export const CLARITY_OPTIONS: readonly ImageClarity[] = ['1K', '2K', '4K'];

export const RATIO_OPTIONS: readonly AspectRatio[] = [
  'auto', '1:1', '3:4', '4:3', '9:16', '16:9', '2:3', '3:2', '21:9', '9:21',
];

export const COUNT_OPTIONS: readonly number[] = [1, 2, 3, 4];

/** 切档后的完整参数（清晰度带入/保留规则来自 domain 实测）。 */
export function paramsAfterTierSwitch(
  tier: ImageModelTier,
  current: ImageCostParams,
): ImageCostParams {
  return { ...current, tier, clarity: clarityAfterModelSwitch(tier, current.clarity) };
}

/** 卡片预览宽高比（CSS aspect-ratio）；auto 未实测变形，暂按默认 9:16 待校准。 */
export function cardAspectRatio(ratio: AspectRatio): string {
  return ratio === 'auto' ? '9 / 16' : ratio.replace(':', ' / ');
}

export interface CostPanelView {
  /** 闪电图标旁数字：「160」或重算/未校准时「-」。 */
  readonly costLabel: string;
  /** 划线原价（视频双价）；图片单价为 null。 */
  readonly listLabel: string | null;
  readonly recalculating: boolean;
  readonly generateDisabled: boolean;
  /** 生成按钮禁用提示（tooltip）；可生成时为 null。 */
  readonly generateHint: string | null;
  /** 未实测组合的待校准标注；正常为 null。 */
  readonly calibrationNote: string | null;
}

export function toCostPanelView(view: CostView): CostPanelView {
  const quote = view.quote;
  return {
    costLabel: quote.state === 'ready' ? String(quote.points) : '-',
    listLabel:
      quote.state === 'ready' && quote.listPoints !== null
        ? String(quote.listPoints)
        : null,
    recalculating: quote.state === 'recalculating',
    generateDisabled: !view.canGenerate,
    generateHint: view.hint,
    calibrationNote: view.error === null ? null : '该组合单价待校准',
  };
}
