'use client';
import { useMemo, useRef, useState } from 'react';
import { Icon } from '@/shared/icons/Icon';
import { DragNodesUseCase } from '../application';
import type { CanvasNode, Connection, DragViewState, GrabRegion, NodeId } from '../domain';
import { InMemoryCanvasRepository, InMemoryDragHistory } from '../infrastructure';
import { NODE_SIZE, toCanvasView } from './dragViewModel';

/**
 * canvas presentation 接线（stacked #4）：组件只调用 DragNodesUseCase 并渲染
 * dragViewModel，不内嵌拖动规则。装配内存适配器（#3）作本地演示存储。
 * 实测语义见 domain/drag.ts：卡体可抓/标题与控件不误拖、拖中面板与工具条隐藏、
 * 松手下方居中重现、连线贝塞尔跟随、顶边吸附虚线、一次拖动一步撤销、箭头光标。
 */
const PROJECT_ID = 'demo';
const seedNodes: CanvasNode[] = [
  { id: 'text-1' as NodeId, kind: 'text', title: '文本 1', position: { x: 48, y: 56 }, selected: true },
  { id: 'image-1' as NodeId, kind: 'image', title: '图片 1', position: { x: 400, y: 56 }, selected: false },
];
const seedWires: Connection[] = [
  { id: 'wire-1', from: 'text-1' as NodeId, to: 'image-1' as NodeId, referencing: true },
];

