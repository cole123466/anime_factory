/**
 * 剪辑领域规则（纯 TS，无 React/Next 依赖）。结构来自 2027-01-01
 * 07:00 原站只读实测（登录态，未生成/未花费）：
 * - 入口为画布左栏下部剪刀图标（tooltip「剪辑」），进入全屏模式；
 *   顶栏约 48，仅「回画布」+ 白色「导出」，无标题、无保存文案。
 * - 左侧九页签（见 EDITING_TABS），无贴纸/字幕/转场/特效顶层页签
 *   （音效是音频子页、梗图是素材库分类）；默认选中「文字」页签，
 *   右侧约 430 属性面板；页签栏底部为设置（快捷键设置/备份与恢复）。
 * - 四个素材页签（本地/项目/生成历史/画布素材）各有子页签
 *   全部/视频/图片/音频 + 搜索 + 各自空状态；素材库 35 分类 +
 *   查看更多、3 列网格；音频子页签 音效/音乐库；调色仅
 *   「添加调色」单卡；滤镜 15 分类含「无滤镜」；文字子页签
 *   花字（18 分类含默认文本）/模板（内容空白、无空态文案）。
 * - 时间轴约 360（工具栏 36/刻度 30），刻度 5 秒一大格、红播放头、
 *   单条视频主轨，空轨文案见 EMPTY_TRACK_COPY；空时间轴时工具栏
 *   复制/删除/盾牌/波形/撤销/重做/磁吸禁用、自动吸附高亮开启。
 * - 预览黑 16:9、时间码、圆播放钮、30fps/高清/画幅下拉
 *   （16:9 选中，另 9:16/1:1/4:3/3:4/21:9）/适应/全屏；
 *   Esc 只关弹窗下拉、不退出剪辑；分割快捷键 Ctrl+B。
 * 未测/待校准：拖拽进轨道幽灵、选中片段属性面板、导出弹窗与
 * 参数（本层不发明 ExportSettings）、帧率/清晰度下拉选项、
 * 盾牌/轨道高度名称、公共库总量、快捷键下半部分。片段不重叠
 * 为时间轴通用领域不变量，非原站实测结论。
 */

export type EditingTabId =
  | 'local' | 'project' | 'history' | 'canvas' | 'library'
  | 'audio' | 'color' | 'filter' | 'text';

export interface EditingTab {
  readonly id: EditingTabId;
  readonly label: string;
  /** 四个素材页签带 全部/视频/图片/音频 子页签与搜索（实测）。 */
  readonly materialSource: boolean;
}

export const EDITING_TABS: readonly EditingTab[] = [
  { id: 'local', label: '本地素材', materialSource: true },
  { id: 'project', label: '项目素材', materialSource: true },
  { id: 'history', label: '生成历史', materialSource: true },
  { id: 'canvas', label: '画布素材', materialSource: true },
  { id: 'library', label: '素材库', materialSource: false },
  { id: 'audio', label: '音频', materialSource: false },
  { id: 'color', label: '调色', materialSource: false },
  { id: 'filter', label: '滤镜', materialSource: false },
  { id: 'text', label: '文字', materialSource: false },
];

/** 进入剪辑默认选中的页签（实测为「文字」）。 */
export const DEFAULT_EDITING_TAB: EditingTabId = 'text';

export type MaterialFilter = 'all' | 'video' | 'image' | 'audio';

export const MATERIAL_FILTERS: readonly { id: MaterialFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'video', label: '视频' },
  { id: 'image', label: '图片' },
  { id: 'audio', label: '音频' },
];

/** 带子页签的页签及其子页签（实测）；分类名称清单未全量实测，不在此发明。 */
export const EDITING_SUBTABS: Partial<Record<EditingTabId, readonly string[]>> = {
  audio: ['音效', '音乐库'],
  text: ['花字', '模板'],
};

/** 实测分类计数（素材库/滤镜/花字）；条目名称由仓储供给。 */
export const MEASURED_CATEGORY_COUNTS = {
  library: 35,
  filter: 15,
  fancyText: 18,
} as const;

/** 画幅下拉选项（实测，16:9 为默认选中）。 */
export const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'] as const;
export type AspectRatio = (typeof ASPECT_RATIOS)[number];
export const DEFAULT_ASPECT_RATIO: AspectRatio = '16:9';

export function aspectRatioValue(ratio: AspectRatio): number {
  const [w, h] = ratio.split(':').map(Number);
  return w / h;
}

