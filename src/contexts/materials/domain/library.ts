/**
 * 素材库领域规则（纯 TS，无 React/Next 依赖）。结构来自 2027-01-01
 * 原站只读实测（登录态，未生成/未花费/未上传下载）：
 * - 画布素材库只有两个页签：本项目 / 资产。没有「历史」页签
 *   （生成历史在别处；公共素材主要在剪辑与 3D 模式内，不在画布库）。
 * - 本项目预置七个文件夹：参考素材/场景/分镜/风格/角色/文档/音乐。
 * - 资产页签含两个分区：收藏 / 我的素材。
 * - 素材类型除图片/视频/音频/文档外，还有主体/提示词/组合，
 *   共七类；类型筛选共八档（全部 + 七类）。
 * 未测/待校准：文件夹内排序、多选与选择器细节、空文件夹与筛选
 * 无结果的原站文案（下方空态文案为推测补全，呈现层须标注待校准）、
 * 文件夹是否可重命名/删除、资产跨项目可见性。
 */

export type LibraryTab = 'project' | 'assets';

export const LIBRARY_TABS: readonly { id: LibraryTab; label: string }[] = [
  { id: 'project', label: '本项目' },
  { id: 'assets', label: '资产' },
];

export type MaterialKind =
  | 'image' | 'video' | 'audio' | 'document'
  | 'subject' | 'prompt' | 'combo';

export const MATERIAL_KINDS: readonly { id: MaterialKind; label: string }[] = [
  { id: 'image', label: '图片' },
  { id: 'video', label: '视频' },
  { id: 'audio', label: '音频' },
  { id: 'document', label: '文档' },
  { id: 'subject', label: '主体' },
  { id: 'prompt', label: '提示词' },
  { id: 'combo', label: '组合' },
];

/** 类型筛选：全部 + 七类，共八档（实测）。 */
export type KindFilter = 'all' | MaterialKind;

export const KIND_FILTERS: readonly { id: KindFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  ...MATERIAL_KINDS,
];

/** 本项目预置文件夹（实测七个，顺序照实测记录）。 */
export interface PresetFolder {
  readonly id: string;
  readonly label: string;
}

export const PRESET_FOLDERS: readonly PresetFolder[] = [
  { id: 'reference', label: '参考素材' },
  { id: 'scene', label: '场景' },
  { id: 'storyboard', label: '分镜' },
  { id: 'style', label: '风格' },
  { id: 'character', label: '角色' },
  { id: 'document', label: '文档' },
  { id: 'music', label: '音乐' },
];

/** 资产页签分区（实测）：收藏 / 我的素材。 */
export type AssetSection = 'favorites' | 'mine';

export const ASSET_SECTIONS: readonly { id: AssetSection; label: string }[] = [
  { id: 'favorites', label: '收藏' },
  { id: 'mine', label: '我的素材' },
];

export interface MaterialAsset {
  readonly id: string;
  readonly kind: MaterialKind;
  readonly name: string;
  /** 所在页签；资产页签内再分收藏/我的素材。 */
  readonly tab: LibraryTab;
  /** 本项目素材所属预置文件夹 id（可为空 = 未归档）。 */
  readonly folderId?: string;
  /** 资产页签分区；本项目素材不带此字段。 */
  readonly section?: AssetSection;
}

export function isPresetFolderId(id: string): boolean {
  return PRESET_FOLDERS.some((f) => f.id === id);
}

/** 校验资产归属自洽：本项目只能挂预置文件夹，资产必须有分区。 */
export function assertAssetPlacement(asset: MaterialAsset): void {
  if (asset.tab === 'project') {
    if (asset.section !== undefined) {
      throw new Error('project asset must not carry an asset section');
    }
    if (asset.folderId !== undefined && !isPresetFolderId(asset.folderId)) {
      throw new Error(`unknown preset folder: ${asset.folderId}`);
    }
  } else if (asset.section === undefined) {
    throw new Error('asset-tab material must belong to favorites or mine');
  }
}

export interface LibraryQuery {
  readonly tab: LibraryTab;
  readonly filter: KindFilter;
  readonly folderId?: string;
  readonly section?: AssetSection;
  readonly keyword?: string;
}

/** 按页签/分区/文件夹/类型/关键词过滤；关键词大小写不敏感子串匹配。 */
export function queryLibrary(
  assets: readonly MaterialAsset[],
  query: LibraryQuery,
): MaterialAsset[] {
  const keyword = query.keyword?.trim().toLowerCase();
  return assets.filter((a) => {
    if (a.tab !== query.tab) return false;
    if (query.folderId !== undefined && a.folderId !== query.folderId) return false;
    if (query.section !== undefined && a.section !== query.section) return false;
    if (query.filter !== 'all' && a.kind !== query.filter) return false;
    if (keyword && !a.name.toLowerCase().includes(keyword)) return false;
    return true;
  });
}

export type LibraryEmptyState = 'empty-folder' | 'no-filter-result' | null;

/**
 * 空态判定：当前范围内本无素材 = 空文件夹；有素材但被筛选/搜索
 * 滤空 = 无结果（呈现层给「清除筛选」恢复入口）。
 * 文案为推测补全（原站措辞未测），见 EMPTY_STATE_COPY 标注。
 */
export function libraryEmptyState(
  assetsInScope: readonly MaterialAsset[],
  visible: readonly MaterialAsset[],
): LibraryEmptyState {
  if (visible.length > 0) return null;
  return assetsInScope.length === 0 ? 'empty-folder' : 'no-filter-result';
}

export const EMPTY_STATE_COPY: Record<Exclude<LibraryEmptyState, null>, string> = {
  'empty-folder': '这个文件夹还是空的',
  'no-filter-result': '没有符合筛选的素材',
};

export type MaterialsEvent =
  | { type: 'MaterialSelected'; id: string }
  | { type: 'FolderReferenced'; folderId: string };

export interface MaterialsRepository {
  list(tab: LibraryTab): Promise<MaterialAsset[]>;
}
