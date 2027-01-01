import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKSHOP_GROUPS, WORKSHOP_SEARCH_EMPTY, assertWorkshopCatalog,
  recordToolUse, searchWorkshop, workshopSections,
  type WorkshopTool,
} from './catalog.ts';

/** 结构夹具：仅锚点用实测名，其余为占位名（名称清单未全量实测）。 */
function fixture(): WorkshopTool[] {
  const tools: WorkshopTool[] = [
    { id: 'video-upscale', name: '视频超分', group: 'video', description: '提升视频清晰度', activation: 'select-node' },
    { id: 'palette', name: '配色', group: 'director', description: '配色卡与经典配色', activation: 'modal' },
    { id: 'camera-preset', name: '相机预设', group: 'director', description: '相机参数预设', activation: 'unmeasured' },
  ];
  for (let i = tools.filter((t) => t.group === 'video').length; i < 14; i++) {
    tools.push({ id: `v${i}`, name: `视频工具${i}`, group: 'video', description: '视频处理', activation: 'unmeasured' });
  }
  for (let i = 0; i < 14; i++) {
    tools.push({ id: `i${i}`, name: `图片工具${i}`, group: 'image', description: '图片处理', activation: 'unmeasured' });
  }
  return tools;
}

test('three measured groups 14/14/2, total 30, no text/audio groups', () => {
  assert.deepEqual(WORKSHOP_GROUPS.map((g) => [g.label, g.measuredCount]), [
    ['视频编辑与增强', 14],
    ['图片编辑与增强', 14],
    ['导演工具箱', 2],
  ]);
});

test('catalog validation accepts measured structure, rejects drift', () => {
  assert.doesNotThrow(() => assertWorkshopCatalog(fixture()));
  assert.throws(() => assertWorkshopCatalog(fixture().slice(1)));
  const dup = fixture();
  dup[3] = { ...dup[3], id: dup[0].id };
  assert.throws(() => assertWorkshopCatalog(dup));
  const altered = fixture().map((t) =>
    t.name === '配色' ? { ...t, activation: 'select-node' as const } : t);
  assert.throws(() => assertWorkshopCatalog(altered));
});

test('recent section pins on top in use order, deduped, unknown ignored', () => {
  const sections = workshopSections(fixture(), ['i3', 'palette', 'i3', 'nope']);
  assert.deepEqual(sections.map((s) => s.label),
    ['最近使用', '视频编辑与增强', '图片编辑与增强', '导演工具箱']);
  assert.deepEqual(sections[0].tools.map((t) => t.id), ['i3', 'palette']);
  // 置顶工具仍保留在原分组
  assert.ok(sections[2].tools.some((t) => t.id === 'i3'));
  assert.equal(workshopSections(fixture(), [])[0].id, 'video');
});

test('search filters live, keeps groups, empty yields no sections', () => {
  const hit = searchWorkshop(fixture(), ['palette'], '配色');
  assert.deepEqual(hit.map((s) => s.id), ['recent', 'director']);
  assert.deepEqual(searchWorkshop(fixture(), [], '不存在的工具'), []);
  assert.equal(WORKSHOP_SEARCH_EMPTY, '没有匹配的功能');
  assert.equal(searchWorkshop(fixture(), [], '  ').length, 3);
});

test('recordToolUse moves tool to front without duplicates', () => {
  assert.deepEqual(recordToolUse(['a', 'b', 'c'], 'b'), ['b', 'a', 'c']);
  assert.deepEqual(recordToolUse([], 'a'), ['a']);
});