/** 空轨文案（实测）。 */
export const EMPTY_TRACK_COPY = '将素材拖拽到此处开始剪辑';
/** 时间轴刻度大格秒数（实测 5 秒）。 */
export const RULER_MAJOR_SECONDS = 5;
/** 分割快捷键（实测，快捷键设置中确认）。 */
export const SPLIT_SHORTCUT = 'Ctrl+B';

export interface TimelineClip {
  readonly id: string;
  readonly trackId: string;
  readonly startMs: number;
  readonly durationMs: number;
  readonly sourceId: string;
}

export type EditingEvent =
  | { type: 'ClipSplit'; id: string; atMs: number }
  /** 导出参数未测，只发请求事件，不发明设置结构。 */
  | { type: 'ExportRequested' };

/** 仓储端口：按项目加载时间轴片段，具体存储由 infrastructure 实现。 */
export interface EditingRepository {
  loadTimeline(projectId: string): Promise<TimelineClip[]>;
}

export function clipEndMs(clip: TimelineClip): number {
  return clip.startMs + clip.durationMs;
}

/**
 * 校验时间轴：片段字段自洽、id 唯一、同轨不重叠。
 * 坏数据抛错，不静默修正（与其它 context 仓储校验口径一致）。
 */
export function assertTimeline(clips: readonly TimelineClip[]): void {
  const seen = new Set<string>();
  for (const clip of clips) {
    if (!clip.id || !clip.trackId || !clip.sourceId) {
      throw new Error(`片段字段不完整: ${clip.id || '(无 id)'}`);
    }
    if (seen.has(clip.id)) throw new Error(`片段 id 重复: ${clip.id}`);
    seen.add(clip.id);
    if (!Number.isFinite(clip.startMs) || clip.startMs < 0) {
      throw new Error(`片段起点非法: ${clip.id}`);
    }
    if (!Number.isFinite(clip.durationMs) || clip.durationMs <= 0) {
      throw new Error(`片段时长非法: ${clip.id}`);
    }
  }
  const byTrack = new Map<string, TimelineClip[]>();
  for (const clip of clips) {
    const list = byTrack.get(clip.trackId) ?? [];
    list.push(clip);
    byTrack.set(clip.trackId, list);
  }
  for (const [trackId, list] of byTrack) {
    const sorted = [...list].sort((a, b) => a.startMs - b.startMs);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].startMs < clipEndMs(sorted[i - 1])) {
        throw new Error(`轨道 ${trackId} 片段重叠: ${sorted[i - 1].id} / ${sorted[i].id}`);
      }
    }
  }
}

/** 按轨道、起点排序的副本，不改入参。 */
export function sortClips(clips: readonly TimelineClip[]): TimelineClip[] {
  return [...clips].sort(
    (a, b) => a.trackId.localeCompare(b.trackId) || a.startMs - b.startMs,
  );
}

/** 时间轴总时长（空时间轴为 0）。 */
export function timelineDurationMs(clips: readonly TimelineClip[]): number {
  return clips.reduce((max, clip) => Math.max(max, clipEndMs(clip)), 0);
}

/**
 * 在 atMs 处分割片段（Ctrl+B 语义）：切点必须严格落在片段内部，
 * 左段保留原 id，右段用 newId；总时长与来源不变。
 */
export function splitClipAt(
  clip: TimelineClip,
  atMs: number,
  newId: string,
): [TimelineClip, TimelineClip] {
  if (!newId || newId === clip.id) throw new Error(`分割新 id 非法: ${newId}`);
  if (!(atMs > clip.startMs && atMs < clipEndMs(clip))) {
    throw new Error(`切点不在片段内部: ${clip.id} @ ${atMs}`);
  }
  return [
    { ...clip, durationMs: atMs - clip.startMs },
    { ...clip, id: newId, startMs: atMs, durationMs: clipEndMs(clip) - atMs },
  ];
}

/** 空时间轴工具栏状态（实测）：六项禁用、自动吸附高亮开启。 */
export const EMPTY_TIMELINE_TOOLBAR = {
  copy: false,
  delete: false,
  shield: false,
  waveform: false,
  undo: false,
  redo: false,
  snap: false,
  autoSnap: true,
} as const;

export function isEmptyTimeline(clips: readonly TimelineClip[]): boolean {
  return clips.length === 0;
}
