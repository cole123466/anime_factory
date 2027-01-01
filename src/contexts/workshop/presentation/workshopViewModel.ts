import type { IconName } from '@/shared/icons/Icon';
import type { WorkshopGroupId, WorkshopTool } from '../domain/index.ts';
import type { WorkshopView } from '../application/index.ts';

/**
 * workshop presentation 视图模型（stacked #16，依赖 domain #13 /
 * application #14 / infrastructure #15）：把用例 WorkshopView 投影成
 * 组件直接渲染的字段，组件不拼目录规则。结构实测见 domain/catalog.ts：
 * 面板约 400×672 左侧浮动、标题+×+搜索「搜索功能」固定、30 工具
 * 两列行高约 36、最近使用动态置顶、hover 右侧预览卡约 258 宽
 * （图 258×145+粗体名+一行描述、无成本）、搜索空态「没有匹配的功能」。
 * 推测/待校准：30 项名称清单未全量实测（演示种子原创命名，仅
 * 视频超分/配色/相机预设三锚点为实测名）、预览封面程序化配色、
 * 工具图标按组语义映射（逐项图标待图标 PR 校准）、配色弹窗内容与
 * 选节点后续参数面板未测，本层只投影模式外壳不编造参数。
 */

const GROUP_ICONS: Record<WorkshopGroupId, IconName> = {
  video: 'video', image: 'image', director: 'director',
};

/** 预览封面配色：按 id 确定性取色相，同屏各卡互异、非灰块占位。 */
export function previewGradient(id: string): string {
  let hash = 2166136261;
  for (const ch of id) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  const hue = (hash >>> 0) % 360;
  const light = 26 + ((hash >>> 9) % 14);
  return `linear-gradient(150deg,hsl(${hue} 45% ${light}%),hsl(${(hue + 60) % 360} 50% 18%))`;
}

export interface WorkshopToolRow {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly icon: IconName;
  readonly cover: string;
  /** 点击去向未测时为 true，呈现层标注待校准、不编造界面。 */
  readonly unmeasured: boolean;
}

export interface WorkshopPanelView {
  readonly mode: WorkshopView['mode'];
  readonly keyword: string;
  readonly sections: readonly {
    id: string; label: string; rows: readonly WorkshopToolRow[];
  }[];
  readonly emptyCopy: string | null;
  /** modal/select-node 时当前工具名，否则 null。 */
  readonly activeToolName: string | null;
  /** 选节点蓝色胶囊文案（实测形态），非选节点模式为 null。 */
  readonly selectNodePrompt: string | null;
}

const toRow = (tool: WorkshopTool): WorkshopToolRow => ({
  id: tool.id, name: tool.name, description: tool.description,
  icon: GROUP_ICONS[tool.group], cover: previewGradient(tool.id),
  unmeasured: tool.activation === 'unmeasured',
});

export function toWorkshopPanelView(view: WorkshopView): WorkshopPanelView {
  return {
    mode: view.mode,
    keyword: view.keyword,
    sections: view.sections.map((s) => ({
      id: s.id, label: s.label, rows: s.tools.map(toRow),
    })),
    emptyCopy: view.emptyCopy,
    activeToolName: view.activeTool?.name ?? null,
    selectNodePrompt: view.mode === 'select-node' && view.activeTool
      ? `请选择节点以使用「${view.activeTool.name}」` : null,
  };
}

/**
 * 演示种子（原创命名）：视频 14 + 图片 14 + 导演工具箱 2 = 30，
 * 仅三锚点用实测名与实测去向，其余名称/去向未测标注 unmeasured。
 */
const demo = (
  id: string, name: string, group: WorkshopGroupId, description: string,
): WorkshopTool => ({ id, name, group, description, activation: 'unmeasured' });

export const DEMO_WORKSHOP_TOOLS: readonly WorkshopTool[] = [
  { id: 'video-upscale', name: '视频超分', group: 'video', description: '提升视频清晰度', activation: 'select-node' },
  demo('v-frame', '智能补帧', 'video', '让动作更顺滑'),
  demo('v-denoise', '视频降噪', 'video', '压低画面噪点'),
  demo('v-stabilize', '画面防抖', 'video', '稳定手持镜头'),
  demo('v-subtitle', '字幕提取', 'video', '识别对白成字幕'),
  demo('v-cutout', '视频抠像', 'video', '分离人物与背景'),
  demo('v-color', '视频调色', 'video', '统一影调氛围'),
  demo('v-slowmo', '慢动作生成', 'video', '延展精彩瞬间'),
  demo('v-loop', '无缝循环', 'video', '首尾自然衔接'),
  demo('v-extend', '画面外扩', 'video', '补全画幅边缘'),
  demo('v-face', '人脸修复', 'video', '清晰面部细节'),
  demo('v-erase', '动态消除', 'video', '抹除移动杂物'),
  demo('v-audio', '音频增强', 'video', '人声更清晰'),
  demo('v-cover', '封面截取', 'video', '挑一帧做封面'),
  demo('i-upscale', '图片超分', 'image', '放大不糊'),
  demo('i-cutout', '智能抠图', 'image', '一键去背景'),
  demo('i-erase', '图片消除', 'image', '擦掉多余元素'),
  demo('i-extend', '图片外扩', 'image', '向外延展画面'),
  demo('i-restore', '老照片修复', 'image', '修复划痕褪色'),
  demo('i-colorize', '黑白上色', 'image', '为旧照添色彩'),
  demo('i-style', '风格迁移', 'image', '换一种画风'),
  demo('i-relight', '智能打光', 'image', '重塑光影方向'),
  demo('i-face', '人像精修', 'image', '自然修饰面部'),
  demo('i-bg', '背景替换', 'image', '换场景不换人'),
  demo('i-text', '文字修复', 'image', '修正画面文字'),
  demo('i-sharpen', '细节锐化', 'image', '边缘更利落'),
  demo('i-denoise', '图片降噪', 'image', '夜景更干净'),
  demo('i-palette-extract', '取色成卡', 'image', '提取主色色板'),
  { id: 'palette', name: '配色', group: 'director', description: '配色卡与经典配色', activation: 'modal' },
  demo('camera-preset', '相机预设', 'director', '常用机位参数'),
];
