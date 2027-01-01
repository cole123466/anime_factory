import {
  ASPECT_RATIOS, DEFAULT_ASPECT_RATIO, DEFAULT_EDITING_TAB, EDITING_SUBTABS,
  EDITING_TABS, EMPTY_TIMELINE_TOOLBAR, EMPTY_TRACK_COPY, MATERIAL_FILTERS,
  RULER_MAJOR_SECONDS, assertTimeline, isEmptyTimeline, sortClips,
  splitClipAt, timelineDurationMs,
  type AspectRatio, type EditingEvent, type EditingRepository,
  type EditingTabId, type MaterialFilter, type TimelineClip,
} from '../domain/index.ts';

/**
 * 剪辑时间轴编辑用例（application 层）：编排 domain 规则与仓储端口，
 * 不碰 React/UI 与具体存储。依赖 domain 切片 #21（已合并），本 PR 只加
 * application 层，infrastructure 适配器与 presentation 接线为后续
 * stacked 切片。domain 仓储端口目前只有 loadTimeline，故分割只改内存
 * 状态并发领域事件，不假装已落盘（保存端口待 infrastructure 切片定）。
 *
 * 实测行为（2027-01-01 07:00 原站只读实测，见 domain/timeline.ts）：
 * 进入默认「文字」页签；四素材页签带 全部/视频/图片/音频 子筛选与
 * 搜索；音频子页签 音效/音乐库、文字子页签 花字/模板；画幅默认
 * 16:9、六档可选；空轨文案与空工具栏六项禁用+自动吸附开；刻度
 * 5 秒大格；分割 Ctrl+B；Esc 只关弹窗下拉、不退出剪辑；顶栏有
 * 白色「导出」（参数未测，只发 ExportRequested 事件）。
 * 推测/工程补全（不冒充实测）：切页签保留筛选与搜索词、子页签默认
 * 取第一项、分割后选中左段、撤销/重做栈与步数、播放头钳制到
 * [0, 总时长]、非空工具栏可用性未测故 toolbar=null 不编造。
 */

export interface EditingView {
  readonly tabs: typeof EDITING_TABS;
  readonly activeTab: EditingTabId;
  /** 仅素材页签非空（实测四页签带子筛选）。 */
  readonly materialFilters: typeof MATERIAL_FILTERS | null;
  readonly materialFilter: MaterialFilter;
  readonly searchKeyword: string;
  /** 仅音频/文字页签非空（实测子页签）。 */
  readonly subTabs: readonly string[] | null;
  readonly activeSubTab: string | null;
  readonly aspectRatio: AspectRatio;
  readonly aspectRatios: typeof ASPECT_RATIOS;
  readonly clips: readonly TimelineClip[];
  readonly selectedClipId: string | null;
  readonly durationMs: number;
  readonly playheadMs: number;
  readonly rulerMajorSeconds: number;
  readonly emptyTrackCopy: string | null;
  /** 空时间轴为实测禁用态；非空可用性未测，为 null 不编造。 */
  readonly toolbar: typeof EMPTY_TIMELINE_TOOLBAR | null;
  readonly undoSteps: number;
  readonly redoSteps: number;
  readonly overlayOpen: boolean;
}

export class EditTimelineUseCase {
  private readonly repository: EditingRepository;
  private projectId: string | null = null;
  private clips: TimelineClip[] = [];
  private activeTab: EditingTabId = DEFAULT_EDITING_TAB;
  private materialFilter: MaterialFilter = 'all';
  private searchKeyword = '';
  private subTabByTab = new Map<EditingTabId, string>();
  private aspectRatio: AspectRatio = DEFAULT_ASPECT_RATIO;
  private selectedClipId: string | null = null;
  private playheadMs = 0;
  private overlayOpen = false;
  private undoStack: TimelineClip[][] = [];
  private redoStack: TimelineClip[][] = [];
  private listeners: ((event: EditingEvent) => void)[] = [];

  constructor(repository: EditingRepository) {
    this.repository = repository;
  }

  onEvent(listener: (event: EditingEvent) => void): void {
    this.listeners.push(listener);
  }

