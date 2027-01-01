import {
  assertWorkshopCatalog,
  type WorkshopRepository, type WorkshopTool,
} from '../domain/index.ts';

/**
 * workshop infrastructure 适配器（本地内存实现，stacked 于 domain #13 /
 * application #14）。
 *
 * InMemoryWorkshopRepository 实现 domain 的 WorkshopRepository 端口，
 * 只做存储与隔离，不含浏览规则（分区/搜索/激活模式在
 * domain/application）。结构依据 2027-01-01 05:59 原站只读实测：
 * 工具共 30 项（视频 14 + 图片 14 + 导演工具箱 2）、最近使用动态
 * 置顶，见 domain/catalog.ts。30 项名称清单未全量实测，本适配器
 * 不发明工具名，目录由装配方供给种子并在构造时校验；后续接本地
 * 持久化/API 时替换本文件实现，端口不变。
 *
 * 工程约定（非原站实测）：种子构造时即校验目录结构与最近使用
 * 引用完整性，坏数据尽早抛错；list 返回拷贝，外部改动不回写
 * 仓储；最近使用去重保序、上限未实测故不截断。saveRecentIds
 * 供 application 激活后回写持久化（回写时机未测，待校准）。
 */

const cloneTool = (tool: WorkshopTool): WorkshopTool => ({ ...tool });

export class InMemoryWorkshopRepository implements WorkshopRepository {
  private tools: WorkshopTool[];
  private recentIds: string[];

  constructor(
    seed: readonly WorkshopTool[],
    recentIds: readonly string[] = [],
  ) {
    this.tools = InMemoryWorkshopRepository.validatedTools(seed);
    this.recentIds = InMemoryWorkshopRepository.validatedRecent(
      this.tools, recentIds,
    );
  }

  /** 列出全部 30 项工具（目录顺序即分组内顺序），返回拷贝隔离。 */
  async listTools(): Promise<WorkshopTool[]> {
    return this.tools.map(cloneTool);
  }

  /** 最近使用 id 顺序（最新在前），返回拷贝隔离。 */
  async listRecentIds(): Promise<string[]> {
    return [...this.recentIds];
  }

  /**
   * 回写最近使用（激活后持久化，时机为工程补全待校准）：
   * 校验引用存在、去重保序，不设上限（上限未实测）。
   */
  saveRecentIds(recentIds: readonly string[]): void {
    this.recentIds = InMemoryWorkshopRepository.validatedRecent(
      this.tools, recentIds,
    );
  }

  /** 整体替换目录与最近使用（演示装配/刷新用）；校验失败不半替换。 */
  replaceAll(
    seed: readonly WorkshopTool[],
    recentIds: readonly string[] = [],
  ): void {
    const tools = InMemoryWorkshopRepository.validatedTools(seed);
    const recent = InMemoryWorkshopRepository.validatedRecent(tools, recentIds);
    this.tools = tools;
    this.recentIds = recent;
  }

  get size(): number {
    return this.tools.length;
  }

  private static validatedTools(
    seed: readonly WorkshopTool[],
  ): WorkshopTool[] {
    assertWorkshopCatalog(seed);
    return seed.map(cloneTool);
  }

  private static validatedRecent(
    tools: readonly WorkshopTool[],
    recentIds: readonly string[],
  ): string[] {
    const known = new Set(tools.map((t) => t.id));
    const seen = new Set<string>();
    const result: string[] = [];
    for (const id of recentIds) {
      if (!known.has(id)) {
        throw new Error(`recent workshop tool not in catalog: ${id}`);
      }
      if (!seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }
    return result;
  }
}
