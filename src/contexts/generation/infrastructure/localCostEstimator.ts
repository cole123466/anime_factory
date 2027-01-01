import {
  estimateImageCost, estimateVideoCost,
  type CostQuote, type ImageCostParams, type VideoCostParams,
} from '../domain/index.ts';
import type { CostEstimatorPort } from '../application/index.ts';

/**
 * generation infrastructure 适配器（本地内存/模拟实现，stacked 于
 * domain #5 / application #6）：实现 application 的 CostEstimatorPort。
 *
 * 单价只来自 domain 的实测单价表（2027-01-01 原站只读实测，见
 * domain/cost.ts）：图片标准档 1K/2K/4K=40/60/90、极速档 1K=25、
 * 专业档 2K=80（单张）；视频 720P 每秒 45/90 双价、1080P 超分
 * 每秒 85 单值。未实测组合由 domain 抛错，本层原样透传为 rejected
 * Promise，绝不编造单价；application 据此保持「-」并透出 error。
 *
 * 本层只做「端口 → domain 规则」的转接与可选模拟延迟，不含定价
 * 规则本身。后续接远程报价 API 时替换本文件实现，端口不变。
 * 模拟延迟默认 0：实测「-」占位由 application 同步 pending 视图
 * 承担（约 1 秒内落定），适配器不额外拖慢真实估算；需要复现
 * 重算时序时由呈现/组合根注入 latencyMs。
 */

export interface LocalCostEstimatorOptions {
  /** 模拟估算耗时（毫秒），默认 0；负数/非有限值直接抛错。 */
  readonly latencyMs?: number;
  /** 睡眠实现注入点（测试用），默认 setTimeout。 */
  readonly sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export class LocalCostEstimator implements CostEstimatorPort {
  private readonly latencyMs: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(options: LocalCostEstimatorOptions = {}) {
    const latencyMs = options.latencyMs ?? 0;
    if (!Number.isFinite(latencyMs) || latencyMs < 0) {
      throw new Error('latencyMs must be a finite number >= 0');
    }
    this.latencyMs = latencyMs;
    this.sleep = options.sleep ?? defaultSleep;
  }

  estimateImage(params: ImageCostParams): Promise<CostQuote> {
    return this.estimate(() => estimateImageCost(params));
  }

  estimateVideo(params: VideoCostParams): Promise<CostQuote> {
    return this.estimate(() => estimateVideoCost(params));
  }

  private async estimate(compute: () => CostQuote): Promise<CostQuote> {
    // 先算后等：未实测组合立即抛错，不陪模拟延迟一起拖到最后。
    const quote = compute();
    if (this.latencyMs > 0) await this.sleep(this.latencyMs);
    return quote;
  }
}
