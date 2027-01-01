import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EditTimelineUseCase } from '../application/index.ts';
import { InMemoryEditingRepository } from '../infrastructure/index.ts';
import { TAB_ICONS, formatTimecode, toTimelinePanelView }
  from './timelineViewModel.ts';

const clips = [
  { id: 'c1', trackId: 'main', startMs: 0, durationMs: 6000, sourceId: '开场' },
  { id: 'c2', trackId: 'main', startMs: 6000, durationMs: 4000, sourceId: '转场' }, ];

async function loaded(seed = clips) {
  const uc = new EditTimelineUseCase(
    new InMemoryEditingRepository({ p1: seed }));
  await uc.load('p1');
  return uc;
}

test('default view: text tab, sub-tabs, 16:9, distinct tab icons', async () => {
  const view = toTimelinePanelView((await loaded()).view());
  assert.equal(view.tabs.length, 9);
  assert.equal(view.tabs.find((t) => t.selected)?.id, 'text');
  assert.deepEqual(view.subTabs?.map((s) => s.label), ['花字', '模板']);
  assert.equal(view.materialFilters, null);
  assert.equal(view.previewAspect, 16 / 9);
  assert.equal(new Set(Object.values(TAB_ICONS)).size, 9);
  assert.equal(view.emptyTrackCopy, null);
});

test('empty timeline: empty-track copy, toolbar disabled, auto-snap on', async () => {
  const view = toTimelinePanelView((await loaded([])).view());
  assert.equal(view.emptyTrackCopy, '将素材拖拽到此处开始剪辑');
  assert.equal(view.clips.length, 0);
  for (const item of view.toolbar) {
    if (item.id === 'autoSnap') assert.equal(item.highlighted, true);
    else assert.equal(item.enabled, false, item.id);
  }
  assert.deepEqual(view.rulerTicks.map((t) => t.label), ['00:00.0', '00:05.0', '00:10.0']);
  assert.equal(view.canSplit, false);
});

test('clips, ruler, playhead and split projection stay in sync', async () => {
  const uc = await loaded();
  let view = toTimelinePanelView(uc.view());
  assert.deepEqual(view.clips.map((c) => [c.leftPct, c.widthPct]), [[0, 60], [60, 40]]);
  assert.equal(view.durationLabel, '00:10.0');
  uc.selectClip('c1');
  view = toTimelinePanelView(uc.seek(3000));
  assert.equal(view.playheadPct, 30);
  assert.equal(view.timecodeLabel, '00:03.0');
  assert.equal(view.canSplit, true);
  view = toTimelinePanelView(uc.splitAtPlayhead('c1b'));
  assert.equal(view.clips.length, 3);
  assert.equal(view.toolbar.find((t) => t.id === 'undo')?.enabled, true);
  view = toTimelinePanelView(uc.undo());
  assert.equal(view.clips.length, 2);
  assert.equal(view.toolbar.find((t) => t.id === 'redo')?.enabled, true);
});

test('material tab filters, aspect switch and timecode formatting', async () => {
  const uc = await loaded();
  let view = toTimelinePanelView(uc.selectTab('local'));
  assert.deepEqual(view.materialFilters?.map((f) => f.label), ['全部', '视频', '图片', '音频']);
  view = toTimelinePanelView(uc.setAspectRatio('9:16'));
  assert.equal(view.previewAspect, 9 / 16);
  assert.equal(view.aspectRatios.find((r) => r.selected)?.id, '9:16');
  assert.equal(formatTimecode(0), '00:00.0');
  assert.equal(formatTimecode(61234), '01:01.2');
});
