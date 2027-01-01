import assert from 'node:assert/strict';
import test from 'node:test';
import { MODEL_QUOTA, type SceneObject } from '../domain/index.ts';
import { EditSceneUseCase } from '../application/index.ts';
import { InMemoryDirectorRepository } from './memoryRepository.ts';

const person = (id: string): SceneObject => ({
  id, kind: 'person', name: '人物', position: { x: 1, y: 0, z: 2 },
  rotationY: 0,
});
const model = (id: string): SceneObject => ({
  id, kind: 'model', name: '模型', position: { x: 0, y: 0, z: 0 },
  rotationY: 0,
});

test('unknown node loads as empty scene', async () => {
  const repo = new InMemoryDirectorRepository();
  assert.deepEqual(await repo.loadScene('node-new'), []);
  assert.equal(repo.size, 0);
});

test('save then load round-trips per node without cross-talk', async () => {
  const repo = new InMemoryDirectorRepository({ a: [person('p1')] });
  await repo.saveScene('b', [model('m1')]);
  assert.deepEqual((await repo.loadScene('a')).map((o) => o.id), ['p1']);
  assert.deepEqual((await repo.loadScene('b')).map((o) => o.id), ['m1']);
  assert.equal(repo.size, 2);
});

test('load and save deep-copy, external mutation does not leak', async () => {
  const seed = [person('p1')];
  const repo = new InMemoryDirectorRepository({ a: seed });
  (seed[0].position as { x: number }).x = 99;
  const loaded = await repo.loadScene('a');
  assert.equal(loaded[0].position.x, 1);
  (loaded[0].position as { x: number }).x = 42;
  assert.equal((await repo.loadScene('a'))[0].position.x, 1);
});

test('duplicate ids are rejected on seed and save, old scene kept', async () => {
  assert.throws(
    () => new InMemoryDirectorRepository({ a: [person('p1'), person('p1')] }),
    /duplicate scene object id: p1/,
  );
  const repo = new InMemoryDirectorRepository({ a: [person('p1')] });
  await assert.rejects(
    repo.saveScene('a', [person('p2'), person('p2')]),
    /duplicate scene object id: p2/,
  );
  assert.deepEqual((await repo.loadScene('a')).map((o) => o.id), ['p1']);
});

test('model quota counts models only and rejects overflow saves', async () => {
  const full = Array.from({ length: MODEL_QUOTA }, (_, i) => model(`m${i}`));
  const repo = new InMemoryDirectorRepository({ a: full });
  await assert.rejects(
    repo.saveScene('a', [...full, model('extra')]),
    /model quota exhausted \(200\)/,
  );
  // 人物/机位/灯光不占配额：满配额时仍可存非模型对象。
  await repo.saveScene('a', [...full, person('p1')]);
  assert.equal((await repo.loadScene('a')).length, MODEL_QUOTA + 1);
});

test('use case places through the adapter and reloads the scene', async () => {
  const repo = new InMemoryDirectorRepository();
  const useCase = new EditSceneUseCase(repo);
  const empty = await useCase.load('node-1');
  assert.equal(empty.emptyLayerLabel, '当前场景暂无内容');
  await useCase.place({ id: 'l1', kind: 'light' });
  const view = await useCase.place({ id: 'c1', kind: 'camera', name: '机位1' });
  assert.equal(view.undoSteps, 2);
  assert.equal(view.pipLabel, '50mm · FOV 24.4°');

  const reopened = new EditSceneUseCase(repo);
  const loaded = await reopened.load('node-1');
  assert.deepEqual(loaded.objects.map((o) => o.name), ['主光1', '机位1']);
  assert.equal(loaded.undoSteps, 0);
});