export function CanvasDemo() {
  const wiring = useMemo(() => {
    const repository = new InMemoryCanvasRepository({ [PROJECT_ID]: { nodes: seedNodes, connections: seedWires } });
    const history = new InMemoryDragHistory();
    return { repository, history, drag: new DragNodesUseCase(repository, history) };
  }, []);
  const [nodes, setNodes] = useState<readonly CanvasNode[]>(seedNodes);
  const [dragState, setDragState] = useState<DragViewState | null>(null);
  const [, setHistoryTick] = useState(0);
  const activePointer = useRef<number | null>(null);
  const queuedMove = useRef<{ x: number; y: number } | null>(null);
  const view = toCanvasView(nodes, seedWires, dragState);

  const refresh = async () => {
    setNodes((await wiring.repository.load(PROJECT_ID)).nodes);
    setHistoryTick((t) => t + 1);
  };
  const otherTopEdges = (id: NodeId) => nodes.filter((n) => n.id !== id).map((n) => n.position.y);

  const onPointerDown = (nodeId: NodeId) => async (e: React.PointerEvent) => {
    const region = ((e.target as HTMLElement).closest('[data-grab]')?.getAttribute('data-grab') ?? 'card-body') as GrabRegion;
    const state = await wiring.drag.begin({
      projectId: PROJECT_ID, nodeIds: [nodeId],
      pointer: { x: e.clientX, y: e.clientY }, grabRegion: region,
      selectedIds: nodes.filter((n) => n.selected).map((n) => n.id),
    });
    if (!state) return; // 标题/按钮/输入框/端口不误拖，控件照常工作
    activePointer.current = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragState(state);
    if (queuedMove.current) {
      setDragState(wiring.drag.move(queuedMove.current, otherTopEdges(nodeId)));
      queuedMove.current = null;
    }
  };
  const onPointerMove = (nodeId: NodeId) => (e: React.PointerEvent) => {
    if (activePointer.current === null) { queuedMove.current = { x: e.clientX, y: e.clientY }; return; }
    if (e.pointerId !== activePointer.current) return;
    setDragState(wiring.drag.move({ x: e.clientX, y: e.clientY }, otherTopEdges(nodeId)));
  };
  const onPointerUp = async (e: React.PointerEvent) => {
    if (e.pointerId !== activePointer.current) return;
    activePointer.current = null;
    setDragState((await wiring.drag.release()).state);
    await refresh();
  };
  const replay = (direction: 'undo' | 'redo') => async () => {
    await wiring.drag[direction](PROJECT_ID);
    setDragState(null);
    await refresh();
  };
  const historyButton = (direction: 'undo' | 'redo', label: string, enabled: boolean) => (
    <button type="button" aria-label={label} disabled={!enabled} onClick={replay(direction)}
      style={{ opacity: enabled ? 1 : 0.35, display: 'flex', alignItems: 'center', gap: 4 }}>
      <Icon name={direction === 'undo' ? 'history' : 'swap'} size={15} />{label}
    </button>
  );

  return (
    <section aria-label="画布拖动示例" style={{ position: 'relative', height: 340, border: '1px solid var(--border)', borderRadius: 16, overflow: 'hidden', cursor: view.cursor, backgroundImage: 'radial-gradient(circle,#2c2c30 1px,transparent 1px)', backgroundSize: '24px 24px' }}>
      <div style={{ position: 'absolute', right: 12, top: 12, display: 'flex', gap: 8, zIndex: 10 }}>
        {historyButton('undo', '撤销', wiring.history.canUndo)}
        {historyButton('redo', '重做', wiring.history.canRedo)}
      </div>
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-hidden>
        {view.wires.map((wire) => (
          <path key={wire.id} d={wire.path} fill="none" stroke={wire.referencing ? '#8ab4ff' : '#555'} strokeWidth={1.5} />
        ))}
        {view.snapGuideY !== null && (
          <line x1={0} x2="100%" y1={view.snapGuideY} y2={view.snapGuideY} stroke="#fff" strokeDasharray="5 5" strokeWidth={1} />
        )}
      </svg>
      {view.nodes.map((node) => (
        <div key={node.id} role="button" aria-label={`${node.title}节点`} data-selected={node.selected}
          onPointerDown={onPointerDown(node.id)} onPointerMove={onPointerMove(node.id)} onPointerUp={onPointerUp}
          style={{ position: 'absolute', left: node.position.x, top: node.position.y, width: NODE_SIZE.width, height: NODE_SIZE.height, zIndex: node.zIndex, background: 'var(--surface)', border: node.selected ? '1.5px solid #fff' : '1px solid var(--border)', borderRadius: 14, padding: '10px 14px', boxSizing: 'border-box', cursor: 'default', userSelect: 'none', touchAction: 'none' }}>
          <div data-grab="title-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{node.title}</span>
            <button type="button" data-grab="button" aria-label="编辑节点" style={{ display: 'grid', placeItems: 'center' }}>
              <Icon name="pencil" size={15} />
            </button>
          </div>
          <p style={{ color: 'var(--muted)', fontSize: 13, margin: '10px 0 2px' }}>
            {node.dragging ? '拖动中' : node.kind === 'text' ? '双击编辑文本…（拖卡体试试）' : '等待生成素材'}
          </p>
          <span data-grab="port" aria-hidden style={{ position: 'absolute', left: -12, top: '50%', transform: 'translateY(-50%)', width: 24, height: 24, borderRadius: '50%', background: '#26262b', border: '1px solid var(--border)', display: 'grid', placeItems: 'center' }}>
            <Icon name="plus" size={13} />
          </span>
        </div>
      ))}
      {view.toolbarVisible && view.panelAnchor && (
        <div aria-label="节点工具条" style={{ position: 'absolute', left: view.panelAnchor.x, top: view.panelAnchor.y - NODE_SIZE.height - 52, transform: 'translateX(-50%)', display: 'flex', gap: 6, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 999, padding: '5px 10px', zIndex: 9 }}>
          <Icon name="swap" size={15} /><Icon name="bundle" size={15} /><Icon name="settings" size={15} />
        </div>
      )}
      {view.panelVisible && view.panelAnchor && (
        <div aria-label="参数面板" style={{ position: 'absolute', left: view.panelAnchor.x, top: view.panelAnchor.y, transform: 'translateX(-50%)', width: 420, maxWidth: '92%', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 12, zIndex: 9, boxSizing: 'border-box' }}>
          <input data-grab="input" aria-label="提示词" placeholder="描述你想生成的内容…" style={{ width: '100%', boxSizing: 'border-box', background: 'transparent', border: 'none', outline: 'none', color: 'inherit' }} />
        </div>
      )}
    </section>
  );
}
