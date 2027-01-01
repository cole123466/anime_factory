/**
 * 创作工坊领域规则（纯 TS，无 React/Next 依赖）。结构来自 2027-01-01
 * 05:59 原站只读实测（登录态，未生成/未花费）：
 * - 入口在画布左栏第 2 项，图标为 2×2 四空心圆环（右下略小/带小尾），
 *   hover 深灰圆底 + tooltip「创作工坊」；面板左侧浮动约 400×672
 *   覆盖画布不挤压，标题 + × + 搜索「搜索功能」固定、列表内滚，
 *   关闭三方式：入口 toggle / Esc / ×。
 * - 工具共 30 项、两列、行高约 36、无角标无禁用。分组：最近使用
 *   （动态置顶）+ 视频编辑与增强 14 + 图片编辑与增强 14 +
 *   导演工具箱 2（配色 / 相机预设）。没有文本/图片/视频/音频分组，
 *   没有爆款复刻、没有图层工具组；添加节点菜单无工坊入口，
 *   导演工具箱子菜单同为配色 / 相机预设。
 * - hover 行浅灰底 + 右侧预览卡（约 258 宽，图 258×145 + 粗体名 +
 *   一行描述，无成本）。搜索实时过滤并保留分组，× 清空，
 *   空态文案「没有匹配的功能」，无分类 tab。
 * - 点击去向仅实测两项：配色开居中弹窗（Esc 直回画布、不恢复工坊、
 *   不落节点）；视频超分进选节点模式（顶部蓝色胶囊提示 + 上传入口
 *   + ×，Esc 取消）。其余 28 项点击去向未测，下方 activation 记为
 *   'unmeasured'，呈现层不得把推测去向当实测。
 * 未测/待校准：其余 28 工具名称清单与去向（目录数据由仓储供给，
 * 本层只校验结构计数）、选中真实素材后的参数面板、最近使用
 * 初始种子与上限、预览图内容。
 */

export type WorkshopGroupId = 'video' | 'image' | 'director';

export interface WorkshopGroup {
  readonly id: WorkshopGroupId;
  readonly label: string;
  /** 实测该组工具数，目录校验以此为准。 */
  readonly measuredCount: number;
}

export const WORKSHOP_GROUPS: readonly WorkshopGroup[] = [
  { id: 'video', label: '视频编辑与增强', measuredCount: 14 },
  { id: 'image', label: '图片编辑与增强', measuredCount: 14 },
  { id: 'director', label: '导演工具箱', measuredCount: 2 },
];

/** 最近使用是动态置顶分区，不是静态分组（实测）。 */
export const RECENT_SECTION_LABEL = '最近使用';

/** 搜索空态文案（实测）。 */
export const WORKSHOP_SEARCH_EMPTY = '没有匹配的功能';

/**
 * 点击去向：仅两项实测，其余未测。
 * - modal：居中弹窗，Esc 直回画布、不恢复工坊、不落节点（配色）。
 * - select-node：选节点模式，顶部蓝色胶囊 + Esc 取消（视频超分）。
 * - unmeasured：未测，禁止在呈现层编造去向。
 */
export type ToolActivation = 'modal' | 'select-node' | 'unmeasured';

export interface WorkshopTool {
  readonly id: string;
  readonly name: string;
  readonly group: WorkshopGroupId;
  /** hover 预览卡一行描述（实测有描述行、无成本）。 */
  readonly description: string;
  readonly activation: ToolActivation;
}

/** 实测锚点工具：名称与去向均已实测，目录必须包含且不得改去向。 */
export const MEASURED_TOOLS: readonly {
  name: string;
  group: WorkshopGroupId;
  activation: ToolActivation;
}[] = [
  { name: '视频超分', group: 'video', activation: 'select-node' },
  { name: '配色', group: 'director', activation: 'modal' },
  { name: '相机预设', group: 'director', activation: 'unmeasured' },
];

