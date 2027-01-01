import {
  ASSET_SECTIONS, EMPTY_STATE_COPY, KIND_FILTERS, LIBRARY_TABS, PRESET_FOLDERS,
  assertAssetPlacement, libraryEmptyState, queryLibrary,
  type AssetSection, type KindFilter, type LibraryEmptyState, type LibraryTab,
  type MaterialAsset, type MaterialsEvent, type MaterialsRepository,
} from '../domain/index.ts';

/**
 * 素材库浏览用例（application 层）：编排 domain 规则与仓储端口，
 * 不碰 React/UI 与具体存储。依赖 domain 切片 #9（已合并），本 PR 只加
 * application 层，infrastructure 适配器与 presentation 接线为后续
 * stacked 切片。
 *
 * 实测结构（2027-01-01 原站只读实测，见 domain/library.ts）：
 * - 画布素材库只有本项目 / 资产两页签；本项目预置七文件夹，
 *   资产含收藏 / 我的素材两分区；类型筛选八档（全部 + 七类）。
 * 推测/工程补全（不冒充实测）：切页签保留类型筛选与关键词、文件夹
 * 计数角标、空态文案（domain 已标注）、选中素材只发领域事件不落盘。
 * 文件夹内排序、多选与选择器细节原站未测，本层不发明。
 */

/** 呈现层消费的库视图：页签/文件夹/分区/筛选/可见素材/空态一次给出。 */
export interface LibraryView {
  readonly tab: LibraryTab;
  readonly tabs: typeof LIBRARY_TABS;
  /** 本项目页签的七预置文件夹及各自素材数（资产页签为空数组）。 */
  readonly folders: readonly { id: string; label: string; count: number }[];
  /** 资产页签两分区及各自素材数（本项目页签为空数组）。 */
  readonly sections: readonly { id: AssetSection; label: string; count: number }[];
  /** 当前打开的文件夹（本项目）或分区（资产）；未打开具体范围为 null。 */
  readonly folderId: string | null;
  readonly section: AssetSection | null;
  readonly filters: typeof KIND_FILTERS;
  readonly filter: KindFilter;
  readonly keyword: string;
  readonly visible: readonly MaterialAsset[];
  readonly emptyState: LibraryEmptyState;
  /** 空态文案（推测补全，呈现层须标注待校准）；非空为 null。 */
  readonly emptyCopy: string | null;
  /** 是否有生效中的筛选/搜索（呈现层据此给「清除筛选」恢复入口）。 */
  readonly hasActiveFilter: boolean;
}

export class BrowseLibraryUseCase {
  private readonly repository: MaterialsRepository;
  private tab: LibraryTab = 'project';
  private folderId: string | null = null;
  private section: AssetSection | null = null;
  private filter: KindFilter = 'all';
  private keyword = '';
  private cache = new Map<LibraryTab, MaterialAsset[]>();
  private listeners: ((event: MaterialsEvent) => void)[] = [];

  constructor(repository: MaterialsRepository) {
    this.repository = repository;
  }

  onEvent(listener: (event: MaterialsEvent) => void): void {
    this.listeners.push(listener);
  }

  /** 首次打开/刷新：拉两页签数据并校验归属自洽，坏数据直接抛错不静默吞。 */
  async load(): Promise<LibraryView> {
    for (const { id } of LIBRARY_TABS) {
      const assets = await this.repository.list(id);
      assets.forEach(assertAssetPlacement);
      this.cache.set(id, assets);
    }
    return this.view();
  }

  /** 切页签：范围（文件夹/分区）重置，筛选与关键词保留（推测补全）。 */
  switchTab(tab: LibraryTab): LibraryView {
    this.tab = tab;
    this.folderId = null;
    this.section = null;
    return this.view();
  }

  /** 打开预置文件夹（本项目）；传 null 回到本项目全部。 */
  openFolder(folderId: string | null): LibraryView {
    if (folderId !== null && !PRESET_FOLDERS.some((f) => f.id === folderId)) {
      throw new Error(`unknown preset folder: ${folderId}`);
    }
    this.tab = 'project';
    this.folderId = folderId;
    this.section = null;
    if (folderId !== null) this.emit({ type: 'FolderReferenced', folderId });
    return this.view();
  }

  /** 打开资产分区（收藏/我的素材）；传 null 回到资产全部。 */
  openSection(section: AssetSection | null): LibraryView {
    this.tab = 'assets';
    this.section = section;
    this.folderId = null;
    return this.view();
  }

  setFilter(filter: KindFilter): LibraryView {
    this.filter = filter;
    return this.view();
  }

  setKeyword(keyword: string): LibraryView {
    this.keyword = keyword;
    return this.view();
  }

  /** 清除筛选恢复入口：类型回全部、关键词清空，范围不动。 */
  clearFilters(): LibraryView {
    this.filter = 'all';
    this.keyword = '';
    return this.view();
  }

  /** 选中素材只发领域事件（供 canvas/agent 引用），不在本层落盘。 */
  select(assetId: string): MaterialsEvent {
    const known = [...this.cache.values()].flat().some((a) => a.id === assetId);
    if (!known) throw new Error(`unknown material: ${assetId}`);
    const event: MaterialsEvent = { type: 'MaterialSelected', id: assetId };
    this.emit(event);
    return event;
  }

  current(): LibraryView {
    return this.view();
  }

  private emit(event: MaterialsEvent): void {
    this.listeners.forEach((l) => l(event));
  }

  private view(): LibraryView {
    const assets = this.cache.get(this.tab) ?? [];
    const scope = queryLibrary(assets, {
      tab: this.tab,
      filter: 'all',
      folderId: this.folderId ?? undefined,
      section: this.section ?? undefined,
    });
    const visible = queryLibrary(assets, {
      tab: this.tab,
      filter: this.filter,
      folderId: this.folderId ?? undefined,
      section: this.section ?? undefined,
      keyword: this.keyword,
    });
    const emptyState = libraryEmptyState(scope, visible);
    return {
      tab: this.tab,
      tabs: LIBRARY_TABS,
      folders: this.tab === 'project'
        ? PRESET_FOLDERS.map((f) => ({
            ...f,
            count: assets.filter((a) => a.folderId === f.id).length,
          }))
        : [],
      sections: this.tab === 'assets'
        ? ASSET_SECTIONS.map((s) => ({
            ...s,
            count: assets.filter((a) => a.section === s.id).length,
          }))
        : [],
      folderId: this.folderId,
      section: this.section,
      filters: KIND_FILTERS,
      filter: this.filter,
      keyword: this.keyword,
      visible,
      emptyState,
      emptyCopy: emptyState ? EMPTY_STATE_COPY[emptyState] : null,
      hasActiveFilter: this.filter !== 'all' || this.keyword.trim() !== '',
    };
  }
}
