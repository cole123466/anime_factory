import {
  assertTimeline,
  type EditingRepository, type TimelineClip,
} from '../domain/index.ts';

/**
 * editing infrastructure 适配器（本地内存实现，stacked 于 domain #21 /
 * application #22）。
 *
 * InMemoryEditingRepository 实现 domain 的 EditingRepository 端口，
 * 按项目 id 分开存时间轴片段，只做存储与隔离，不含编辑规则（九页签/
 * 子筛选/分割/撤销在 domain/application，依据 2027-01-01 07:00 原站
 * 只读实测，见 domain/timeline.ts）。后续接本地持久化/API 时替换本
 * 文件实现，端口不变。
 *
 * 工程约定（非原站实测）：未知项目 load 返回空时间轴（新建项目进入
 * 剪辑即空轨，空轨文案由 application 投影）；种子与整体替换在写入前
 * 经 domain assertTimeline 校验（字段自洽/id 唯一/同轨不重叠），
 * 校验失败抛错且不半写入，坏数据不静默落盘；load 返回拷贝，外部
 * 改动不回写仓储。domain 端口目前只有 loadTimeline，保存时序与失败
 * 提示的原站表现未测，本层不发明保存端口/重试/提示策略，
 * replaceTimeline 仅供演示装配与刷新种子，错误原样上抛。
 */

const cloneClip = (clip: TimelineClip): TimelineClip => ({ ...clip });

export class InMemoryEditingRepository implements EditingRepository {
  private timelines: Map<string, TimelineClip[]>;

  constructor(
    seed: Readonly<Record<string, readonly TimelineClip[]>> = {},
  ) {
    this.timelines = new Map(
      Object.entries(seed).map(([projectId, clips]) => [
        projectId,
        InMemoryEditingRepository.validated(clips),
      ]),
    );
  }

  /** 读取项目时间轴；未知项目为空时间轴。返回拷贝隔离。 */
  async loadTimeline(projectId: string): Promise<TimelineClip[]> {
    return (this.timelines.get(projectId) ?? []).map(cloneClip);
  }

  /**
   * 整体替换某项目时间轴（演示装配/刷新用）：先校验，失败抛错且
   * 保留旧时间轴，不半写入。
   */
  replaceTimeline(projectId: string, clips: readonly TimelineClip[]): void {
    this.timelines.set(
      projectId,
      InMemoryEditingRepository.validated(clips),
    );
  }

  /** 已存时间轴的项目数（演示装配/诊断用）。 */
  get size(): number {
    return this.timelines.size;
  }

  private static validated(
    clips: readonly TimelineClip[],
  ): TimelineClip[] {
    assertTimeline(clips);
    return clips.map(cloneClip);
  }
}
