import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSET_SECTIONS, KIND_FILTERS, LIBRARY_TABS, MATERIAL_KINDS, PRESET_FOLDERS,
  assertAssetPlacement, isPresetFolderId, libraryEmptyState, queryLibrary,
  type MaterialAsset,
} from './library.ts';

const asset = (over: Partial<MaterialAsset>): MaterialAsset => ({
  id: 'a1', kind: 'image', name: '猫', tab: 'project', ...over,
});

test('library has exactly two tabs: 本项目 / 资产 (no history tab)', () => {
  assert.deepEqual(LIBRARY_TABS.map((t) => t.label), ['本项目', '资产']);
});

test('project tab presets seven folders in measured order', () => {
  assert.deepEqual(PRESET_FOLDERS.map((f) => f.label),
    ['参考素材', '场景', '分镜', '风格', '角色', '文档', '音乐']);
  assert.equal(isPresetFolderId('character'), true);
  assert.equal(isPresetFolderId('nope'), false);
});

test('assets tab has favorites and mine sections', () => {
  assert.deepEqual(ASSET_SECTIONS.map((s) => s.label), ['收藏', '我的素材']);
});

test('seven material kinds incl. subject/prompt/combo; eight filters', () => {
  assert.deepEqual(MATERIAL_KINDS.map((k) => k.label),
    ['图片', '视频', '音频', '文档', '主体', '提示词', '组合']);
  assert.equal(KIND_FILTERS.length, 8);
  assert.equal(KIND_FILTERS[0].label, '全部');
});

test('placement rules: project folders preset-only, assets need section', () => {
  assert.doesNotThrow(() => assertAssetPlacement(asset({ folderId: 'scene' })));
  assert.doesNotThrow(() => assertAssetPlacement(asset({})));
  assert.throws(() => assertAssetPlacement(asset({ folderId: 'custom' })));
  assert.throws(() => assertAssetPlacement(asset({ section: 'mine' })));
  assert.doesNotThrow(() =>
    assertAssetPlacement(asset({ tab: 'assets', section: 'favorites' })));
  assert.throws(() => assertAssetPlacement(asset({ tab: 'assets' })));
});

test('query filters by tab, folder, section, kind and keyword', () => {
  const items = [
    asset({ id: '1', folderId: 'scene', name: '黄昏街道' }),
    asset({ id: '2', folderId: 'scene', kind: 'video', name: '街道延时' }),
    asset({ id: '3', folderId: 'character', name: '主角' }),
    asset({ id: '4', tab: 'assets', section: 'mine', kind: 'prompt', name: '街道提示词' }),
  ];
  const ids = (q: Parameters<typeof queryLibrary>[1]) =>
    queryLibrary(items, q).map((a) => a.id);
  assert.deepEqual(ids({ tab: 'project', filter: 'all' }), ['1', '2', '3']);
  assert.deepEqual(ids({ tab: 'project', filter: 'video', folderId: 'scene' }), ['2']);
  assert.deepEqual(ids({ tab: 'assets', filter: 'all', section: 'mine' }), ['4']);
  assert.deepEqual(ids({ tab: 'project', filter: 'all', keyword: ' 街道 ' }), ['1', '2']);
  assert.deepEqual(ids({ tab: 'project', filter: 'combo' }), []);
});

test('empty state distinguishes empty folder from filtered-out', () => {
  assert.equal(libraryEmptyState([], []), 'empty-folder');
  assert.equal(libraryEmptyState([asset({})], []), 'no-filter-result');
  assert.equal(libraryEmptyState([asset({})], [asset({})]), null);
});
