import type { IconName } from '@/shared/icons/Icon';
import { MATERIAL_KINDS, type MaterialAsset, type MaterialKind } from '../domain/index.ts';
import type { LibraryView } from '../application/index.ts';

/**
 * materials presentation 视图模型（stacked #12，依赖 domain #9 /
 * application #10 / infrastructure #11）：把用例 LibraryView 投影成
 * 组件直接渲染的字段，组件不拼浏览规则。结构实测见 domain/library.ts：
 * 两页签（本项目/资产）、七预置文件夹、收藏/我的素材、八档筛选、
 * 七类素材（含主体/提示词/组合）。
 * 推测/待校准：空态文案（domain 已标注）、文件夹计数角标、封面
 * 程序化配色（原创演示数据，非原站素材）；排序/多选/选择器未测不做。
 */

const KIND_ICONS: Record<MaterialKind, IconName> = {
  image: 'image', video: 'video', audio: 'audio', document: 'tidy',
  subject: 'person', prompt: 'text', combo: 'materials',
};

export function kindLabel(kind: MaterialKind): string {
  return MATERIAL_KINDS.find((k) => k.id === kind)?.label ?? kind;
}

export function kindIcon(kind: MaterialKind): IconName {
  return KIND_ICONS[kind];
}

/** 演示封面配色：按 id 确定性取色相，同屏各卡互异、非灰块占位。 */
export function coverGradient(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return `linear-gradient(150deg,hsl(${hash} 45% 32%),hsl(${(hash + 60) % 360} 50% 18%))`;
}

export interface MaterialCardView {
  readonly id: string;
  readonly name: string;
  readonly kindLabel: string;
  readonly icon: IconName;
  readonly cover: string;
}

export interface LibraryPanelView {
  readonly tabs: readonly { id: string; label: string; active: boolean }[];
  /** 左栏范围行：本项目为七文件夹，资产为收藏/我的素材。 */
  readonly scopes: readonly { id: string; label: string; count: number; active: boolean }[];
  readonly filters: readonly { id: string; label: string; active: boolean }[];
  readonly keyword: string;
  readonly cards: readonly MaterialCardView[];
  readonly emptyCopy: string | null;
  readonly showClearFilters: boolean;
}

export function toLibraryPanelView(view: LibraryView): LibraryPanelView {
  const scopes = view.tab === 'project'
    ? view.folders.map((f) => ({ ...f, active: view.folderId === f.id }))
    : view.sections.map((s) => ({ ...s, active: view.section === s.id }));
  return {
    tabs: view.tabs.map((t) => ({ ...t, active: view.tab === t.id })),
    scopes,
    filters: view.filters.map((f) => ({ ...f, active: view.filter === f.id })),
    keyword: view.keyword,
    cards: view.visible.map((a: MaterialAsset) => ({
      id: a.id, name: a.name, kindLabel: kindLabel(a.kind),
      icon: kindIcon(a.kind), cover: coverGradient(a.id),
    })),
    emptyCopy: view.emptyCopy,
    showClearFilters: view.emptyState === 'no-filter-result' && view.hasActiveFilter,
  };
}

/** 演示种子（原创命名）：覆盖七文件夹/两分区/七类，供组合根装配。 */
export const DEMO_MATERIALS: readonly MaterialAsset[] = [
  { id: 'm-ref-1', kind: 'image', name: '雾港清晨参考', tab: 'project', folderId: 'reference' },
  { id: 'm-scene-1', kind: 'image', name: '旧书店内景', tab: 'project', folderId: 'scene' },
  { id: 'm-board-1', kind: 'combo', name: '开场分镜组合', tab: 'project', folderId: 'storyboard' },
  { id: 'm-style-1', kind: 'prompt', name: '水墨留白提示词', tab: 'project', folderId: 'style' },
  { id: 'm-char-1', kind: 'subject', name: '旅人主体', tab: 'project', folderId: 'character' },
  { id: 'm-doc-1', kind: 'document', name: '世界观设定集', tab: 'project', folderId: 'document' },
  { id: 'm-music-1', kind: 'audio', name: '雨夜钢琴小样', tab: 'project', folderId: 'music' },
  { id: 'm-video-1', kind: 'video', name: '海浪延时片段', tab: 'project', folderId: 'reference' },
  { id: 'm-fav-1', kind: 'image', name: '收藏的星空', tab: 'assets', section: 'favorites' },
  { id: 'm-mine-1', kind: 'video', name: '我的城市夜跑', tab: 'assets', section: 'mine' },
];
