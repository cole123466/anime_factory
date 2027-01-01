/**
 * 生成成本领域规则（纯 TS，无 React/Next 依赖）。模型档位为原创命名，
 * 数值来自 2027-01-01 原站只读实测（未生成、未花费）：
 * - 图片默认：标准档、9:16、1K、4 张 = 160；成本在参数面板底部右侧、
 *   生成按钮左侧，闪电图标 + 数字，无「预计消耗」文案。
 * - 数量严格线性：标准档 1K 单张 40，1/2/4 张 = 40/80/160，改回恢复。
 * - 比例不影响成本（9:16/1:1/16:9 均为 40），但节点卡片随比例变形（呈现层）。
 * - 清晰度逐档递增非等比：标准档 1K=40、2K=60、4K=90（单张）。
 * - 极速档 1K 单张 25；专业档切换时清晰度自动变 2K、单张 80；
 *   切回标准档保留 2K（单张 60）——模型切换带入/保留清晰度档位。
 * - 空提示词成本照常显示数值（推翻旧骨架「空提示词成本为 -」假设）；
 *   空提示词只禁用生成按钮（提示「请先填写提示词」），填入后可用。
 * - 「-」是参数变更后成本重算的短暂占位（约 1 秒内变新数值），
 *   无加载转圈；个别切换同帧即出新值。
 * - 视频默认：智能档、16:9、5 秒、720P、1 个 = 225 / 450（折后/划线原价）；
 *   时长线性（每秒 45/90，6 秒 = 270/540）；1080P 超分 6 秒 = 510 单值无划线价。
 * 未测/待校准：数量 3 张精确值（按线性推 120）、其余比例档成本、
 * 极速/专业档其它清晰度单价、视频数量倍增与 480P/音频/其它模型单价、
 * 1080P 按秒线性（仅 6 秒一个实测点）、余额不足提示。未测组合直接抛错，
 * 不编造单价；视频数量倍增为推测补全。
 */

export type ImageModelTier = 'standard' | 'fast' | 'pro';
export type ImageClarity = '1K' | '2K' | '4K';
export type AspectRatio =
  | '1:1' | '3:4' | '4:3' | '9:16' | '16:9'
  | '2:3' | '3:2' | '21:9' | '9:21' | 'auto';
export type VideoQuality = '480P' | '720P' | '1080P-upscale';

/** 实测单价表（积分/张）；缺项 = 未实测，不估算。 */
const IMAGE_UNIT_POINTS: Record<ImageModelTier, Partial<Record<ImageClarity, number>>> = {
  standard: { '1K': 40, '2K': 60, '4K': 90 },
  fast: { '1K': 25 },
  pro: { '2K': 80 },
};

/** 切换模型时带入的清晰度：专业档自动 2K，其余保留当前档（实测）。 */
export function clarityAfterModelSwitch(
  to: ImageModelTier,
  current: ImageClarity,
): ImageClarity {
  return to === 'pro' ? '2K' : current;
}

export interface ImageCostParams {
  readonly tier: ImageModelTier;
  readonly clarity: ImageClarity;
  readonly ratio: AspectRatio;
  readonly count: number;
}

export const IMAGE_DEFAULTS: ImageCostParams = {
  tier: 'standard', clarity: '1K', ratio: '9:16', count: 4,
};

export type CostQuote =
  | { readonly state: 'ready'; readonly points: number; readonly listPoints: number | null }
  | { readonly state: 'recalculating' };

const ready = (points: number, listPoints: number | null = null): CostQuote =>
  ({ state: 'ready', points, listPoints });

function checkCount(count: number): void {
  if (!Number.isInteger(count) || count < 1 || count > 4) {
    throw new Error('count must be an integer in 1..4');
  }
}

/** 图片成本 = 单价（档位×清晰度）× 数量；比例不参与（实测）。 */
export function estimateImageCost(params: ImageCostParams): CostQuote {
  checkCount(params.count);
  const unit = IMAGE_UNIT_POINTS[params.tier][params.clarity];
  if (unit === undefined) {
    throw new Error(`unmeasured image unit price: ${params.tier}/${params.clarity}`);
  }
  return ready(unit * params.count);
}

export interface VideoCostParams {
  readonly quality: VideoQuality;
  readonly seconds: number;
  readonly count: number;
}

export const VIDEO_DEFAULTS: VideoCostParams = { quality: '720P', seconds: 5, count: 1 };

/** 实测每秒单价；720P 为折后/原价双价，1080P 超分单值。480P 未测。 */
const VIDEO_PER_SECOND: Partial<Record<VideoQuality, { points: number; listPoints: number | null }>> = {
  '720P': { points: 45, listPoints: 90 },
  '1080P-upscale': { points: 85, listPoints: null },
};

/** 视频成本 = 每秒单价 × 时长 × 数量（数量倍增为推测，见文件头）。 */
export function estimateVideoCost(params: VideoCostParams): CostQuote {
  checkCount(params.count);
  if (!Number.isInteger(params.seconds) || params.seconds < 1) {
    throw new Error('seconds must be a positive integer');
  }
  const perSecond = VIDEO_PER_SECOND[params.quality];
  if (perSecond === undefined) {
    throw new Error(`unmeasured video unit price: ${params.quality}`);
  }
  return ready(
    perSecond.points * params.seconds * params.count,
    perSecond.listPoints === null
      ? null
      : perSecond.listPoints * params.seconds * params.count,
  );
}

/** 参数变更后先进入重算占位，呈现层据此显示「-」，新报价到达后 settle。 */
export class CostPanel {
  private quote: CostQuote;

  constructor(initial: CostQuote) {
    this.quote = initial;
  }

  get current(): CostQuote {
    return this.quote;
  }

  /** 改数量/模型/清晰度/时长时调用：短暂显示「-」（实测约 1 秒内恢复）。 */
  beginRecalculation(): CostQuote {
    this.quote = { state: 'recalculating' };
    return this.quote;
  }

  settle(next: CostQuote): CostQuote {
    if (next.state !== 'ready') throw new Error('settle needs a ready quote');
    this.quote = next;
    return this.quote;
  }
}

/** 成本文案：重算中「-」；双价「225 / 450」（原价划线由呈现层做）。 */
export function formatCost(quote: CostQuote): string {
  if (quote.state === 'recalculating') return '-';
  return quote.listPoints === null
    ? String(quote.points)
    : `${quote.points} / ${quote.listPoints}`;
}

/** 生成可用性只看提示词是否非空，与成本数值无关（实测）。 */
export function canGenerate(prompt: string): boolean {
  return prompt.trim().length > 0;
}

export const EMPTY_PROMPT_HINT = '请先填写提示词';
