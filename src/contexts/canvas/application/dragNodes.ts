import {
  DragSession, canGrabNode,
  type CanvasNode, type CanvasRepository, type Connection, type DragViewState,
  type GrabRegion, type MoveHistoryEntry, type NodeId, type Position,
} from '../domain/index.ts';

/**
 * 节点拖动用例（application 层）：编排 domain 的 DragSession 与仓储/历史端口，
 * 不碰 React/UI 与具体存储。依赖 domain 切片 #1（已合并），本 PR 只加 application 层，
 * infrastructure 历史适配器与 presentation 接线为后续 stacked 切片。
 *
 * 实测语义（2027-01-01 原站只读实测，见 domain/drag.ts）：
 * - 只有卡体可抓，标题/按钮/输入框/端口/空白不误拖；
 * - 未选中节点直接拖即移动并选中；多选中拖一整组、保持组选中；
 * - 一次完整拖动 = 一步撤销；未过阈值的点击不写历史；
 * - 拖中面板/工具条隐藏由 domain 视图状态给出，本层只透传。
 * 推测补全（不冒充实测）：cancel 不落盘不写历史（原站拖中 Esc 未测）。
 */

/** 历史端口：一步撤销/重做。实现归 infrastructure，本层只依赖接口。 */
export interface DragHistoryPort {
  push(entry: MoveHistoryEntry): void;
  undo(): MoveHistoryEntry | null;
  redo(): MoveHistoryEntry | null;
}

export interface BeginDragInput {
  readonly projectId: string;
  readonly nodeIds: readonly NodeId[];
  readonly pointer: Position;
  readonly grabRegion: GrabRegion;
  readonly selectedIds: readonly NodeId[];
  readonly zoom?: number;
}

export interface DragOutcome {
  readonly state: DragViewState;
  /** 未过阈值的点击为 null（无历史步）。 */
  readonly entry: MoveHistoryEntry | null;
}

const applyPositions = (
  nodes: readonly CanvasNode[],
  positions: ReadonlyMap<NodeId, Position>,
  selectedIds?: readonly NodeId[],
): CanvasNode[] => nodes.map((node) => {
  const position = positions.get(node.id);
  const selected = selectedIds ? selectedIds.includes(node.id) : node.selected;
  return position || selected !== node.selected
    ? { ...node, position: position ?? node.position, selected }
    : node;
});

const requireNodes = (nodes: readonly CanvasNode[], ids: readonly NodeId[]): void => {
  const known = new Set(nodes.map((n) => n.id));
  for (const id of ids) if (!known.has(id)) throw new Error(`unknown node ${id}`);
};

export class DragNodesUseCase {
  private session: DragSession | null = null;
  private projectId: string | null = null;
  private snapshot: { nodes: CanvasNode[]; connections: Connection[] } | null = null;
  private effectiveSelection: readonly NodeId[] = [];

  private readonly repository: CanvasRepository;
  private readonly history: DragHistoryPort;

  constructor(repository: CanvasRepository, history: DragHistoryPort) {
    this.repository = repository;
    this.history = history;
  }

  /** 返回 null 表示抓取区不抓节点（标题/按钮/输入框/端口/空白），呈现层照常处理该控件。 */
  async begin(input: BeginDragInput): Promise<DragViewState | null> {
    if (this.session) throw new Error('drag already in progress');
    if (!canGrabNode(input.grabRegion)) return null;
    const { nodes, connections } = await this.repository.load(input.projectId);
    requireNodes(nodes, input.nodeIds);
    // 未选中直接拖即选中被拖组；已在多选组内则保持整组选中。
    this.effectiveSelection = input.nodeIds.every((id) => input.selectedIds.includes(id))
      ? input.selectedIds
      : input.nodeIds;
    this.session = new DragSession(
      input.nodeIds,
      input.pointer,
      new Map(nodes.filter((n) => input.nodeIds.includes(n.id)).map((n) => [n.id, n.position])),
      this.effectiveSelection,
      nodes.map((n) => n.id),
      input.zoom ?? 1,
    );
    this.projectId = input.projectId;
    this.snapshot = { nodes, connections };
    return this.session.state;
  }

  move(pointer: Position, otherTopEdges: readonly number[] = []): DragViewState {
    if (!this.session) throw new Error('no drag in progress');
    return this.session.move(pointer, otherTopEdges);
  }

  /** 松手落盘一次：位置 + 选中态；起拖过才写一步历史，点击只落选中态。 */
  async release(): Promise<DragOutcome> {
    const session = this.takeSession();
    const entry = session.release();
    const { nodes, connections } = this.snapshot!;
    await this.repository.save(
      this.projectId!,
      applyPositions(nodes, session.state.positions, this.effectiveSelection),
      connections,
    );
    if (entry) this.history.push(entry);
    return { state: session.state, entry };
  }

  /** 推测补全：取消不落盘、不写历史，恢复原位（见文件头注）。 */
  cancel(): DragViewState {
    return this.takeSession().cancel();
  }

  /** 一步撤销：把 entry.from 写回仓储；无可撤销返回 null。 */
  async undo(projectId: string): Promise<MoveHistoryEntry | null> {
    return this.replay(projectId, 'undo');
  }

  async redo(projectId: string): Promise<MoveHistoryEntry | null> {
    return this.replay(projectId, 'redo');
  }

  private async replay(projectId: string, direction: 'undo' | 'redo'): Promise<MoveHistoryEntry | null> {
    if (this.session) throw new Error('cannot undo/redo during drag');
    const { nodes, connections } = await this.repository.load(projectId);
    const entry = direction === 'undo' ? this.history.undo() : this.history.redo();
    if (!entry) return null;
    requireNodes(nodes, entry.ids);
    await this.repository.save(
      projectId,
      applyPositions(nodes, direction === 'undo' ? entry.from : entry.to, entry.ids),
      connections,
    );
    return entry;
  }

  private takeSession(): DragSession {
    if (!this.session) throw new Error('no drag in progress');
    const session = this.session;
    this.session = null;
    return session;
  }
}
