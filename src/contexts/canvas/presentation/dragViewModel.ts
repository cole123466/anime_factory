import {
  portEndpoint,
  type CanvasNode, type Connection, type DragViewState, type NodeId, type Position,
} from '../domain/index.ts';

/**
 * canvas presentation 视图模型（stacked 于 domain #1 / application #2 / infrastructure #3）：
 * 把 domain 节点/连线与 DragViewState 投影成组件直接渲染的数据。
 * 组件只消费本模型与 DragNodesUseCase，不内嵌拖动规则（阈值/吸附/历史都在 domain/application）。
 * 实测语义（见 domain/drag.ts）：拖中面板/工具条隐藏、松手面板在节点下方居中重现、
 * 被拖置顶、连线贝塞尔端点贴端口、顶边吸附虚线、光标普通箭头。
 */
export const NODE_SIZE = { width: 220, height: 92 } as const;

export interface NodeView {
  readonly id: NodeId;
  readonly title: string;
  readonly kind: CanvasNode['kind'];
  readonly position: Position;
  readonly selected: boolean;
  readonly zIndex: number;
  readonly dragging: boolean;
}
export interface WireView {
  readonly id: string;
  /** 贝塞尔路径：上游右缘中部直出，下游锚左端口（实测）。 */
  readonly path: string;
  readonly referencing: boolean;
}
export interface CanvasView {
  readonly nodes: readonly NodeView[];
  readonly wires: readonly WireView[];
  readonly panelVisible: boolean;
  readonly toolbarVisible: boolean;
  /** 面板锚点：选中组首节点下方居中；拖中/无选中为 null。 */
  readonly panelAnchor: Position | null;
  readonly snapGuideY: number | null;
  readonly cursor: 'default';
}

const bezier = (from: Position, to: Position): string => {
  const bend = Math.max(48, Math.abs(to.x - from.x) / 2);
  return `M ${from.x} ${from.y} C ${from.x + bend} ${from.y}, ${to.x - bend} ${to.y}, ${to.x} ${to.y}`;
};

export function toCanvasView(
  nodes: readonly CanvasNode[],
  connections: readonly Connection[],
  drag: DragViewState | null,
): CanvasView {
  const positionOf = (node: CanvasNode): Position =>
    drag?.positions.get(node.id) ?? node.position;
  const selectedIds = drag ? drag.selectedIds : nodes.filter((n) => n.selected).map((n) => n.id);
  const zOrder = drag ? drag.zOrder : nodes.map((n) => n.id);
  const draggingIds = drag?.phase === 'dragging' ? new Set(drag.positions.keys()) : new Set<NodeId>();
  const byId = new Map(nodes.map((n) => [n.id, n]));

  const nodeViews = nodes.map((node) => ({
    id: node.id,
    title: node.title,
    kind: node.kind,
    position: positionOf(node),
    selected: selectedIds.includes(node.id),
    zIndex: zOrder.indexOf(node.id) + 1,
    dragging: draggingIds.has(node.id),
  }));

  const wires = connections.flatMap((c) => {
    const from = byId.get(c.from);
    const to = byId.get(c.to);
    if (!from || !to) return [];
    return [{
      id: c.id,
      referencing: c.referencing,
      path: bezier(
        portEndpoint(positionOf(from), NODE_SIZE, 'right'),
        portEndpoint(positionOf(to), NODE_SIZE, 'left'),
      ),
    }];
  });

  const lead = selectedIds.map((id) => byId.get(id)).find(Boolean);
  const panelVisible = drag ? drag.panelVisible : Boolean(lead);
  return {
    nodes: nodeViews,
    wires,
    panelVisible,
    toolbarVisible: drag ? drag.toolbarVisible : Boolean(lead),
    panelAnchor: panelVisible && lead
      ? { x: positionOf(lead).x + NODE_SIZE.width / 2, y: positionOf(lead).y + NODE_SIZE.height + 12 }
      : null,
    snapGuideY: drag?.snapGuide ? drag.snapGuide.atY : null,
    cursor: 'default',
  };
}
