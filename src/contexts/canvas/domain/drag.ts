import type { NodeId, Position } from './index.ts';

/**
 * 节点拖动领域规则（纯 TS，无 React/Next 依赖）。
 *
 * 实测来源：2027-01-01 两轮原站只读实测（空白项目空节点）。
 * - 阈值约 2–3 屏幕 px 起拖，不扣阈值距离，屏幕 1:1 跟手，无惯性/回弹。
 * - 卡体可抓，标题栏不可抓，按钮/输入框不误拖；光标普通箭头，无手形。
 * - 拖中参数面板与工具条隐藏，松手在新位置下方居中重现；保持选中；被拖置顶。
 * - 连线贝塞尔实时跟随（端点贴端口）；顶边约 3px 吸附白色虚线，约 6px 消失。
 * - 边缘无自动平移；一次拖动一步撤销；多选整组等量移动；小地图实时同步（呈现层）。
 * 未测/待校准：拖中 Esc/右键/滚轮、Shift 点选、中心/左右对齐线、网格吸附、
 * 真实图片区/滑杆抓取、完成媒体节点；空白拖是否框选两轮观察冲突，本切片按最新
 * 一轮「空白拖不框选」建模，待复核。cancel() 为推测补全，不冒充实测。
 */
export const DRAG_THRESHOLD_PX = 3;
export const SNAP_ENGAGE_PX = 3;
export const SNAP_GUIDE_VISIBLE_PX = 6;

export type GrabRegion = 'card-body' | 'title-bar' | 'button' | 'input' | 'port' | 'blank';

/** 只有卡体抓取节点；端口拖连线，空白拖不框选（见上待校准注）。 */
export const canGrabNode = (region: GrabRegion): boolean => region === 'card-body';
export const blankDragBoxSelects = (): boolean => false;
/** 实测光标恒为普通箭头，不用 grab/grabbing。 */
export const dragCursor = (): 'default' => 'default';
/** 实测边缘无自动平移，速度恒为 0。 */
export const edgeAutoPanVelocity = (): Position => ({ x: 0, y: 0 });

export interface NodeSize { readonly width: number; readonly height: number }
export interface SnapGuide { readonly axis: 'top'; readonly atY: number; readonly snapped: boolean }
export interface MoveHistoryEntry {
  readonly type: 'move';
  readonly ids: readonly NodeId[];
  readonly from: ReadonlyMap<NodeId, Position>;
  readonly to: ReadonlyMap<NodeId, Position>;
}
export type DragEvent =
  | { type: 'NodeDragStarted'; ids: readonly NodeId[] }
  | { type: 'NodeDragMoved'; ids: readonly NodeId[]; delta: Position }
  | { type: 'NodeDragEnded'; entry: MoveHistoryEntry }
  | { type: 'NodeDragCancelled'; ids: readonly NodeId[] };

export interface DragViewState {
  readonly phase: 'pending' | 'dragging' | 'released' | 'cancelled';
  readonly positions: ReadonlyMap<NodeId, Position>;
  readonly selectedIds: readonly NodeId[];
  readonly panelVisible: boolean;
  readonly toolbarVisible: boolean;
  /** 松手后面板在节点下方居中重现；拖中为 null。 */
  readonly panelPlacement: 'below-center' | null;
  readonly snapGuide: SnapGuide | null;
  readonly zOrder: readonly NodeId[];
}

const finite = (p: Position, name: string): void => {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) throw new Error(`${name} must be finite`);
};

/** 连线端点贴端口：随节点位置同帧重算，呈现层据此画贝塞尔。 */
export function portEndpoint(position: Position, size: NodeSize, side: 'left' | 'right'): Position {
  return { x: position.x + (side === 'right' ? size.width : 0), y: position.y + size.height / 2 };
}

export class DragSession {
  readonly events: DragEvent[] = [];
  private phase: DragViewState['phase'] = 'pending';
  private positions: Map<NodeId, Position>;
  private snapGuide: SnapGuide | null = null;

  private readonly ids: readonly NodeId[];
  private readonly startPointer: Position;
  private readonly origins: ReadonlyMap<NodeId, Position>;
  private readonly selectedIds: readonly NodeId[];
  private readonly zOrder: readonly NodeId[];
  private readonly zoom: number;

