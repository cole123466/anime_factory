import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DragSession, blankDragBoxSelects, canGrabNode, dragCursor, edgeAutoPanVelocity, portEndpoint,
} from './drag.ts';
import type { NodeId, Position } from './index.ts';

const id = (s: string): NodeId => s as NodeId;
const session = (ids = [id('a')], zoom = 1): DragSession => new DragSession(
  ids, { x: 100, y: 100 },
  new Map(ids.map((n, i): [NodeId, Position] => [n, { x: i * 200, y: 0 }])),
  ids, [id('a'), id('b'), id('c')], zoom,
);

test('grab regions: card body only, blank drag does not box-select, arrow cursor, no edge pan', () => {
  assert.equal(canGrabNode('card-body'), true);
  for (const r of ['title-bar', 'button', 'input', 'port', 'blank'] as const) assert.equal(canGrabNode(r), false);
  assert.equal(blankDragBoxSelects(), false);
  assert.equal(dragCursor(), 'default');
  assert.deepEqual(edgeAutoPanVelocity(), { x: 0, y: 0 });
});

test('below threshold is a click: no move, no history, panel stays', () => {
  const s = session();
  const state = s.move({ x: 102, y: 100 });
  assert.equal(state.phase, 'pending');
  assert.deepEqual(state.positions.get(id('a')), { x: 0, y: 0 });
  assert.equal(state.panelVisible, true);
  assert.equal(s.release(), null);
});

test('drag is screen 1:1 without threshold deduction, hides panel/toolbar, keeps selection, brings to front', () => {
  const s = session();
  const state = s.move({ x: 130, y: 90 });
  assert.equal(state.phase, 'dragging');
  assert.deepEqual(state.positions.get(id('a')), { x: 30, y: -10 });
  assert.equal(state.panelVisible, false);
  assert.equal(state.toolbarVisible, false);
  assert.equal(state.panelPlacement, null);
  assert.deepEqual(state.selectedIds, [id('a')]);
  assert.deepEqual(state.zOrder, [id('b'), id('c'), id('a')]);
});

test('zoom: world delta = screen delta / zoom so screen follows 1:1', () => {
  const s = session([id('a')], 0.5);
  assert.deepEqual(s.move({ x: 150, y: 100 }).positions.get(id('a')), { x: 100, y: 0 });
});

test('release restores panel below-center, keeps selection, one undo step for many moves', () => {
  const s = session();
  s.move({ x: 120, y: 100 }); s.move({ x: 90, y: 140 }); s.move({ x: 160, y: 160 });
  const entry = s.release();
  assert.equal(entry?.type, 'move');
  assert.deepEqual(entry?.from.get(id('a')), { x: 0, y: 0 });
  assert.deepEqual(entry?.to.get(id('a')), { x: 60, y: 60 });
  assert.equal(s.state.panelVisible, true);
  assert.equal(s.state.panelPlacement, 'below-center');
  assert.deepEqual(s.state.selectedIds, [id('a')]);
  assert.equal(s.events.filter((e) => e.type === 'NodeDragEnded').length, 1);
});

test('multi-select group moves by equal delta, relative positions preserved', () => {
  const s = session([id('a'), id('b')]);
  const state = s.move({ x: 140, y: 125 });
  assert.deepEqual(state.positions.get(id('a')), { x: 40, y: 25 });
  assert.deepEqual(state.positions.get(id('b')), { x: 240, y: 25 });
  assert.deepEqual(s.release()?.ids, [id('a'), id('b')]);
});

test('top-edge snap: guide within 6px, snapped within 3px, gone beyond', () => {
  const near = session();
  const guided = near.move({ x: 100, y: 105 }, [100]); // lead top at y=5, gap 95 -> no
  assert.equal(guided.snapGuide, null);
  const s = session();
  const snapped = s.move({ x: 100, y: 198 }, [100]); // top y=98, gap 2 -> snap to 100
  assert.deepEqual(snapped.snapGuide, { axis: 'top', atY: 100, snapped: true });
  assert.equal(snapped.positions.get(id('a'))?.y, 100);
  const loose = s.move({ x: 100, y: 195 }, [100]); // gap 5 -> guide only
  assert.deepEqual(loose.snapGuide, { axis: 'top', atY: 100, snapped: false });
  assert.equal(loose.positions.get(id('a'))?.y, 95);
  assert.equal(s.move({ x: 100, y: 190 }, [100]).snapGuide, null); // gap 10 -> gone
});

test('connection port endpoint follows node position', () => {
  assert.deepEqual(portEndpoint({ x: 30, y: -10 }, { width: 200, height: 120 }, 'right'), { x: 230, y: 50 });
  assert.deepEqual(portEndpoint({ x: 30, y: -10 }, { width: 200, height: 120 }, 'left'), { x: 30, y: 50 });
});

test('cancel restores origins without history (provisional, unmeasured on original site)', () => {
  const s = session();
  s.move({ x: 150, y: 150 });
  assert.deepEqual(s.cancel().positions.get(id('a')), { x: 0, y: 0 });
});

test('invariants: empty/duplicate/missing origin/bad zoom/non-finite rejected', () => {
  assert.throws(() => session([]));
  assert.throws(() => session([id('a'), id('a')]));
  assert.throws(() => new DragSession([id('x')], { x: 0, y: 0 }, new Map(), [], []));
  assert.throws(() => session([id('a')], 0));
  assert.throws(() => session().move({ x: Number.NaN, y: 0 }));
});
