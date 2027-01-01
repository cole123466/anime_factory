import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BrowseLibraryUseCase } from './browseLibrary.ts';
import type { LibraryTab, MaterialAsset, MaterialsRepository } from '../domain/index.ts';

const seed: MaterialAsset[] = [
  { id: 'p1', kind: 'image', name: '橘猫黄昏', tab: 'project', folderId: 'scene' },
  { id: 'p2', kind: 'subject', name: '主角设定', tab: 'project', folderId: 'character' },
  { id: 'p3', kind: 'prompt', name: '夜景提示词', tab: 'project' },
  { id: 'a1', kind: 'video', name: '收藏片段', tab: 'assets', section: 'favorites' },
  { id: 'a2', kind: 'combo', name: '我的组合', tab: 'assets', section: 'mine' },
];

const repo = (assets: MaterialAsset[] = seed): MaterialsRepository => ({
  list: async (tab: LibraryTab) => assets.filter((a) => a.tab === tab),
});

test('load defaults to project tab with seven folders and counts', async () => {
  const uc = new BrowseLibraryUseCase(repo());
  const view = await uc.load();
  assert.equal(view.tab, 'project');
  assert.deepEqual(view.tabs.map((t) => t.label), ['本项目', '资产']);
  assert.equal(view.folders.length, 7);
  assert.equal(view.folders.find((f) => f.id === 'scene')?.count, 1);
  assert.equal(view.folders.find((f) => f.id === 'music')?.count, 0);
  assert.deepEqual(view.sections, []);
  assert.equal(view.visible.length, 3);
  assert.equal(view.emptyState, null);
});

test('openFolder scopes visible assets and emits FolderReferenced', async () => {
  const uc = new BrowseLibraryUseCase(repo());
  await uc.load();
  const events: string[] = [];
  uc.onEvent((e) => events.push(e.type));
  const view = uc.openFolder('scene');
  assert.deepEqual(view.visible.map((a) => a.id), ['p1']);
  assert.deepEqual(events, ['FolderReferenced']);
  assert.throws(() => uc.openFolder('custom'));
});

test('empty folder vs filter-empty are distinguished; clearFilters recovers', async () => {
  const uc = new BrowseLibraryUseCase(repo());
  await uc.load();
  assert.equal(uc.openFolder('music').emptyState, 'empty-folder');
  uc.openFolder('scene');
  const filtered = uc.setFilter('video');
  assert.equal(filtered.emptyState, 'no-filter-result');
  assert.equal(filtered.hasActiveFilter, true);
  const cleared = uc.clearFilters();
  assert.equal(cleared.emptyState, null);
  assert.deepEqual(cleared.visible.map((a) => a.id), ['p1']);
});

test('assets tab shows favorites/mine sections; openSection scopes', async () => {
  const uc = new BrowseLibraryUseCase(repo());
  await uc.load();
  const view = uc.switchTab('assets');
  assert.deepEqual(view.sections.map((s) => [s.label, s.count]),
    [['收藏', 1], ['我的素材', 1]]);
  assert.deepEqual(view.folders, []);
  assert.deepEqual(uc.openSection('mine').visible.map((a) => a.id), ['a2']);
});

test('keyword search is case-insensitive substring; tab switch keeps filter', async () => {
  const uc = new BrowseLibraryUseCase(repo());
  await uc.load();
  assert.deepEqual(uc.setKeyword('提示词').visible.map((a) => a.id), ['p3']);
  uc.setKeyword('');
  uc.setFilter('combo');
  const view = uc.switchTab('assets');
  assert.equal(view.filter, 'combo');
  assert.deepEqual(view.visible.map((a) => a.id), ['a2']);
});

test('select emits MaterialSelected; unknown id throws', async () => {
  const uc = new BrowseLibraryUseCase(repo());
  await uc.load();
  const seen: string[] = [];
  uc.onEvent((e) => seen.push(e.type));
  assert.deepEqual(uc.select('p2'), { type: 'MaterialSelected', id: 'p2' });
  assert.deepEqual(seen, ['MaterialSelected']);
  assert.throws(() => uc.select('nope'));
});

test('load rejects placement-inconsistent data instead of swallowing it', async () => {
  const bad: MaterialAsset[] = [
    { id: 'x', kind: 'image', name: '坏数据', tab: 'assets' },
  ];
  const uc = new BrowseLibraryUseCase(repo(bad));
  await assert.rejects(() => uc.load());
});
