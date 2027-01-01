import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DragNodesUseCase, type DragHistoryPort } from './dragNodes.ts';
import type { CanvasNode, CanvasRepository, MoveHistoryEntry, NodeId } from '../domain/index.ts';

const id = (s: string): NodeId => s as NodeId;
const node = (s: string, x: number, y: number, selected = false): CanvasNode =>
  ({ id: id(s), kind: 'text', title: s, position: { x, y }, selected });

class FakeRepository implements CanvasRepository {
  saves = 0;
  nodes: CanvasNode[];
  constructor(nodes: CanvasNode[]) { this.nodes = nodes; }
  async load() { return { nodes: this.nodes, connections: [] }; }
  async save(_projectId: string, nodes: CanvasNode[]) { this.saves += 1; this.nodes = nodes; }
}

class FakeHistory implements DragHistoryPort {
  private done: MoveHistoryEntry[] = [];
  private undone: MoveHistoryEntry[] = [];
  push(entry: MoveHistoryEntry) { this.done.push(entry); this.undone = []; }
  undo() { const e = this.done.pop() ?? null; if (e) this.undone.push(e); return e; }
  redo() { const e = this.undone.pop() ?? null; if (e) this.done.push(e); return e; }
  get size() { return this.done.length; }
}

const setup = (nodes = [node('a', 0, 0), node('b', 200, 0)]) => {
  const repo = new FakeRepository(nodes);
  const history = new FakeHistory();
  return { repo, history, useCase: new DragNodesUseCase(repo, history) };
};
const begin = (useCase: DragNodesUseCase, over = {}) => useCase.begin({
  projectId: 'p1', nodeIds: [id('a')], pointer: { x: 100, y: 100 },
  grabRegion: 'card-body' as const, selectedIds: [], ...over,
});

test('non-card grab regions do not start a drag and touch nothing', async () => {
  const { repo, history, useCase } = setup();
  for (const grabRegion of ['title-bar', 'button', 'input', 'port', 'blank'] as const) {
    assert.equal(await begin(useCase, { grabRegion }), null);
  }
  assert.equal(repo.saves, 0);
  assert.equal(history.size, 0);
});

test('click below threshold: no history, but the node becomes selected and persists', async () => {
  const { repo, history, useCase } = setup();
  await begin(useCase);
  useCase.move({ x: 102, y: 100 });
  const { entry } = await useCase.release();
  assert.equal(entry, null);
  assert.equal(history.size, 0);
  assert.deepEqual(repo.nodes[0].position, { x: 0, y: 0 });
  assert.equal(repo.nodes[0].selected, true);
});

test('dragging an unselected node moves and selects it; release persists once, one history step', async () => {
  const { repo, history, useCase } = setup();
  const started = await begin(useCase);
  assert.deepEqual(started?.selectedIds, [id('a')]);
  const moving = useCase.move({ x: 130, y: 90 });
  assert.equal(moving.panelVisible, false);
  useCase.move({ x: 140, y: 110 });
  const { entry, state } = await useCase.release();
  assert.equal(repo.saves, 1);
  assert.equal(history.size, 1);
  assert.deepEqual(repo.nodes[0].position, { x: 40, y: 10 });
  assert.equal(repo.nodes[0].selected, true);
  assert.deepEqual(entry?.to.get(id('a')), { x: 40, y: 10 });
  assert.equal(state.panelPlacement, 'below-center');
});

test('multi-select drag keeps the whole selection and moves the group equally', async () => {
  const { repo, useCase } = setup([node('a', 0, 0, true), node('b', 200, 0, true), node('c', 400, 0)]);
  await begin(useCase, { nodeIds: [id('a'), id('b')], selectedIds: [id('a'), id('b')] });
  useCase.move({ x: 120, y: 130 });
  await useCase.release();
  assert.deepEqual(repo.nodes.map((n) => [n.position, n.selected]), [
    [{ x: 20, y: 30 }, true], [{ x: 220, y: 30 }, true], [{ x: 400, y: 0 }, false],
  ]);
});

test('cancel persists nothing and writes no history', async () => {
  const { repo, history, useCase } = setup();
  await begin(useCase);
  useCase.move({ x: 160, y: 160 });
  const state = useCase.cancel();
  assert.deepEqual(state.positions.get(id('a')), { x: 0, y: 0 });
  assert.equal(repo.saves, 0);
  assert.equal(history.size, 0);
});

test('undo restores the pre-drag position in one step, redo reapplies it', async () => {
  const { repo, useCase } = setup();
  await begin(useCase);
  useCase.move({ x: 150, y: 120 });
  await useCase.release();
  assert.deepEqual(repo.nodes[0].position, { x: 50, y: 20 });
  await useCase.undo('p1');
  assert.deepEqual(repo.nodes[0].position, { x: 0, y: 0 });
  assert.equal(repo.nodes[0].selected, true);
  await useCase.redo('p1');
  assert.deepEqual(repo.nodes[0].position, { x: 50, y: 20 });
  assert.equal(await useCase.redo('p1'), null);
});

test('unknown node and overlapping drags are rejected', async () => {
  const { useCase } = setup();
  await assert.rejects(begin(useCase, { nodeIds: [id('nope')] }), /unknown node/);
  await begin(useCase);
  await assert.rejects(begin(useCase), /already in progress/);
  await assert.rejects(useCase.undo('p1'), /during drag/);
  useCase.cancel();
  assert.throws(() => useCase.move({ x: 0, y: 0 }), /no drag in progress/);
});