/**
 * 校验工具目录结构：总数 30、各组计数与实测一致、id 唯一、
 * 实测锚点齐全且去向未被改写。名称清单本身未全量实测，
 * 由仓储供给，本层不发明工具名。
 */
export function assertWorkshopCatalog(tools: readonly WorkshopTool[]): void {
  const total = WORKSHOP_GROUPS.reduce((n, g) => n + g.measuredCount, 0);
  if (tools.length !== total) {
    throw new Error(`workshop catalog must hold ${total} tools, got ${tools.length}`);
  }
  const ids = new Set<string>();
  for (const tool of tools) {
    if (ids.has(tool.id)) throw new Error(`duplicate workshop tool id: ${tool.id}`);
    ids.add(tool.id);
    if (!tool.name.trim() || !tool.description.trim()) {
      throw new Error(`workshop tool ${tool.id} needs name and description`);
    }
  }
  for (const group of WORKSHOP_GROUPS) {
    const count = tools.filter((t) => t.group === group.id).length;
    if (count !== group.measuredCount) {
      throw new Error(
        `workshop group ${group.id} must hold ${group.measuredCount} tools, got ${count}`,
      );
    }
  }
  for (const anchor of MEASURED_TOOLS) {
    const found = tools.find((t) => t.name === anchor.name);
    if (!found || found.group !== anchor.group || found.activation !== anchor.activation) {
      throw new Error(`measured workshop tool missing or altered: ${anchor.name}`);
    }
  }
}

export interface WorkshopSection {
  readonly id: 'recent' | WorkshopGroupId;
  readonly label: string;
  readonly tools: readonly WorkshopTool[];
}

/**
 * 组装面板分区：最近使用动态置顶（按最近使用顺序、去重、忽略
 * 目录外 id），其后三组按实测顺序。最近使用中的工具仍保留在
 * 原分组（实测为置顶分区而非移出分组，待校准）。
 */
export function workshopSections(
  tools: readonly WorkshopTool[],
  recentIds: readonly string[],
): WorkshopSection[] {
  const byId = new Map(tools.map((t) => [t.id, t]));
  const seen = new Set<string>();
  const recent: WorkshopTool[] = [];
  for (const id of recentIds) {
    const tool = byId.get(id);
    if (tool && !seen.has(id)) {
      seen.add(id);
      recent.push(tool);
    }
  }
  const sections: WorkshopSection[] = [];
  if (recent.length > 0) {
    sections.push({ id: 'recent', label: RECENT_SECTION_LABEL, tools: recent });
  }
  for (const group of WORKSHOP_GROUPS) {
    sections.push({
      id: group.id,
      label: group.label,
      tools: tools.filter((t) => t.group === group.id),
    });
  }
  return sections;
}

/**
 * 搜索实时过滤并保留分组（实测）：按名称/描述包含匹配，
 * 空分区不渲染；关键词为空返回全部分区。无结果时由呈现层
 * 显示 WORKSHOP_SEARCH_EMPTY。
 */
export function searchWorkshop(
  tools: readonly WorkshopTool[],
  recentIds: readonly string[],
  keyword: string,
): WorkshopSection[] {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return workshopSections(tools, recentIds);
  return workshopSections(tools, recentIds)
    .map((section) => ({
      ...section,
      tools: section.tools.filter(
        (t) =>
          t.name.toLowerCase().includes(kw) ||
          t.description.toLowerCase().includes(kw),
      ),
    }))
    .filter((section) => section.tools.length > 0);
}

/** 记录一次使用：置顶、去重。容量上限未实测，由调用方决定截断。 */
export function recordToolUse(
  recentIds: readonly string[],
  toolId: string,
): string[] {
  return [toolId, ...recentIds.filter((id) => id !== toolId)];
}

export type WorkshopEvent =
  | { type: 'ToolActivated'; toolId: string; activation: ToolActivation }
  | { type: 'ToolApplied'; toolId: string; nodeId: string };

export interface WorkshopRepository {
  listTools(): Promise<WorkshopTool[]>;
  listRecentIds(): Promise<string[]>;
}
