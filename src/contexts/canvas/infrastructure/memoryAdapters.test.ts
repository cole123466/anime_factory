import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryCanvasRepository, InMemoryDragHistory } from './memoryAdapters.ts';
import { DragNodesUseCase } from '../application/index.ts';
import type { CanvasNode, MoveHistoryEntry, NodeId } from '../domain/index.ts';

const id = (s: string): NodeId => s as NodeId;
const node = (s: string, x: number, y: number, selected = false): CanvasNode =>
  ({ id: id(s), kind: 'text', title: s, position: { x, y }, selected });
const entry = (fromX: number, toX: number): MoveHistoryEntry => ({
  type: 'move', ids: [id('a')],
  from: new Map([[id('a'), { x: fromX, y: 0 }]]),
  to: new Map([[id('a'), { x: toX, y: 0 }]]),
});

test('history: undo/redo walk one drag step at a time, empty stacks return null', () => {
  const history = new InMemoryDragHistory();
  assert.equal(history.undo(), null);
  assert.equal(history.redo(), null);
  history.push(entry(0, 10));
  history.push(entry(10, 25));
  assert.equal(history.canUndo, true);
  assert.deepEqual(history.undo()?.from.get(id('a')), { x: 10, y: 0 });
  assert.deepEqual(history.undo()?.from.get(id('a')), { x: 0, y: 0 });
  assert.equal(history.canUndo, false);
  assert.equal(history.canRedo, true);
  assert.deepEqual(history.redo()?.to.get(id('a')), { x: 10, y: 0 });
  assert.deepEqual(history.redo()?.to.get(id('a')), { x: 25, y: 0 });
  assert.equal(history.redo(), null);
});

test('history: a new drag after undo clears the redo stack', () => {
  const history = new InMemoryDragHistory();
  history.push(entry(0, 10));
  history.undo();
  history.push(entry(0, 99));
  assert.equal(history.canRedo, false);
  assert.equal(history.redo(), null);
  assert.deepEqual(history.undo()?.to.get(id('a')), { x: 99, y: 0 });
});

test('history: limit drops the oldest steps and entries are isolated copies', () => {
  const history = new InMemoryDragHistory(2);
  const first = entry(0, 10);
  history.push(first);
  history.push(entry(10, 20));
  history.push(entry(20, 30));
  assert.equal(history.size, 2);
  // 外部篡改原 entry 不污染栈内副本。
  (first.to as Map<NodeId, { x: number; y: number }>).set(id('a'), { x: -1, y: 0 });
  assert.deepEqual(history.undo()?.to.get(id('a')), { x: 30, y: 0 });
  assert.deepEqual(history.undo()?.to.get(id('a')), { x: 20, y: 0 });
  assert.equal(history.undo(), null);
  assert.throws(() => new InMemoryDragHistory(0), /positive integer/);
});

test('repository: unknown project loads as an empty canvas; save/load round-trips isolated copies', async () => {
  const repo = new InMemoryCanvasRepository({ p1: { nodes: [node('a', 0, 0)], connections: [] } });
  assert.deepEqual(await repo.load('nope'), { nodes: [], connections: [] });
  const loaded = await repo.load('p1');
  loaded.nodes[0] = node('a', 500, 500);
  assert.deepEqual((await repo.load('p1')).nodes[0].position, { x: 0, y: 0 });
  const nodes = [node('a', 40, 10, true), node('b', 200, 0)];
  await repo.save('p1', nodes, [{ id: 'c1', from: id('a'), to: id('b'), referencing: true }]);
  nodes[0] = node('a', -9, -9);
  const again = await repo.load('p1');
  assert.deepEqual(again.nodes[0].position, { x: 40, y: 10 });
  assert.equal(again.nodes[0].selected, true);
  assert.equal(again.connections[0].referencing, true);
});

test('contract: use case + real adapters drag, undo and redo end to end', async () => {
  const repo = new InMemoryCanvasRepository({ p1: { nodes: [node('a', 0, 0)], connections: [] } });
  const history = new InMemoryDragHistory();
  const useCase = new DragNodesUseCase(repo, history);
  await useCase.begin({
    projectId: 'p1', nodeIds: [id('a')], pointer: { x: 100, y: 100 },
    grabRegion: 'card-body', selectedIds: [],
  });
  useCase.move({ x: 150, y: 120 });
  await useCase.release();
  assert.deepEqual((await repo.load('p1')).nodes[0].position, { x: 50, y: 20 });
  await useCase.undo('p1');
  assert.deepEqual((await repo.load('p1')).nodes[0].position, { x: 0, y: 0 });
  await useCase.redo('p1');
  assert.deepEqual((await repo.load('p1')).nodes[0].position, { x: 50, y: 20 });
});
