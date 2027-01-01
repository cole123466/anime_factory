import {
  WORKSHOP_SEARCH_EMPTY, assertWorkshopCatalog, recordToolUse, searchWorkshop,
  type ToolActivation, type WorkshopEvent, type WorkshopRepository,
  type WorkshopSection, type WorkshopTool,
} from '../domain/index.ts';

/**
 * 创作工坊浏览/激活用例（application 层）：编排 domain 目录规则与
 * 仓储端口，不碰 React/UI 与具体存储。依赖 domain 切片 #13（已合并），
 * 本 PR 只加 application 层，infrastructure 适配器与 presentation
 * 接线为后续 stacked 切片。
 *
 * 实测行为（2027-01-01 05:59 原站只读实测，见 domain/catalog.ts）：
 * - 面板左侧浮动覆盖画布，关闭三方式：入口 toggle / Esc / ×。
 * - 搜索实时过滤保留分组，× 清空，空态「没有匹配的功能」，无分类 tab。
 * - 最近使用动态置顶；点击去向仅两项实测：配色开居中弹窗（Esc 直回
 *   画布、不恢复工坊、不落节点），视频超分进选节点模式（蓝色胶囊
 *   提示、Esc 取消）。其余 28 项去向未测，本层以 'unmeasured' 透出，
 *   不编造去向、不落节点。
 * 推测/工程补全（不冒充实测）：激活即记入最近使用（时机未测）、
 * 最近使用不设上限（上限未测）、搜索保留最近使用分区内命中
 * （domain 已按此实现，待校准）、未测工具激活不改变面板开关状态。
 */

/** 面板所处模式：关闭 / 工具列表 / 居中弹窗 / 选节点。 */
export type WorkshopMode = 'closed' | 'list' | 'modal' | 'select-node';

/** 呈现层消费的工坊视图：模式/分区/搜索/空态一次给出。 */
export interface WorkshopView {
  readonly mode: WorkshopMode;
  /** mode 为 modal/select-node 时当前工具，否则 null。 */
  readonly activeTool: WorkshopTool | null;
  readonly keyword: string;
  /** 搜索过滤后的分区（最近使用置顶 + 三组）；无命中为空数组。 */
  readonly sections: readonly WorkshopSection[];
  /** 无命中时的实测空态文案；有命中为 null。 */
  readonly emptyCopy: string | null;
  readonly recentIds: readonly string[];
}

export interface ActivationResult {
  readonly tool: WorkshopTool;
  readonly activation: ToolActivation;
  readonly view: WorkshopView;
}

export class BrowseWorkshopUseCase {
  private readonly repository: WorkshopRepository;
  private tools: WorkshopTool[] = [];
  private recentIds: string[] = [];
  private keyword = '';
  private mode: WorkshopMode = 'closed';
  private activeToolId: string | null = null;
  private listeners: ((event: WorkshopEvent) => void)[] = [];

  constructor(repository: WorkshopRepository) {
    this.repository = repository;
  }

  onEvent(listener: (event: WorkshopEvent) => void): void {
    this.listeners.push(listener);
  }

  /** 首次打开/刷新：拉目录与最近使用并校验结构，坏数据抛错不静默吞。 */
  async load(): Promise<WorkshopView> {
    const [tools, recentIds] = await Promise.all([
      this.repository.listTools(),
      this.repository.listRecentIds(),
    ]);
    assertWorkshopCatalog(tools);
    this.tools = tools;
    this.recentIds = [...recentIds];
    return this.view();
  }

  /** 入口 toggle（实测关闭方式之一）：关闭↔列表；弹窗/选节点中不 toggle。 */
  togglePanel(): WorkshopView {
    if (this.mode === 'closed') this.mode = 'list';
    else if (this.mode === 'list') this.mode = 'closed';
    return this.view();
  }

  /** × 关闭（实测）：任意模式直回关闭，清空当前工具。 */
  closePanel(): WorkshopView {
    this.mode = 'closed';
    this.activeToolId = null;
    return this.view();
  }

  /**
   * Esc 分层（实测）：列表→关闭；弹窗→直回画布不恢复工坊；
   * 选节点→取消回列表（取消后是否恢复工坊未测，工程补全待校准）。
   */
  escape(): WorkshopView {
    if (this.mode === 'modal') return this.closePanel();
    if (this.mode === 'select-node') {
      this.mode = 'list';
      this.activeToolId = null;
      return this.view();
    }
    if (this.mode === 'list') this.mode = 'closed';
    return this.view();
  }

  /** 搜索实时过滤保留分组（实测）；空关键词恢复全部分区。 */
  search(keyword: string): WorkshopView {
    this.keyword = keyword;
    return this.view();
  }

  /** 搜索框 × 清空（实测）。 */
  clearSearch(): WorkshopView {
    this.keyword = '';
    return this.view();
  }

  /**
   * 点击工具：记入最近使用置顶（推测时机）并发 ToolActivated。
   * modal→居中弹窗、select-node→选节点模式（实测两项）；
   * unmeasured 只透出去向、面板保持列表，不编造后续界面。
   */
  activate(toolId: string): ActivationResult {
    const tool = this.tools.find((t) => t.id === toolId);
    if (!tool) throw new Error(`unknown workshop tool: ${toolId}`);
    this.recentIds = recordToolUse(this.recentIds, toolId);
    if (tool.activation === 'modal') {
      this.mode = 'modal';
      this.activeToolId = toolId;
    } else if (tool.activation === 'select-node') {
      this.mode = 'select-node';
      this.activeToolId = toolId;
    }
    for (const listener of this.listeners) {
      listener({ type: 'ToolActivated', toolId, activation: tool.activation });
    }
    return { tool, activation: tool.activation, view: this.view() };
  }

  /**
   * 选节点模式选中目标节点：发 ToolApplied 并回关闭。
   * 选中真实素材后的参数面板未测，本层不发明参数结构。
   */
  applyToNode(nodeId: string): WorkshopView {
    if (this.mode !== 'select-node' || !this.activeToolId) {
      throw new Error('applyToNode requires select-node mode');
    }
    const toolId = this.activeToolId;
    this.closePanel();
    for (const listener of this.listeners) {
      listener({ type: 'ToolApplied', toolId, nodeId });
    }
    return this.view();
  }

  view(): WorkshopView {
    const sections = searchWorkshop(this.tools, this.recentIds, this.keyword);
    return {
      mode: this.mode,
      activeTool: this.tools.find((t) => t.id === this.activeToolId) ?? null,
      keyword: this.keyword,
      sections,
      emptyCopy: sections.length === 0 ? WORKSHOP_SEARCH_EMPTY : null,
      recentIds: [...this.recentIds],
    };
  }
}
