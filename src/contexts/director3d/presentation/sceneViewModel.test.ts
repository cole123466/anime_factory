import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EditSceneUseCase } from '../application/index.ts';
import { InMemoryDirectorRepository } from '../infrastructure/index.ts';
import { KIND_ICONS, toScenePanelView } from './sceneViewModel.ts';

async function loaded() {
  const uc = new EditSceneUseCase(new InMemoryDirectorRepository());
  await uc.load('node-1');
  return uc;
}

test('empty scene projects measured empty copy, quota and save state', async () => {
  const uc = await loaded();
  const view = toScenePanelView(uc.view());
  assert.equal(view.emptyLayerLabel, '当前场景暂无内容');
  assert.equal(view.quotaLabel, '已使用 0/200');
  assert.equal(view.saveLabel, '已保存');
  assert.equal(view.undoLabel, '撤销 0 步');
  assert.equal(view.inspector, null);
  assert.equal(view.pip, null);
  assert.equal(new Set(Object.values(KIND_ICONS)).size, 4);
});

test('placing light then camera syncs layers, nameplates, inspector, PiP', async () => {
  const uc = await loaded();
  let view = toScenePanelView(await uc.place({ id: 'l1', kind: 'light' }));
  assert.equal(view.layers[0].name, '主光1');
  assert.deepEqual(view.inspector?.fields, [
    { label: '强度', value: '1.00' }, { label: '光束', value: '45°' },
  ]);
  view = toScenePanelView(await uc.place({
    id: 'c1', kind: 'camera', name: '机位1', position: { x: 20, y: 0, z: -20 },
  }));
  assert.equal(view.undoLabel, '撤销 2 步');
  assert.equal(view.layers.find((l) => l.selected)?.id, 'c1');
  assert.equal(view.pip?.label, '50mm · FOV 24.4°');
  assert.equal(view.pip?.frustumScale, 1);
  const plate = view.nameplates.find((p) => p.id === 'c1');
  assert.deepEqual([plate?.leftPct, plate?.topPct], [94, 6]);
  view = toScenePanelView(uc.setCameraFocal('c1', 85));
  assert.equal(view.pip?.label, '85mm · FOV 16.1°');
  assert.ok(Math.abs((view.pip?.frustumScale ?? 0) - 16.1 / 24.4) < 1e-9);
  assert.deepEqual(view.inspector?.fields, [
    { label: '焦距', value: '85mm' }, { label: 'FOV', value: '16.1°' },
  ]);
});

test('person/model inspector defaults; model counts quota, person does not', async () => {
  const uc = await loaded();
  let view = toScenePanelView(await uc.place(
    { id: 'p1', kind: 'person', name: '人物1' }));
  assert.deepEqual(view.inspector?.fields, [{ label: '身高', value: '1.70m' }]);
  assert.equal(view.quotaLabel, '已使用 0/200');
  view = toScenePanelView(await uc.place(
    { id: 'm1', kind: 'model', name: '模型1' }));
  assert.deepEqual(view.inspector?.fields, [
    { label: '缩放', value: '1.000' }, { label: '等比缩放', value: '开' },
  ]);
  assert.equal(view.quotaLabel, '已使用 1/200');
  assert.equal(view.layerCount, 2);
});
