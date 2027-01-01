import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryEditingRepository } from './memoryRepository.ts';
import { EditTimelineUseCase } from '../application/editTimeline.ts';
import type { TimelineClip } from '../domain/index.ts';

const clip = (over: Partial<TimelineClip> = {}): TimelineClip => ({
  id: 'c1', trackId: 'main', startMs: 0, durationMs: 4000, sourceId: 's1',
  ...over,
});

test('未知项目为空时间轴，已存项目按 id 分开', async () => {
  const repo = new InMemoryEditingRepository({
    p1: [clip()],
    p2: [clip({ id: 'c9', sourceId: 's9' })],
  });
  assert.deepEqual(await repo.loadTimeline('unknown'), []);
  assert.equal((await repo.loadTimeline('p1'))[0].id, 'c1');
  assert.equal((await repo.loadTimeline('p2'))[0].id, 'c9');
  assert.equal(repo.size, 2);
});

test('种子与返回值拷贝隔离，外部改动不回写', async () => {
  const seed = [clip()];
  const repo = new InMemoryEditingRepository({ p1: seed });
  seed[0] = clip({ id: 'mutated' });
  const loaded = await repo.loadTimeline('p1');
  loaded[0] = clip({ id: 'also-mutated' });
  assert.equal((await repo.loadTimeline('p1'))[0].id, 'c1');
});

test('坏种子构造时抛错：重叠/id 重复/时长非法', () => {
  assert.throws(
    () => new InMemoryEditingRepository({
      p1: [clip(), clip({ id: 'c2', startMs: 1000 })],
    }),
    /重叠/,
  );
  assert.throws(
    () => new InMemoryEditingRepository({
      p1: [clip(), clip({ startMs: 4000 })],
    }),
    /id 重复/,
  );
  assert.throws(
    () => new InMemoryEditingRepository({ p1: [clip({ durationMs: 0 })] }),
    /时长非法/,
  );
});

test('replaceTimeline 校验失败保留旧时间轴，成功后可读新值', async () => {
  const repo = new InMemoryEditingRepository({ p1: [clip()] });
  assert.throws(
    () => repo.replaceTimeline('p1', [
      clip(), clip({ id: 'c2', startMs: 2000 }),
    ]),
    /重叠/,
  );
  assert.deepEqual(
    (await repo.loadTimeline('p1')).map((c) => c.id),
    ['c1'],
  );
  repo.replaceTimeline('p1', [
    clip(), clip({ id: 'c2', startMs: 4000, sourceId: 's2' }),
  ]);
  assert.deepEqual(
    (await repo.loadTimeline('p1')).map((c) => c.id),
    ['c1', 'c2'],
  );
});

test('用例经真实适配器端到端：加载后分割保总时长', async () => {
  const repo = new InMemoryEditingRepository({ p1: [clip()] });
  const useCase = new EditTimelineUseCase(repo);
  await useCase.load('p1');
  const view = useCase.splitClip('c1', 1500, 'c1b');
  assert.equal(view.clips.length, 2);
  assert.equal(view.durationMs, 4000);
  // 分割只改用例内存状态（保存端口未测），仓储仍是原片段。
  assert.equal((await repo.loadTimeline('p1')).length, 1);
});
