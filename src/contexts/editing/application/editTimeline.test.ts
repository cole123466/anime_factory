import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EditTimelineUseCase } from './editTimeline.ts';
import type { EditingEvent, TimelineClip } from '../domain/index.ts';

const clip = (over: Partial<TimelineClip> = {}): TimelineClip => ({
  id: 'c1', trackId: 'main', startMs: 0, durationMs: 4000, sourceId: 's1', ...over,
});

async function loaded(clips: TimelineClip[] = [clip()]) {
  const useCase = new EditTimelineUseCase({
    loadTimeline: async () => clips,
  });
  const events: EditingEvent[] = [];
  useCase.onEvent((e) => events.push(e));
  await useCase.load('p1');
  return { useCase, events };
}

test('load 回到实测默认态：文字页签/16:9/空轨文案与禁用工具栏', async () => {
  const { useCase } = await loaded([]);
  const view = useCase.view();
  assert.equal(view.activeTab, 'text');
  assert.deepEqual(view.subTabs, ['花字', '模板']);
  assert.equal(view.activeSubTab, '花字');
  assert.equal(view.aspectRatio, '16:9');
  assert.equal(view.emptyTrackCopy, '将素材拖拽到此处开始剪辑');
  assert.equal(view.toolbar?.autoSnap, true);
  assert.equal(view.toolbar?.undo, false);
  assert.equal(view.rulerMajorSeconds, 5);
  assert.equal(view.durationMs, 0);
});

test('load 坏数据抛错，未 load 先操作抛错', async () => {
  const bad = new EditTimelineUseCase({
    loadTimeline: async () => [clip(), clip({ id: 'c2', startMs: 1000 })],
  });
  await assert.rejects(() => bad.load('p1'), /重叠/);
  const fresh = new EditTimelineUseCase({ loadTimeline: async () => [] });
  assert.throws(() => fresh.selectTab('audio'), /not loaded/);
});

test('素材页签子筛选/搜索，文字页签拒绝子筛选，子页签校验', async () => {
  const { useCase } = await loaded();
  assert.throws(() => useCase.setMaterialFilter('video'), /not available/);
  useCase.selectTab('local');
  assert.deepEqual(
    useCase.view().materialFilters?.map((f) => f.label),
    ['全部', '视频', '图片', '音频'],
  );
  useCase.setMaterialFilter('image');
  useCase.setSearchKeyword('猫');
  useCase.selectTab('audio');
  // 切页签保留筛选与搜索词（推测标注）
  assert.equal(useCase.view().materialFilter, 'image');
  assert.equal(useCase.view().searchKeyword, '猫');
  assert.deepEqual(useCase.view().subTabs, ['音效', '音乐库']);
  useCase.selectSubTab('音乐库');
  assert.equal(useCase.view().activeSubTab, '音乐库');
  assert.throws(() => useCase.selectSubTab('花字'), /unknown subtab/);
  useCase.selectTab('color');
  assert.equal(useCase.view().subTabs, null);
  assert.throws(() => useCase.selectSubTab('音效'), /no subtabs/);
});

test('画幅六档切换与非法值拒绝', async () => {
  const { useCase } = await loaded();
  useCase.setAspectRatio('9:16');
  assert.equal(useCase.view().aspectRatio, '9:16');
  assert.throws(
    () => useCase.setAspectRatio('3:2' as never), /unknown aspect ratio/,
  );
});

test('分割：一步撤销/重做、发 ClipSplit、非空工具栏不编造', async () => {
  const { useCase, events } = await loaded();
  assert.equal(useCase.view().toolbar, null);
  assert.equal(useCase.view().emptyTrackCopy, null);
  const view = useCase.splitClip('c1', 1500, 'c2');
  assert.deepEqual(view.clips.map((c) => [c.id, c.durationMs]),
    [['c1', 1500], ['c2', 2500]]);
  assert.equal(view.selectedClipId, 'c1');
  assert.equal(view.undoSteps, 1);
  assert.deepEqual(events, [{ type: 'ClipSplit', id: 'c1', atMs: 1500 }]);
  assert.equal(useCase.undo().clips.length, 1);
  assert.equal(useCase.view().redoSteps, 1);
  assert.equal(useCase.redo().clips.length, 2);
  // 新分割清 redo
  useCase.undo();
  useCase.splitClip('c1', 1000, 'c3');
  assert.equal(useCase.view().redoSteps, 0);
  assert.throws(() => useCase.splitClip('c1', 1000, 'c4'), /不在片段内部/);
  assert.throws(() => useCase.splitClip('nope', 500, 'c4'), /unknown clip/);
});

test('播放头钳制与 splitAtPlayhead', async () => {
  const { useCase } = await loaded();
  assert.equal(useCase.seek(99999).playheadMs, 4000);
  assert.equal(useCase.seek(-5).playheadMs, 0);
  assert.throws(() => useCase.splitAtPlayhead('c2'), /no clip selected/);
  useCase.selectClip('c1');
  useCase.seek(2000);
  assert.equal(useCase.splitAtPlayhead('c2').clips.length, 2);
  assert.throws(() => useCase.selectClip('nope'), /unknown clip/);
});

test('Esc 只关浮层不退出，导出只发事件', async () => {
  const { useCase, events } = await loaded();
  assert.equal(useCase.handleEscape(), false);
  useCase.setOverlayOpen(true);
  assert.equal(useCase.handleEscape(), true);
  assert.equal(useCase.view().overlayOpen, false);
  assert.equal(useCase.view().activeTab, 'text'); // 仍在剪辑内
  useCase.requestExport();
  assert.deepEqual(events, [{ type: 'ExportRequested' }]);
});
