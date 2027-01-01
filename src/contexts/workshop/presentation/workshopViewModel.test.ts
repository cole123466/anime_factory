import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BrowseWorkshopUseCase } from '../application/index.ts';
import { InMemoryWorkshopRepository } from '../infrastructure/index.ts';
import { DEMO_WORKSHOP_TOOLS, toWorkshopPanelView } from './workshopViewModel.ts';

async function loaded(recent: string[] = []) {
  const uc = new BrowseWorkshopUseCase(
    new InMemoryWorkshopRepository(DEMO_WORKSHOP_TOOLS, recent));
  await uc.load();
  return uc;
}

test('demo seed satisfies measured catalog: 30 tools, groups 14/14/2, anchors', async () => {
  const uc = await loaded();
  const view = toWorkshopPanelView(uc.togglePanel());
  assert.deepEqual(view.sections.map((s) => [s.label, s.rows.length]), [
    ['视频编辑与增强', 14], ['图片编辑与增强', 14], ['导演工具箱', 2],
  ]);
  const rows = view.sections.flatMap((s) => s.rows);
  assert.equal(new Set(rows.map((r) => r.cover)).size, 30);
  assert.equal(rows.find((r) => r.name === '视频超分')?.unmeasured, false);
  assert.equal(rows.find((r) => r.name === '配色')?.unmeasured, false);
  assert.equal(rows.filter((r) => r.unmeasured).length, 28);
});

test('recent pins on top; search keeps groups and measured empty copy', async () => {
  const uc = await loaded(['palette']);
  uc.togglePanel();
  let view = toWorkshopPanelView(uc.view());
  assert.equal(view.sections[0].label, '最近使用');
  assert.deepEqual(view.sections[0].rows.map((r) => r.id), ['palette']);
  view = toWorkshopPanelView(uc.search('不存在的功能xyz'));
  assert.equal(view.sections.length, 0);
  assert.equal(view.emptyCopy, '没有匹配的功能');
  view = toWorkshopPanelView(uc.clearSearch());
  assert.equal(view.emptyCopy, null);
  assert.equal(view.keyword, '');
});

test('measured activations project modal and select-node prompt; Esc layers', async () => {
  const uc = await loaded();
  uc.togglePanel();
  let view = toWorkshopPanelView(uc.activate('palette').view);
  assert.equal(view.mode, 'modal');
  assert.equal(view.activeToolName, '配色');
  view = toWorkshopPanelView(uc.escape());
  assert.equal(view.mode, 'closed');
  uc.togglePanel();
  view = toWorkshopPanelView(uc.activate('video-upscale').view);
  assert.equal(view.mode, 'select-node');
  assert.equal(view.selectNodePrompt, '请选择节点以使用「视频超分」');
  view = toWorkshopPanelView(uc.escape());
  assert.equal(view.mode, 'list');
  assert.equal(view.selectNodePrompt, null);
  assert.equal(view.sections[0].label, '最近使用');
});
