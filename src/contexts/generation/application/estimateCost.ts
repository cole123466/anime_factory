import {
  CostPanel, EMPTY_PROMPT_HINT, canGenerate, clarityAfterModelSwitch, formatCost,
  type CostQuote, type ImageCostParams, type ImageModelTier, type VideoCostParams,
} from '../domain/index.ts';

/**
 * 生成成本估算用例（application 层）：编排 domain 的 CostPanel 与估算端口，
 * 不碰 React/UI 与具体存储。依赖 domain 切片 #5（已合并），本 PR 只加
 * application 层，infrastructure 估算适配器与 presentation 接线为后续
 * stacked 切片。
 *
 * 实测语义（2027-01-01 原站只读实测，见 domain/cost.ts）：
 * - 改数量/模型/清晰度/时长后成本先短暂显示「-」重算占位，约 1 秒内
 *   落定新数值；个别切换同帧出值。本层据此先同步返回重算视图，
 *   再异步 settle，呈现层不等估算完成才刷新。
 * - 切换模型档位带入/保留清晰度（专业档自动 2K，切回保留 2K）。
 * - 空提示词成本照常显示数值，只禁用生成并提示「请先填写提示词」；
 *   改提示词本身不触发成本重算。
 * 推测/工程补全（不冒充实测）：快速连续改参时旧估算结果不得覆盖新参数
 * 的报价（序号守卫）；未实测单价组合估算抛错时保留「-」并透出 error，
 * 原站对该组合的真实表现未测，不得编造数值。
 */

/** 估算端口：实现归 infrastructure（本地单价表/远程报价），本层只依赖接口。 */
export interface CostEstimatorPort {
  estimateImage(params: ImageCostParams): Promise<CostQuote>;
  estimateVideo(params: VideoCostParams): Promise<CostQuote>;
}

/** 呈现层消费的成本视图：报价 + 文案 + 生成可用性，一次给出不拆开拼。 */
export interface CostView {
  readonly quote: CostQuote;
  /** 闪电图标旁的数字文案：「160」「225 / 450」或重算中「-」。 */
  readonly label: string;
  readonly canGenerate: boolean;
  /** 生成禁用原因；可生成时为 null。 */
  readonly hint: string | null;
  /** 估算失败原因（如未实测单价组合）；正常为 null。 */
  readonly error: string | null;
}

export interface CostChange {
  /** 同步可得的重算视图（label 为「-」），呈现层立即渲染。 */
  readonly pending: CostView;
  /** 估算落定后的视图；已被更新参数取代时 resolve 为当前视图，不覆盖。 */
  readonly settled: Promise<CostView>;
}

export class EstimateGenerationCostUseCase {
  private readonly estimator: CostEstimatorPort;
  private readonly panel: CostPanel;
  private prompt = '';
  private error: string | null = null;
  private sequence = 0;

  constructor(estimator: CostEstimatorPort, initial: CostQuote) {
    this.estimator = estimator;
    this.panel = new CostPanel(initial);
  }

  current(): CostView {
    return this.view();
  }

  /** 改提示词只影响生成可用性，成本数值不动、不重算（实测）。 */
  setPrompt(prompt: string): CostView {
    this.prompt = prompt;
    return this.view();
  }

  changeImageParams(params: ImageCostParams): CostChange {
    return this.change(() => this.estimator.estimateImage(params));
  }

  changeVideoParams(params: VideoCostParams): CostChange {
    return this.change(() => this.estimator.estimateVideo(params));
  }

  /** 切模型档位：先按实测规则带入/保留清晰度，再走参数变更重算。 */
  switchImageTier(tier: ImageModelTier, current: ImageCostParams): CostChange {
    return this.changeImageParams({
      ...current,
      tier,
      clarity: clarityAfterModelSwitch(tier, current.clarity),
    });
  }

  private change(estimate: () => Promise<CostQuote>): CostChange {
    const mine = ++this.sequence;
    this.error = null;
    this.panel.beginRecalculation();
    const pending = this.view();
    const settled = estimate().then(
      (quote) => {
        if (mine === this.sequence) {
          this.panel.settle(quote);
          this.error = null;
        }
        return this.view();
      },
      (cause: unknown) => {
        if (mine === this.sequence) {
          // 未实测组合不编造单价：保持「-」占位并透出原因待校准。
          this.error = cause instanceof Error ? cause.message : String(cause);
        }
        return this.view();
      },
    );
    return { pending, settled };
  }

  private view(): CostView {
    const quote = this.panel.current;
    const allowed = canGenerate(this.prompt);
    return {
      quote,
      label: formatCost(quote),
      canGenerate: allowed,
      hint: allowed ? null : EMPTY_PROMPT_HINT,
      error: this.error,
    };
  }
}
