import assert from 'node:assert/strict';
import test from 'node:test';
import { BrowseLibraryUseCase } from '../application/index.ts';
import { InMemoryMaterialsRepository } from '../infrastructure/index.ts';
import { DEMO_MATERIALS, coverGradient, kindIcon, toLibraryPanelView } from './libraryViewModel.ts';

test('panel view: two tabs, seven folders, eight filters (measured structure)', async () => {
  const useCase = new BrowseLibraryUseCase(new InMemoryMaterialsRepository(DEMO_MATERIALS));
  const view = toLibraryPanelView(await useCase.load());
  assert.deepEqual(view.tabs.map((t) => t.label), ['本项目', '资产']);
  assert.equal(view.scopes.length, 7);
  assert.equal(view.filters.length, 8);
  assert.equal(view.cards.length, 8);
  assert.equal(view.emptyCopy, null);
});

test('assets tab scopes are favorites/mine; kind icons distinct per kind', async () => {
  const useCase = new BrowseLibraryUseCase(new InMemoryMaterialsRepository(DEMO_MATERIALS));
  await useCase.load();
  const view = toLibraryPanelView(useCase.switchTab('assets'));
  assert.deepEqual(view.scopes.map((s) => s.label), ['收藏', '我的素材']);
  const icons = (['image', 'video', 'audio', 'document', 'subject', 'prompt', 'combo'] as const)
    .map(kindIcon);
  assert.equal(new Set(icons).size, 7);
});

test('no-filter-result shows clear-filters; covers distinct per card', async () => {
  const useCase = new BrowseLibraryUseCase(new InMemoryMaterialsRepository(DEMO_MATERIALS));
  await useCase.load();
  const view = toLibraryPanelView(useCase.setKeyword('不存在的素材名'));
  assert.ok(view.emptyCopy);
  assert.equal(view.showClearFilters, true);
  const covers = DEMO_MATERIALS.map((a) => coverGradient(a.id));
  assert.equal(new Set(covers).size, covers.length);
  const restored = toLibraryPanelView(useCase.clearFilters());
  assert.equal(restored.cards.length, 8);
});
