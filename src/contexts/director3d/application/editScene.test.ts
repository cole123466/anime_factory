import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { DirectorRepository, SceneObject } from '../domain/index.ts';
import { EditSceneUseCase } from './editScene.ts';

class FakeRepository implements DirectorRepository {
  saved: SceneObject[] = [];
  private seed: SceneObject[];
  constructor(seed: SceneObject[] = []) { this.seed = seed; }
  async loadScene(): Promise<SceneObject[]> { return [...this.seed]; }
  async saveScene(_nodeId: string, objects: SceneObject[]): Promise<void> {
    this.saved = [...objects];
  }
}

const obj = (id: string, kind: SceneObject['kind']): SceneObject => ({
  id, kind, name: id, position: { x: 0, y: 0, z: 0 }, rotationY: 0,
});

test('load projects empty layer copy, quota and no inspector/PiP', async () => {
  const useCase = new EditSceneUseCase(new FakeRepository());
  const view = await useCase.load('node-1');
  assert.equal(view.emptyLayerLabel, '当前场景暂无内容');
  assert.equal(view.quotaLabel, '已使用 0/200');
  assert.equal(view.inspector, null);
  assert.equal(view.pipCameraId, null);
  assert.equal(view.undoSteps, 0);
  assert.equal(view.saveState, 'saved');
});

test('load rejects duplicate ids instead of silently dropping', async () => {
  const useCase = new EditSceneUseCase(
    new FakeRepository([obj('p1', 'person'), obj('p1', 'person')]),
  );
  await assert.rejects(() => useCase.load('node-1'), /duplicate/);
});

test('placing syncs selection, inspector, undo steps and persistence', async () => {
  const repository = new FakeRepository();
  const useCase = new EditSceneUseCase(repository);
  const events: string[] = [];
  useCase.onEvent((e) => events.push(e.type));
  await useCase.load('node-1');
  const view = await useCase.place({ id: 'p1', kind: 'person', name: '人物1' });
  assert.equal(view.selectedId, 'p1');
  assert.equal(view.inspector?.kind, 'person');
  assert.deepEqual(view.inspector?.defaults, { heightM: 1.7 });
  assert.equal(view.undoSteps, 1);
  assert.equal(view.layerCount, 1);
  assert.equal(view.emptyLayerLabel, null);
  assert.equal(repository.saved.length, 1);
  assert.deepEqual(events, ['ObjectPlaced']);
});

test('light placed without a name is named 主光N in order', async () => {
  const useCase = new EditSceneUseCase(new FakeRepository());
  await useCase.load('node-1');
  const first = await useCase.place({ id: 'l1', kind: 'light' });
  assert.equal(first.objects[0]?.name, '主光1');
  const second = await useCase.place({ id: 'l2', kind: 'light' });
  assert.equal(second.objects[1]?.name, '主光2');
  await assert.rejects(
    () => useCase.place({ id: 'p1', kind: 'person' }),
    /name is required/,
  );
});

test('camera placement opens PiP at 50mm and focal steps sync label', async () => {
  const useCase = new EditSceneUseCase(new FakeRepository());
  await useCase.load('node-1');
  const placed = await useCase.place({ id: 'c1', kind: 'camera', name: '机位1' });
  assert.equal(placed.pipCameraId, 'c1');
  assert.equal(placed.pipLabel, '50mm · FOV 24.4°');
  const zoomed = useCase.setCameraFocal('c1', 85);
  assert.equal(zoomed.pipLabel, '85mm · FOV 16.1°');
  assert.equal(zoomed.inspector?.fovDeg, 16.1);
  const unmeasured = useCase.setCameraFocal('c1', 35);
  assert.equal(unmeasured.pipLabel, '35mm');
  assert.equal(unmeasured.inspector?.fovDeg, null);
});

test('focal change rejects non-cameras and invalid values', async () => {
  const useCase = new EditSceneUseCase(new FakeRepository());
  await useCase.load('node-1');
  await useCase.place({ id: 'p1', kind: 'person', name: '人物1' });
  assert.throws(() => useCase.setCameraFocal('p1', 85), /only applies/);
  assert.throws(() => useCase.setCameraFocal('nope', 85), /unknown/);
  await useCase.place({ id: 'c1', kind: 'camera', name: '机位1' });
  assert.throws(() => useCase.setCameraFocal('c1', 0), /invalid focal/);
});

test('selecting a camera moves PiP; model quota counts models only', async () => {
  const useCase = new EditSceneUseCase(new FakeRepository());
  await useCase.load('node-1');
  await useCase.place({ id: 'c1', kind: 'camera', name: '机位1' });
  await useCase.place({ id: 'c2', kind: 'camera', name: '机位2' });
  const view = useCase.select('c1');
  assert.equal(view.pipCameraId, 'c1');
  const withModel = await useCase.place({ id: 'm1', kind: 'model', name: '椅子' });
  assert.equal(withModel.quotaLabel, '已使用 1/200');
  assert.equal(withModel.undoSteps, 3);
});

test('placing before load throws instead of writing nowhere', async () => {
  const useCase = new EditSceneUseCase(new FakeRepository());
  await assert.rejects(
    () => useCase.place({ id: 'p1', kind: 'person', name: '人物1' }),
    /not loaded/,
  );
});
