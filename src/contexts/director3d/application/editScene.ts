import {
  EMPTY_LAYER_LABEL, INSPECTOR_DEFAULTS, addObject, emptyScene, fovForFocal,
  layerCount, nextLightName, quotaLabel, selectObject, usedModelQuota,
  type DirectorEvent, type DirectorRepository, type Scene, type SceneObject,
  type SceneObjectKind, type Vec3,
} from '../domain/index.ts';

/**
 * 3D 预演台场景编辑用例（application 层）：编排 domain 场景规则与
 * 仓储端口，不碰 React/UI 与具体存储。依赖 domain 切片 #17（已合并），
 * 本 PR 只加 application 层，infrastructure 适配器与 presentation
 * 接线为后续 stacked 切片。
 *
 * 实测行为（2027-01-01 07:30 原站只读实测，见 domain/scene.ts）：
 * - 每添加一个对象同步六处：名牌、图层（深蓝选中）、检查器、机位
 *   PiP、保存状态、撤销步数 +1。本层以单一 SceneView 一次投影
 *   objects/selected/inspector/pip/saveState/undoSteps，保证同帧一致。
 * - 灯光点击直加并命名「主光1」；机位从当前视角创建、默认焦距
 *   50mm，步进 85mm 时 FOV 16.1° 且 PiP 标签同步；模型配额
 *   「已使用 N/200」仅计模型；空图层「当前场景暂无内容」。
 * 推测/工程补全（不冒充实测）：多机位时 PiP 跟随最近创建/选中的
 * 机位；保存为异步落盘、期间 saveState='saving'、完成回 'saved'
 * （顶栏「保存中/已保存」文案实测，时序未测）；load 后默认选中
 * 最后一个对象（重开选中态未测）；焦距只接受正数、未测档位
 * fov=null 不编造换算。
 */

export type SaveState = 'saved' | 'saving';

export interface InspectorView {
  readonly objectId: string;
  readonly kind: SceneObjectKind;
  /** 检查器默认值（实测），按 kind 取对应一组。 */
  readonly defaults: (typeof INSPECTOR_DEFAULTS)[SceneObjectKind];
  /** 仅机位：当前焦距与 FOV（未测档位 fov=null）。 */
  readonly focalMm: number | null;
  readonly fovDeg: number | null;
}

export interface SceneView {
  readonly objects: readonly SceneObject[];
  readonly selectedId: string | null;
  readonly inspector: InspectorView | null;
  /** PiP 监视的机位 id；无机位为 null（建机位出 PiP 为实测）。 */
  readonly pipCameraId: string | null;
  readonly pipLabel: string | null;
  readonly quotaLabel: string;
  readonly usedModelQuota: number;
  readonly layerCount: number;
  readonly emptyLayerLabel: string | null;
  readonly undoSteps: number;
  readonly saveState: SaveState;
}

export interface PlaceInput {
  readonly id: string;
  readonly kind: SceneObjectKind;
  /** 灯光可省略，由 domain 规则命名「主光N」；其余 kind 必填。 */
  readonly name?: string;
  readonly position?: Vec3;
  readonly rotationY?: number;
}

export class EditSceneUseCase {
  private readonly repository: DirectorRepository;
  private nodeId: string | null = null;
  private scene: Scene = emptyScene;
  private focalByCamera = new Map<string, number>();
  private pipCameraId: string | null = null;
  private saveState: SaveState = 'saved';
  private listeners: ((event: DirectorEvent) => void)[] = [];

  constructor(repository: DirectorRepository) {
    this.repository = repository;
  }

  onEvent(listener: (event: DirectorEvent) => void): void {
    this.listeners.push(listener);
  }

