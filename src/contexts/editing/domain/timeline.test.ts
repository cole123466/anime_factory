import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ASPECT_RATIOS,
  DEFAULT_ASPECT_RATIO,
  DEFAULT_EDITING_TAB,
  EDITING_SUBTABS,
  EDITING_TABS,
  EMPTY_TIMELINE_TOOLBAR,
  EMPTY_TRACK_COPY,
  MATERIAL_FILTERS,
  MEASURED_CATEGORY_COUNTS,
  RULER_MAJOR_SECONDS,
  SPLIT_SHORTCUT,
  aspectRatioValue,
  assertTimeline,
  isEmptyTimeline,
  sortClips,
  splitClipAt,
  timelineDurationMs,
  type TimelineClip,
} from './timeline.ts';

const clip = (over: Partial<TimelineClip> = {}): TimelineClip => ({
  id: 'c1', trackId: 'main', startMs: 0, durationMs: 4000, sourceId: 's1', ...over,
});

test('九页签顺序与默认文字页签（实测）', () => {
  assert.deepEqual(
    EDITING_TABS.map((t) => t.label),
    ['本地素材', '项目素材', '生成历史', '画布素材', '素材库', '音频', '调色', '滤镜', '文字'],
  );
  assert.equal(DEFAULT_EDITING_TAB, 'text');
  assert.deepEqual(
    EDITING_TABS.filter((t) => t.materialSource).map((t) => t.id),
    ['local', 'project', 'history', 'canvas'],
  );
});

test('素材子页签、音频/文字子页签与实测分类计数', () => {
  assert.deepEqual(MATERIAL_FILTERS.map((f) => f.label), ['全部', '视频', '图片', '音频']);
  assert.deepEqual(EDITING_SUBTABS.audio, ['音效', '音乐库']);
  assert.deepEqual(EDITING_SUBTABS.text, ['花字', '模板']);
  assert.deepEqual(MEASURED_CATEGORY_COUNTS, { library: 35, filter: 15, fancyText: 18 });
});

test('画幅选项与默认值（实测 16:9 选中）', () => {
  assert.deepEqual([...ASPECT_RATIOS], ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']);
  assert.equal(DEFAULT_ASPECT_RATIO, '16:9');
  assert.ok(Math.abs(aspectRatioValue('16:9') - 16 / 9) < 1e-9);
  assert.equal(aspectRatioValue('1:1'), 1);
});

test('空轨文案、刻度、分割快捷键与空工具栏禁用态（实测）', () => {
  assert.equal(EMPTY_TRACK_COPY, '将素材拖拽到此处开始剪辑');
  assert.equal(RULER_MAJOR_SECONDS, 5);
  assert.equal(SPLIT_SHORTCUT, 'Ctrl+B');
  assert.equal(EMPTY_TIMELINE_TOOLBAR.autoSnap, true);
  assert.equal(EMPTY_TIMELINE_TOOLBAR.undo, false);
  assert.equal(EMPTY_TIMELINE_TOOLBAR.snap, false);
  assert.equal(isEmptyTimeline([]), true);
  assert.equal(isEmptyTimeline([clip()]), false);
});

test('assertTimeline 接受相邻不重叠、拒绝重叠/重复/非法时长', () => {
  assert.doesNotThrow(() =>
    assertTimeline([clip(), clip({ id: 'c2', startMs: 4000, sourceId: 's2' })]),
  );
  // 不同轨允许时间重叠
  assert.doesNotThrow(() =>
    assertTimeline([clip(), clip({ id: 'c2', trackId: 'audio', sourceId: 's2' })]),
  );
  assert.throws(() => assertTimeline([clip(), clip({ id: 'c2', startMs: 3999 })]), /重叠/);
  assert.throws(() => assertTimeline([clip(), clip({ startMs: 4000 })]), /重复/);
  assert.throws(() => assertTimeline([clip({ durationMs: 0 })]), /时长非法/);
  assert.throws(() => assertTimeline([clip({ startMs: -1 })]), /起点非法/);
  assert.throws(() => assertTimeline([clip({ sourceId: '' })]), /不完整/);
});

test('sortClips 与 timelineDurationMs', () => {
  const clips = [
    clip({ id: 'b', startMs: 4000, durationMs: 2000 }),
    clip({ id: 'a' }),
    clip({ id: 'c', trackId: 'audio', durationMs: 9000 }),
  ];
  assert.deepEqual(sortClips(clips).map((c) => c.id), ['c', 'a', 'b']);
  assert.equal(clips[0].id, 'b'); // 入参不被改动
  assert.equal(timelineDurationMs(clips), 9000);
  assert.equal(timelineDurationMs([]), 0);
});

test('splitClipAt 内部切点保总时长与来源，边界切点抛错', () => {
  const [left, right] = splitClipAt(clip(), 1500, 'c2');
  assert.deepEqual([left.id, left.startMs, left.durationMs], ['c1', 0, 1500]);
  assert.deepEqual([right.id, right.startMs, right.durationMs], ['c2', 1500, 2500]);
  assert.equal(right.sourceId, 's1');
  assert.doesNotThrow(() => assertTimeline([left, right]));
  assert.throws(() => splitClipAt(clip(), 0, 'c2'), /不在片段内部/);
  assert.throws(() => splitClipAt(clip(), 4000, 'c2'), /不在片段内部/);
  assert.throws(() => splitClipAt(clip(), 1000, 'c1'), /新 id 非法/);
});