  constructor(
    ids: readonly NodeId[],
    startPointer: Position,
    origins: ReadonlyMap<NodeId, Position>,
    selectedIds: readonly NodeId[],
    zOrder: readonly NodeId[],
    zoom = 1,
  ) {
    this.ids = ids; this.startPointer = startPointer; this.origins = origins;
    this.selectedIds = selectedIds; this.zOrder = zOrder; this.zoom = zoom;
    if (ids.length === 0) throw new Error('drag needs at least one node');
    if (new Set(ids).size !== ids.length) throw new Error('duplicate node in drag');
    if (!(zoom > 0) || !Number.isFinite(zoom)) throw new Error('zoom must be positive');
    finite(startPointer, 'startPointer');
    for (const id of ids) {
      const origin = origins.get(id);
      if (!origin) throw new Error(`missing origin for ${id}`);
      finite(origin, 'origin');
    }
    this.positions = new Map(ids.map((id) => [id, origins.get(id)!]));
  }

  get state(): DragViewState {
    const dragging = this.phase === 'dragging';
    return {
      phase: this.phase,
      positions: new Map(this.positions),
      selectedIds: this.selectedIds,
      panelVisible: !dragging && this.phase !== 'cancelled',
      toolbarVisible: !dragging && this.phase !== 'cancelled',
      panelPlacement: dragging || this.phase === 'cancelled' ? null : 'below-center',
      snapGuide: this.snapGuide,
      zOrder: dragging || this.phase === 'released' ? bringToFront(this.zOrder, this.ids) : this.zOrder,
    };
  }

  /** otherTopEdges：其它节点顶边 y（世界坐标），用于顶边吸附虚线。 */
  move(pointer: Position, otherTopEdges: readonly number[] = []): DragViewState {
    if (this.phase === 'released' || this.phase === 'cancelled') throw new Error('drag already finished');
    finite(pointer, 'pointer');
    const screenDelta = { x: pointer.x - this.startPointer.x, y: pointer.y - this.startPointer.y };
    if (this.phase === 'pending') {
      if (Math.hypot(screenDelta.x, screenDelta.y) < DRAG_THRESHOLD_PX) return this.state;
      this.phase = 'dragging';
      this.events.push({ type: 'NodeDragStarted', ids: this.ids });
    }
    // 屏幕 1:1：世界位移 = 屏幕位移 / zoom，不扣阈值、无缓动。
    let delta = { x: screenDelta.x / this.zoom, y: screenDelta.y / this.zoom };
    this.snapGuide = null;
    const leadOrigin = this.origins.get(this.ids[0])!;
    for (const topY of otherTopEdges) {
      const gapPx = Math.abs((leadOrigin.y + delta.y - topY) * this.zoom);
      if (gapPx <= SNAP_GUIDE_VISIBLE_PX) {
        const snapped = gapPx <= SNAP_ENGAGE_PX;
        this.snapGuide = { axis: 'top', atY: topY, snapped };
        if (snapped) delta = { ...delta, y: topY - leadOrigin.y };
        break;
      }
    }
    this.positions = new Map(this.ids.map((id) => {
      const o = this.origins.get(id)!;
      return [id, { x: o.x + delta.x, y: o.y + delta.y }];
    }));
    this.events.push({ type: 'NodeDragMoved', ids: this.ids, delta });
    return this.state;
  }

  /** 松手：未起拖是点击（无历史）；起拖后无论移动多少次只产出一步撤销。 */
  release(): MoveHistoryEntry | null {
    if (this.phase === 'released' || this.phase === 'cancelled') throw new Error('drag already finished');
    if (this.phase === 'pending') { this.phase = 'released'; return null; }
    this.phase = 'released';
    this.snapGuide = null;
    const entry: MoveHistoryEntry = {
      type: 'move', ids: this.ids,
      from: new Map(this.ids.map((id) => [id, this.origins.get(id)!])),
      to: new Map(this.positions),
    };
    this.events.push({ type: 'NodeDragEnded', entry });
    return entry;
  }

  /** 推测补全（原站拖中 Esc 未测）：恢复原位，不写历史。 */
  cancel(): DragViewState {
    if (this.phase === 'released' || this.phase === 'cancelled') throw new Error('drag already finished');
    this.phase = 'cancelled';
    this.snapGuide = null;
    this.positions = new Map(this.ids.map((id) => [id, this.origins.get(id)!]));
    this.events.push({ type: 'NodeDragCancelled', ids: this.ids });
    return this.state;
  }
}

export function bringToFront(zOrder: readonly NodeId[], ids: readonly NodeId[]): NodeId[] {
  const moving = new Set(ids);
  return [...zOrder.filter((id) => !moving.has(id)), ...ids];
}
