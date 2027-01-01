import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryMaterialsRepository } from './memoryRepository.ts';
import { BrowseLibraryUseCase } from '../application/index.ts';
import type { MaterialAsset } from '../domain/index.ts';

const seed: MaterialAsset[] = [
  { id: 'p1', kind: 'image', name: '橘猫黄昏', tab: 'project', folderId: 'scene' },
  { id: 'p2', kind: 'subject', name: '主角设定', tab: 'project', folderId: 'character' },
  { id: 'a1', kind: 'video', name: '收藏片段', tab: 'assets', section: 'favorites' },
  { id: 'a2', kind: 'combo', name: '我的组合', tab: 'assets', section: 'mine' },
];

test('list filters by tab and defaults to empty library', async () => {
  const repo = new InMemoryMaterialsRepository(seed);
  assert.deepEqual((await repo.list('project')).map((a) => a.id), ['p1', 'p2']);
  assert.deepEqual((await repo.list('assets')).map((a) => a.id), ['a1', 'a2']);
  assert.equal(repo.size, 4);
  const empty = new InMemoryMaterialsRepository();
  assert.deepEqual(await empty.list('project'), []);
  assert.deepEqual(await empty.list('assets'), []);
});

test('seed is validated: bad placement and duplicate ids throw early', () => {
  assert.throws(() => new InMemoryMaterialsRepository([
    { id: 'x', kind: 'image', name: '错位', tab: 'assets' },
  ]));
  assert.throws(() => new InMemoryMaterialsRepository([
    { id: 'x', kind: 'image', name: '错位', tab: 'project', folderId: 'custom' },
  ]));
  assert.throws(() => new InMemoryMaterialsRepository([
    { id: 'x', kind: 'image', name: '一', tab: 'project' },
    { id: 'x', kind: 'video', name: '二', tab: 'assets', section: 'mine' },
  ]));
});

test('returned assets are copies; mutating them does not leak back', async () => {
  const localSeed = seed.map((a) => ({ ...a }));
  const repo = new InMemoryMaterialsRepository(localSeed);
  const first = await repo.list('project');
  (first[0] as { name: string }).name = '被改掉';
  (localSeed[1] as { name: string }).name = '种子也被改';
  const again = await repo.list('project');
  assert.deepEqual(again.map((a) => a.name), ['橘猫黄昏', '主角设定']);
});

test('replaceAll swaps the seed with the same validation', async () => {
  const repo = new InMemoryMaterialsRepository(seed);
  repo.replaceAll([
    { id: 'n1', kind: 'prompt', name: '新提示词', tab: 'project', folderId: 'reference' },
  ]);
  assert.deepEqual((await repo.list('project')).map((a) => a.id), ['n1']);
  assert.deepEqual(await repo.list('assets'), []);
  assert.throws(() => repo.replaceAll([
    { id: 'n2', kind: 'audio', name: '错位', tab: 'assets' },
  ]));
  // 校验失败时旧数据保持不变，不被半替换。
  assert.deepEqual((await repo.list('project')).map((a) => a.id), ['n1']);
});

test('end to end: browse use case over the real adapter', async () => {
  const uc = new BrowseLibraryUseCase(new InMemoryMaterialsRepository(seed));
  const view = await uc.load();
  assert.equal(view.folders.find((f) => f.id === 'scene')?.count, 1);
  assert.deepEqual(uc.openFolder('character').visible.map((a) => a.id), ['p2']);
  const assets = uc.switchTab('assets');
  assert.deepEqual(assets.sections.map((s) => [s.label, s.count]),
    [['收藏', 1], ['我的素材', 1]]);
  assert.deepEqual(uc.openSection('mine').visible.map((a) => a.id), ['a2']);
  assert.equal(uc.select('a2').type, 'MaterialSelected');
});
