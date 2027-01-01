import type { IconName } from '@/shared/icons/Icon';
import { aspectRatioValue, type EditingTabId } from '../domain/index.ts';
import type { EditingView } from '../application/index.ts';

/**
 * editing presentation 视图模型（stacked #24，依赖 domain #21 /
 * application #22 / infrastructure #23）：把用例 EditingView 投影成
 * 组件直接渲染的字段，组件不内嵌时间轴规则。实测形态见
 * domain/timeline.ts（2027-01-01 07:00 原站只读实测）：顶栏约 48
 * 仅「回画布」+白色「导出」、九页签默认「文字」、四素材页签子筛选、
 * 音频/文字子页签、画幅六档默认 16:9、刻度 5 秒大格、红播放头、
 * 空轨文案、空时间轴工具栏六项禁用+自动吸附高亮、分割 Ctrl+B。
 * 推测/待校准：页签图标映射、非空工具栏可用性（除撤销/重做外禁用标注）、
 * 时间码格式、片段配色、轨道缩放；拖拽幽灵未测不实现。
 */

export const TAB_ICONS: Record<EditingTabId, IconName> = {
  local: 'folder', project: 'bundle', history: 'history', canvas: 'materials', library: 'image', audio: 'audio',
  color: 'light', filter: 'settings', text: 'text', };

/** 工具栏顺序（实测）：复制/删除/盾牌/波形/撤销/重做/磁吸/自动吸附。 */
export const TOOLBAR_ITEMS = [
  { id: 'copy', label: '复制' }, { id: 'delete', label: '删除' }, { id: 'shield', label: '盾牌（名称待校准）' },
  { id: 'waveform', label: '波形' }, { id: 'undo', label: '撤销' },
  { id: 'redo', label: '重做' }, { id: 'snap', label: '磁吸' }, { id: 'autoSnap', label: '自动吸附' }, ] as const;
export type ToolbarItemId = (typeof TOOLBAR_ITEMS)[number]['id'];

export function formatTimecode(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const tenth = Math.floor((total % 1000) / 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenth}`;
}

export interface TimelinePanelView {
  tabs: { id: EditingTabId; label: string; icon: IconName; selected: boolean }[];
  materialFilters: { id: string; label: string; selected: boolean }[] | null;
  subTabs: { label: string; selected: boolean }[] | null;
  searchKeyword: string;
  aspectRatios: { id: string; selected: boolean }[];
  /** 预览框宽高比数值（画幅切换变形，实测）。 */
  previewAspect: number;
  clips: {
    id: string; label: string; leftPct: number; widthPct: number;
    selected: boolean; hue: number;
  }[];
  /** 刻度大格（5 秒一格，至少两格铺满空轨）。 */
  rulerTicks: { label: string; leftPct: number }[];
  playheadPct: number;
  timecodeLabel: string;
  durationLabel: string;
  emptyTrackCopy: string | null;
  toolbar: { id: ToolbarItemId; label: string; enabled: boolean; highlighted: boolean }[];
  canSplit: boolean;
  undoSteps: number;
  redoSteps: number;
}

export function toTimelinePanelView(view: EditingView): TimelinePanelView {
  // 轨道时间窗：总时长向上取整到刻度大格，空轨至少 10 秒两格。
  const majorMs = view.rulerMajorSeconds * 1000;
  const windowMs = Math.max(
    majorMs * 2, Math.ceil(view.durationMs / majorMs) * majorMs);
  const pct = (ms: number) => Math.min(100, Math.max(0, (ms / windowMs) * 100));
  const selected = view.clips.find((c) => c.id === view.selectedClipId);
  return {
    tabs: view.tabs.map((t) => ({
      id: t.id, label: t.label, icon: TAB_ICONS[t.id], selected: t.id === view.activeTab, })),
    materialFilters: view.materialFilters?.map((f) => ({
      id: f.id, label: f.label, selected: f.id === view.materialFilter, })) ?? null,
    subTabs: view.subTabs?.map((label) => ({
      label, selected: label === view.activeSubTab, })) ?? null, searchKeyword: view.searchKeyword,
    aspectRatios: view.aspectRatios.map((r) => ({
      id: r, selected: r === view.aspectRatio, })), previewAspect: aspectRatioValue(view.aspectRatio),
    clips: view.clips.map((c, i) => ({
      id: c.id, label: `${c.sourceId} · ${formatTimecode(c.durationMs)}`,
      leftPct: pct(c.startMs), widthPct: Math.max(2, pct(c.durationMs)), selected: c.id === view.selectedClipId,
      hue: (i * 67 + 210) % 360, })), rulerTicks: Array.from(
      { length: windowMs / majorMs + 1 }, (_, i) => ({
        label: formatTimecode(i * majorMs), leftPct: pct(i * majorMs), })), playheadPct: pct(view.playheadMs),
    timecodeLabel: formatTimecode(view.playheadMs), durationLabel: formatTimecode(view.durationMs),
    emptyTrackCopy: view.emptyTrackCopy, toolbar: TOOLBAR_ITEMS.map((item) => {
      if (item.id === 'undo') {
        return { ...item, enabled: view.undoSteps > 0, highlighted: false };
      }
      if (item.id === 'redo') {
        return { ...item, enabled: view.redoSteps > 0, highlighted: false };
      }
      if (item.id === 'autoSnap') {
        return { ...item, enabled: false, highlighted: true };
      }
      // 空时间轴禁用为实测；非空可用性未测（toolbar=null）不编造。
      return { ...item, enabled: false, highlighted: false };
    }), canSplit: !!selected
      && view.playheadMs > selected.startMs
      && view.playheadMs < selected.startMs + selected.durationMs, undoSteps: view.undoSteps,
    redoSteps: view.redoSteps, };
}