  private emit(event: DirectorEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  /** 打开预演台节点：拉场景并校验 id 唯一/配额，坏数据抛错不静默吞。 */
  async load(nodeId: string): Promise<SceneView> {
    const objects = await this.repository.loadScene(nodeId);
    let scene = emptyScene;
    for (const object of objects) {
      // 复用 domain 添加规则做校验，但 load 不计撤销步数。
      scene = { ...addObject(scene, object).scene, undoSteps: 0 };
    }
    this.nodeId = nodeId;
    this.scene = scene;
    this.focalByCamera = new Map(
      objects.filter((o) => o.kind === 'camera')
        .map((o) => [o.id, INSPECTOR_DEFAULTS.camera.focalMm]),
    );
    const cameras = objects.filter((o) => o.kind === 'camera');
    this.pipCameraId = cameras.at(-1)?.id ?? null;
    this.saveState = 'saved';
    return this.view();
  }

  /**
   * 添加对象（人物/机位/灯光/模型）：自动选中、撤销步数 +1、异步
   * 落盘，六处同步由返回的 SceneView 一次投影。未 load 先抛错。
   */
  async place(input: PlaceInput): Promise<SceneView> {
    this.assertLoaded();
    const name = input.name
      ?? (input.kind === 'light' ? nextLightName(this.scene) : undefined);
    if (!name) throw new Error(`name is required for kind: ${input.kind}`);
    const object: SceneObject = {
      id: input.id,
      kind: input.kind,
      name,
      position: input.position ?? { x: 0, y: 0, z: 0 },
      rotationY: input.rotationY ?? 0,
    };
    const { scene, event } = addObject(this.scene, object);
    this.scene = scene;
    if (input.kind === 'camera') {
      this.focalByCamera.set(input.id, INSPECTOR_DEFAULTS.camera.focalMm);
      this.pipCameraId = input.id;
    }
    this.emit(event);
    await this.persist();
    return this.view();
  }

  /** 选中对象：图层/视口/检查器共用同一选中态；选中机位时 PiP 跟随（推测）。 */
  select(id: string): SceneView {
    this.assertLoaded();
    const { scene, event } = selectObject(this.scene, id);
    this.scene = scene;
    if (scene.objects.find((o) => o.id === id)?.kind === 'camera') {
      this.pipCameraId = id;
    }
    this.emit(event);
    return this.view();
  }

  /**
   * 机位焦距步进：FOV 只在实测锚点（50→24.4°、85→16.1°）有值，
   * 未测档位 fov=null、PiP 标签只显焦距，不编造换算。
   */
  setCameraFocal(id: string, focalMm: number): SceneView {
    this.assertLoaded();
    const object = this.scene.objects.find((o) => o.id === id);
    if (!object) throw new Error(`unknown scene object id: ${id}`);
    if (object.kind !== 'camera') {
      throw new Error(`focal length only applies to cameras: ${id}`);
    }
    if (!Number.isFinite(focalMm) || focalMm <= 0) {
      throw new Error(`invalid focal length: ${focalMm}`);
    }
    this.focalByCamera.set(id, focalMm);
    this.pipCameraId = id;
    this.emit({ type: 'CameraFocalChanged', id, focalMm });
    return this.view();
  }

  view(): SceneView {
    const selected = this.scene.objects
      .find((o) => o.id === this.scene.selectedId) ?? null;
    const pipFocal = this.pipCameraId
      ? this.focalByCamera.get(this.pipCameraId) ?? null
      : null;
    return {
      objects: this.scene.objects,
      selectedId: this.scene.selectedId,
      inspector: selected ? {
        objectId: selected.id,
        kind: selected.kind,
        defaults: INSPECTOR_DEFAULTS[selected.kind],
        focalMm: selected.kind === 'camera'
          ? this.focalByCamera.get(selected.id) ?? null
          : null,
        fovDeg: selected.kind === 'camera'
          ? fovForFocal(this.focalByCamera.get(selected.id) ?? NaN)
          : null,
      } : null,
      pipCameraId: this.pipCameraId,
      pipLabel: pipFocal === null ? null
        : fovForFocal(pipFocal) === null
          ? `${pipFocal}mm`
          : `${pipFocal}mm · FOV ${fovForFocal(pipFocal)}°`,
      quotaLabel: quotaLabel(this.scene),
      usedModelQuota: usedModelQuota(this.scene),
      layerCount: layerCount(this.scene),
      emptyLayerLabel: this.scene.objects.length === 0
        ? EMPTY_LAYER_LABEL
        : null,
      undoSteps: this.scene.undoSteps,
      saveState: this.saveState,
    };
  }

  private assertLoaded(): void {
    if (this.nodeId === null) throw new Error('scene not loaded');
  }

  private async persist(): Promise<void> {
    this.saveState = 'saving';
    try {
      await this.repository.saveScene(this.nodeId!, [...this.scene.objects]);
      this.saveState = 'saved';
    } catch (error) {
      // 落盘失败保留 saving 态透出，不假装已保存。
      throw error;
    }
  }
}
