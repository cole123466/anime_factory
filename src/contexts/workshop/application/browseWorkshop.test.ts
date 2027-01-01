import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BrowseWorkshopUseCase } from './browseWorkshop.ts';
import type { WorkshopEvent, WorkshopRepository, WorkshopTool } from '../domain/index.ts';

/** 结构夹具：仅锚点用实测名，其余为占位名（名称清单未全量实测）。 */
function fixtureTools(): WorkshopTool[] {
  const tools: WorkshopTool[] = [
    { id: 'video-upscale', name: '视频超分', group: 'video', description: '提升视频清晰度', activation: 'select-node' },
    { id: 'palette', name: '配色', group: 'director', description: '配色卡与经典配色', activation: 'modal' },
    { id: 'camera-preset', name: '相机预设', group: 'director', description: '相机参数预设', activation: 'unmeasured' },
  ];
  for (let i = 1; i < 14; i++) {
    tools.push({ id: `v${i}`, name: `视频工具${i}`, group: 'video', description: '视频处理', activation: 'unmeasured' });
  }
  for (let i = 0; i < 14; i++) {
    tools.push({ id: `i${i}`, name: `图片工具${i}`, group: 'image', description: '图片处理', activation: 'unmeasured' });
  }
  return tools;
}

function repo(recent: string[] = []): WorkshopRepository {
  return {
    listTools: async () => fixtureTools(),
    listRecentIds: async () => recent,
  };
}

test('load validates catalog, recent pins on top, bad catalog throws', async () => {
  const uc = new BrowseWorkshopUseCase(repo(['i3', 'palette']));
  const view = await uc.load();
  assert.equal(view.mode, 'closed');
  assert.deepEqual(view.sections.map((s) => s.label),
    ['最近使用', '视频编辑与增强', '图片编辑与增强', '导演工具箱']);
  assert.deepEqual(view.sections[0].tools.map((t) => t.id), ['i3', 'palette']);
  assert.equal(view.emptyCopy, null);

  const bad = new BrowseWorkshopUseCase({
    listTools: async () => fixtureTools().slice(1),
    listRecentIds: async () => [],
  });
  await assert.rejects(() => bad.load());
});

test('toggle opens and closes list; close button closes from any mode', async () => {
  const uc = new BrowseWorkshopUseCase(repo());
  await uc.load();
  assert.equal(uc.togglePanel().mode, 'list');
  assert.equal(uc.togglePanel().mode, 'closed');
  uc.togglePanel();
  uc.activate('palette');
  assert.equal(uc.view().mode, 'modal');
  assert.equal(uc.closePanel().mode, 'closed');
  assert.equal(uc.view().activeTool, null);
});

test('search filters live keeping groups, empty copy measured, clear restores', async () => {
  const uc = new BrowseWorkshopUseCase(repo(['palette']));
  await uc.load();
  uc.togglePanel();
  const hit = uc.search('配色');
  assert.deepEqual(hit.sections.map((s) => s.id), ['recent', 'director']);
  const miss = uc.search('不存在的工具');
  assert.deepEqual(miss.sections, []);
  assert.equal(miss.emptyCopy, '没有匹配的功能');
  const cleared = uc.clearSearch();
  assert.equal(cleared.keyword, '');
  assert.equal(cleared.sections.length, 4);
  assert.equal(cleared.emptyCopy, null);
});

test('measured activations: palette modal, video upscale select-node', async () => {
  const uc = new BrowseWorkshopUseCase(repo());
  await uc.load();
  uc.togglePanel();
  const events: WorkshopEvent[] = [];
  uc.onEvent((e) => events.push(e));

  const modal = uc.activate('palette');
  assert.equal(modal.activation, 'modal');
  assert.equal(modal.view.mode, 'modal');
  assert.equal(modal.view.activeTool?.id, 'palette');
  // Esc from modal goes straight back to canvas, panel not restored (measured)
  assert.equal(uc.escape().mode, 'closed');

  uc.togglePanel();
  const select = uc.activate('video-upscale');
  assert.equal(select.activation, 'select-node');
  assert.equal(select.view.mode, 'select-node');
  assert.deepEqual(events, [
    { type: 'ToolActivated', toolId: 'palette', activation: 'modal' },
    { type: 'ToolActivated', toolId: 'video-upscale', activation: 'select-node' },
  ]);
});

test('select-node apply emits ToolApplied and closes; Esc cancels to list', async () => {
  const uc = new BrowseWorkshopUseCase(repo());
  await uc.load();
  uc.togglePanel();
  const events: WorkshopEvent[] = [];
  uc.onEvent((e) => events.push(e));

  uc.activate('video-upscale');
  assert.equal(uc.escape().mode, 'list');
  assert.equal(uc.view().activeTool, null);
  assert.throws(() => uc.applyToNode('node-1'));

  uc.activate('video-upscale');
  const done = uc.applyToNode('node-1');
  assert.equal(done.mode, 'closed');
  assert.deepEqual(events.at(-1), { type: 'ToolApplied', toolId: 'video-upscale', nodeId: 'node-1' });
});

test('unmeasured tool keeps list open, records recent on top, unknown throws', async () => {
  const uc = new BrowseWorkshopUseCase(repo(['i1']));
  await uc.load();
  uc.togglePanel();
  const result = uc.activate('camera-preset');
  assert.equal(result.activation, 'unmeasured');
  assert.equal(result.view.mode, 'list');
  assert.equal(result.view.activeTool, null);
  assert.deepEqual(result.view.recentIds, ['camera-preset', 'i1']);
  assert.equal(result.view.sections[0].tools[0].id, 'camera-preset');
  // re-activating dedupes and re-pins
  uc.activate('i1');
  assert.deepEqual(uc.activate('camera-preset').view.recentIds, ['camera-preset', 'i1']);
  assert.throws(() => uc.activate('nope'));
});

test('escape from list closes, escape when closed is a no-op', async () => {
  const uc = new BrowseWorkshopUseCase(repo());
  await uc.load();
  assert.equal(uc.escape().mode, 'closed');
  uc.togglePanel();
  assert.equal(uc.escape().mode, 'closed');
});