  private emit(event: EditingEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  /** 打开项目剪辑：拉时间轴并校验（坏数据抛错），回到实测默认态。 */
  async load(projectId: string): Promise<EditingView> {
    const clips = await this.repository.loadTimeline(projectId);
    assertTimeline(clips);
    this.projectId = projectId;
    this.clips = sortClips(clips);
    this.activeTab = DEFAULT_EDITING_TAB;
    this.materialFilter = 'all';
    this.searchKeyword = '';
    this.subTabByTab.clear();
    this.aspectRatio = DEFAULT_ASPECT_RATIO;
    this.selectedClipId = null;
    this.playheadMs = 0;
    this.overlayOpen = false;
    this.undoStack = [];
    this.redoStack = [];
    return this.view();
  }

  selectTab(id: EditingTabId): EditingView {
    this.assertLoaded();
    if (!EDITING_TABS.some((t) => t.id === id)) {
      throw new Error(`unknown editing tab: ${id}`);
    }
    this.activeTab = id;
    return this.view();
  }

  /** 素材子筛选（全部/视频/图片/音频）；非素材页签调用抛错。 */
  setMaterialFilter(filter: MaterialFilter): EditingView {
    this.assertLoaded();
    if (!this.activeTabDef().materialSource) {
      throw new Error(`material filter not available on tab: ${this.activeTab}`);
    }
    if (!MATERIAL_FILTERS.some((f) => f.id === filter)) {
      throw new Error(`unknown material filter: ${filter}`);
    }
    this.materialFilter = filter;
    return this.view();
  }

  setSearchKeyword(keyword: string): EditingView {
    this.assertLoaded();
    this.searchKeyword = keyword;
    return this.view();
  }

  /** 音频/文字子页签切换；无子页签的页签调用抛错。 */
  selectSubTab(label: string): EditingView {
    this.assertLoaded();
    const subTabs = EDITING_SUBTABS[this.activeTab];
    if (!subTabs) throw new Error(`no subtabs on tab: ${this.activeTab}`);
    if (!subTabs.includes(label)) {
      throw new Error(`unknown subtab ${label} on tab: ${this.activeTab}`);
    }
    this.subTabByTab.set(this.activeTab, label);
    return this.view();
  }

  setAspectRatio(ratio: AspectRatio): EditingView {
    this.assertLoaded();
    if (!ASPECT_RATIOS.includes(ratio)) {
      throw new Error(`unknown aspect ratio: ${ratio}`);
    }
    this.aspectRatio = ratio;
    return this.view();
  }

  selectClip(id: string | null): EditingView {
    this.assertLoaded();
    if (id !== null && !this.clips.some((c) => c.id === id)) {
      throw new Error(`unknown clip id: ${id}`);
    }
    this.selectedClipId = id;
    return this.view();
  }

  /** 播放头定位，钳制到 [0, 总时长]（钳制为工程补全）。 */
  seek(ms: number): EditingView {
    this.assertLoaded();
    if (!Number.isFinite(ms)) throw new Error(`invalid playhead: ${ms}`);
    this.playheadMs = Math.min(
      Math.max(0, ms), timelineDurationMs(this.clips),
    );
    return this.view();
  }

  /**
   * 分割片段（Ctrl+B 语义）：切点须在片段内部（domain 校验），
   * 一步撤销、清 redo、发 ClipSplit；选中左段为推测。
   */
  splitClip(id: string, atMs: number, newId: string): EditingView {
    this.assertLoaded();
    const clip = this.clips.find((c) => c.id === id);
    if (!clip) throw new Error(`unknown clip id: ${id}`);
    const [left, right] = splitClipAt(clip, atMs, newId);
    const next = sortClips(
      this.clips.flatMap((c) => (c.id === id ? [left, right] : [c])),
    );
    assertTimeline(next);
    this.undoStack.push(this.clips);
    this.redoStack = [];
    this.clips = next;
    this.selectedClipId = left.id;
    this.emit({ type: 'ClipSplit', id, atMs });
    return this.view();
  }

  /** 在播放头处分割选中片段；无选中或切点不在内部时抛错不静默。 */
  splitAtPlayhead(newId: string): EditingView {
    this.assertLoaded();
    if (!this.selectedClipId) throw new Error('no clip selected to split');
    return this.splitClip(this.selectedClipId, this.playheadMs, newId);
  }

  undo(): EditingView {
    this.assertLoaded();
    const previous = this.undoStack.pop();
    if (!previous) return this.view();
    this.redoStack.push(this.clips);
    this.clips = previous;
    if (!this.clips.some((c) => c.id === this.selectedClipId)) {
      this.selectedClipId = null;
    }
    return this.view();
  }

  redo(): EditingView {
    this.assertLoaded();
    const next = this.redoStack.pop();
    if (!next) return this.view();
    this.undoStack.push(this.clips);
    this.clips = next;
    return this.view();
  }

  /** 弹窗/下拉打开态（画幅下拉、设置等）；Esc 语义见 handleEscape。 */
  setOverlayOpen(open: boolean): EditingView {
    this.assertLoaded();
    this.overlayOpen = open;
    return this.view();
  }

  /** Esc 只关弹窗下拉、不退出剪辑（实测）；返回是否关掉了浮层。 */
  handleEscape(): boolean {
    this.assertLoaded();
    if (!this.overlayOpen) return false;
    this.overlayOpen = false;
    return true;
  }

  /** 导出：参数未测，只发 ExportRequested，不发明设置、不下载。 */
  requestExport(): EditingView {
    this.assertLoaded();
    this.emit({ type: 'ExportRequested' });
    return this.view();
  }

  view(): EditingView {
    const tab = this.activeTabDef();
    const subTabs = EDITING_SUBTABS[this.activeTab] ?? null;
    const empty = isEmptyTimeline(this.clips);
    return {
      tabs: EDITING_TABS,
      activeTab: this.activeTab,
      materialFilters: tab.materialSource ? MATERIAL_FILTERS : null,
      materialFilter: this.materialFilter,
      searchKeyword: this.searchKeyword,
      subTabs,
      activeSubTab: subTabs
        ? this.subTabByTab.get(this.activeTab) ?? subTabs[0]
        : null,
      aspectRatio: this.aspectRatio,
      aspectRatios: ASPECT_RATIOS,
      clips: this.clips,
      selectedClipId: this.selectedClipId,
      durationMs: timelineDurationMs(this.clips),
      playheadMs: this.playheadMs,
      rulerMajorSeconds: RULER_MAJOR_SECONDS,
      emptyTrackCopy: empty ? EMPTY_TRACK_COPY : null,
      toolbar: empty ? EMPTY_TIMELINE_TOOLBAR : null,
      undoSteps: this.undoStack.length,
      redoSteps: this.redoStack.length,
      overlayOpen: this.overlayOpen,
    };
  }

  private activeTabDef() {
    return EDITING_TABS.find((t) => t.id === this.activeTab)!;
  }

  private assertLoaded(): void {
    if (this.projectId === null) throw new Error('timeline not loaded');
  }
}
