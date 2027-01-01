import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryWorkshopRepository } from './memoryRepository.ts';
import { BrowseWorkshopUseCase } from '../application/index.ts';
import type { WorkshopTool } from '../domain/index.ts';

/** 结构夹具：仅锚点用实测名，其余占位名（名称清单未全量实测）。 */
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

test('lists the measured 30-tool catalog and recent ids', async () => {
  const repo = new InMemoryWorkshopRepository(fixtureTools(), ['palette']);
  const tools = await repo.listTools();
  assert.equal(tools.length, 30);
  assert.equal(repo.size, 30);
  assert.deepEqual(
    ['video', 'image', 'director'].map(
      (g) => tools.filter((t) => t.group === g).length,
    ),
    [14, 14, 2],
  );
  assert.deepEqual(await repo.listRecentIds(), ['palette']);
  assert.deepEqual(
    await new InMemoryWorkshopRepository(fixtureTools()).listRecentIds(), [],
  );
});

test('seed is validated: bad catalog and unknown recent throw early', () => {
  assert.throws(
    () => new InMemoryWorkshopRepository(fixtureTools().slice(1)),
  );
  const dup = fixtureTools();
  dup[3] = { ...dup[3], id: 'palette' };
  assert.throws(() => new InMemoryWorkshopRepository(dup));
  const altered = fixtureTools().map((t) =>
    t.id === 'palette' ? { ...t, activation: 'unmeasured' as const } : t);
  assert.throws(() => new InMemoryWorkshopRepository(altered));
  assert.throws(
    () => new InMemoryWorkshopRepository(fixtureTools(), ['nope']),
  );
});

test('returned tools and recent ids are copies, mutations do not leak', async () => {
  const seed = fixtureTools();
  const repo = new InMemoryWorkshopRepository(seed, ['palette', 'palette', 'i1']);
  // 最近使用去重保序
  assert.deepEqual(await repo.listRecentIds(), ['palette', 'i1']);
  const first = await repo.listTools();
  (first[0] as { name: string }).name = '被改掉';
  (seed[1] as { name: string }).name = '种子也被改';
  const recent = await repo.listRecentIds();
  recent.push('v1');
  assert.deepEqual(
    (await repo.listTools()).slice(0, 2).map((t) => t.name),
    ['视频超分', '配色'],
  );
  assert.deepEqual(await repo.listRecentIds(), ['palette', 'i1']);
});

test('saveRecentIds persists validated order, unknown id throws', async () => {
  const repo = new InMemoryWorkshopRepository(fixtureTools());
  repo.saveRecentIds(['i3', 'palette', 'i3']);
  assert.deepEqual(await repo.listRecentIds(), ['i3', 'palette']);
  assert.throws(() => repo.saveRecentIds(['nope']));
  // 校验失败时旧顺序保持不变
  assert.deepEqual(await repo.listRecentIds(), ['i3', 'palette']);
});

test('replaceAll swaps catalog and recent, failure keeps old data', async () => {
  const repo = new InMemoryWorkshopRepository(fixtureTools(), ['palette']);
  repo.replaceAll(fixtureTools(), ['i2']);
  assert.deepEqual(await repo.listRecentIds(), ['i2']);
  assert.throws(() => repo.replaceAll(fixtureTools().slice(1), []));
  assert.throws(() => repo.replaceAll(fixtureTools(), ['nope']));
  assert.equal((await repo.listTools()).length, 30);
  assert.deepEqual(await repo.listRecentIds(), ['i2']);
});

test('end to end: browse use case over the real adapter', async () => {
  const repo = new InMemoryWorkshopRepository(fixtureTools(), ['i3']);
  const uc = new BrowseWorkshopUseCase(repo);
  const view = await uc.load();
  assert.deepEqual(view.sections.map((s) => s.label),
    ['最近使用', '视频编辑与增强', '图片编辑与增强', '导演工具箱']);
  assert.equal(view.sections[0].tools[0].id, 'i3');
  uc.togglePanel();
  const result = uc.activate('palette');
  assert.equal(result.view.mode, 'modal');
  repo.saveRecentIds(result.view.recentIds);
  assert.deepEqual(await repo.listRecentIds(), ['palette', 'i3']);
  const reloaded = await new BrowseWorkshopUseCase(repo).load();
  assert.deepEqual(reloaded.recentIds, ['palette', 'i3']);
});
