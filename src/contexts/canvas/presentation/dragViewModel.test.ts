import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DragSession, type CanvasNode, type NodeId } from '../domain/index.ts';
import { NODE_SIZE, toCanvasView } from './dragViewModel.ts';

const id = (s: string) => s as NodeId;
const nodes: CanvasNode[] = [
  { id: id('a'), kind: 'text', title: '文本 1', position: { x: 40, y: 60 }, selected: true },
  { id: id('b'), kind: 'image', title: '图片 1', position: { x: 380, y: 60 }, selected: false },
];
const wires = [{ id: 'w1', from: id('a'), to: id('b'), referencing: true }];

test('静止态：面板锚在选中节点下方居中，连线端点贴端口', () => {
  const view = toCanvasView(nodes, wires, null);
  assert.equal(view.panelVisible, true);
  assert.deepEqual(view.panelAnchor, { x: 40 + NODE_SIZE.width / 2, y: 60 + NODE_SIZE.height + 12 });
  assert.ok(view.wires[0].path.startsWith(`M ${40 + NODE_SIZE.width} ${60 + NODE_SIZE.height / 2}`));
  assert.ok(view.wires[0].path.endsWith(`${380} ${60 + NODE_SIZE.height / 2}`));
  assert.equal(view.cursor, 'default');
});

test('拖动态：面板/工具条隐藏、被拖置顶、连线跟随新位置', () => {
  const session = new DragSession([id('a')], { x: 0, y: 0 },
    new Map([[id('a'), { x: 40, y: 60 }]]), [id('a')], [id('b'), id('a')]);
  const state = session.move({ x: 30, y: 10 });
  const view = toCanvasView(nodes, wires, state);
  assert.equal(view.panelVisible, false);
  assert.equal(view.toolbarVisible, false);
  assert.equal(view.panelAnchor, null);
  const a = view.nodes.find((n) => n.id === id('a'))!;
  assert.equal(a.dragging, true);
  assert.ok(a.zIndex > view.nodes.find((n) => n.id === id('b'))!.zIndex);
  assert.ok(view.wires[0].path.startsWith(`M ${70 + NODE_SIZE.width} ${70 + NODE_SIZE.height / 2}`));
});

test('顶边吸附虚线透传，悬空连线被丢弃', () => {
  const session = new DragSession([id('a')], { x: 0, y: 0 },
    new Map([[id('a'), { x: 40, y: 60 }]]), [id('a')], [id('a'), id('b')]);
  const state = session.move({ x: 10, y: 2 }, [60]);
  const view = toCanvasView(nodes, [...wires, { id: 'x', from: id('a'), to: id('gone'), referencing: false }], state);
  assert.equal(view.snapGuideY, 60);
  assert.equal(view.wires.length, 1);
});
