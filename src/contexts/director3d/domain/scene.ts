/**
 * 3D 预演台场景领域规则（纯 TS，无 React/Next 依赖）。结构来自
 * 2027-01-01 07:30 原站只读实测（登录态，未生成/未花费）：
 * - 对象四类：人物 / 机位 / 灯光 / 模型。模型库配额「已使用 N/200」，
 *   仅计场景模型（人物/机位/灯光不占配额）。
 * - 左栏工具两列，仅前四带快捷键角标：选择 W / 导航 Q / 移动 G /
 *   旋转 R（旧记录 Q/W/E/R 与本次冲突，以本次为准）。
 * - 每添加一个对象同步六处：名牌、图层（深蓝选中）、检查器、机位
 *   PiP、保存状态、撤销步数 +1；图层计数为顶层组数（本层以对象数
 *   近似，分组未测）。空图层文案「当前场景暂无内容」。
 * - 检查器默认值：人物身高 1.70m；机位焦距 50mm（FOV 24.4°），
 *   步进至 85mm 时 FOV 16.1° 且 PiP 标签同步、视锥收窄；灯光强度
 *   1.00、光束 45°，点击直加并命名「主光1」；模型缩放 1.000、
 *   等比缩放开。
 * 未测/待校准：焦距步进档位全表（仅 50/85 两锚点，下方不编造
 * 中间档 FOV）、生成空间消耗、动作应用、轨迹关键帧、数值手输
 * 校验、模型库总量、对象分组与图层拖拽排序。
 */

export type SceneObjectKind = 'person' | 'camera' | 'light' | 'model';

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface SceneObject {
  readonly id: string;
  readonly kind: SceneObjectKind;
  readonly name: string;
  readonly position: Vec3;
  readonly rotationY: number;
}

/** 模型库配额上限（实测 200，仅计场景模型）。 */
export const MODEL_QUOTA = 200;

/** 空图层文案（实测）。 */
export const EMPTY_LAYER_LABEL = '当前场景暂无内容';

/** 左栏前四工具快捷键角标（实测，其余工具无角标）。 */
export const DIRECTOR_TOOL_KEYS = [
  { id: 'select', label: '选择', key: 'W' },
  { id: 'navigate', label: '导航', key: 'Q' },
  { id: 'move', label: '移动', key: 'G' },
  { id: 'rotate', label: '旋转', key: 'R' },
] as const;

/** 检查器默认值（实测）。 */
export const INSPECTOR_DEFAULTS = {
  person: { heightM: 1.7 },
  camera: { focalMm: 50 },
  light: { intensity: 1, beamDeg: 45 },
  model: { scale: 1, uniformScale: true },
} as const;

/** 焦距→FOV 实测锚点；未测档位返回 null，不编造换算。 */
export const MEASURED_FOCAL_FOV: readonly { focalMm: number; fovDeg: number }[] = [
  { focalMm: 50, fovDeg: 24.4 },
  { focalMm: 85, fovDeg: 16.1 },
];

export function fovForFocal(focalMm: number): number | null {
  return MEASURED_FOCAL_FOV.find((a) => a.focalMm === focalMm)?.fovDeg ?? null;
}

export interface Scene {
  readonly objects: readonly SceneObject[];
  readonly selectedId: string | null;
  /** 撤销步数：每添加一个对象 +1（实测同步项之一）。 */
  readonly undoSteps: number;
}

export const emptyScene: Scene = { objects: [], selectedId: null, undoSteps: 0 };

export type DirectorEvent =
  | { type: 'ObjectPlaced'; id: string; kind: SceneObjectKind }
  | { type: 'ObjectSelected'; id: string }
  | { type: 'CameraFocalChanged'; id: string; focalMm: number };

/** 已用模型配额：仅 kind=model 计数（实测）。 */
export function usedModelQuota(scene: Scene): number {
  return scene.objects.filter((o) => o.kind === 'model').length;
}

export function quotaLabel(scene: Scene): string {
  return `已使用 ${usedModelQuota(scene)}/${MODEL_QUOTA}`;
}

/** 灯光直加命名「主光N」（实测首盏为主光1，序号递增为推测待校准）。 */
export function nextLightName(scene: Scene): string {
  const n = scene.objects.filter((o) => o.kind === 'light').length;
  return `主光${n + 1}`;
}

/**
 * 添加对象：新对象自动选中（图层深蓝选中/检查器同步的领域前提），
 * 撤销步数 +1。id 重复或模型配额已满时抛错，不静默丢弃。
 */
export function addObject(
  scene: Scene,
  object: SceneObject,
): { scene: Scene; event: DirectorEvent } {
  if (scene.objects.some((o) => o.id === object.id)) {
    throw new Error(`duplicate scene object id: ${object.id}`);
  }
  if (object.kind === 'model' && usedModelQuota(scene) >= MODEL_QUOTA) {
    throw new Error(`model quota exhausted (${MODEL_QUOTA})`);
  }
  return {
    scene: {
      objects: [...scene.objects, object],
      selectedId: object.id,
      undoSteps: scene.undoSteps + 1,
    },
    event: { type: 'ObjectPlaced', id: object.id, kind: object.kind },
  };
}

/** 选中对象（图层/视口/检查器共用同一选中态）；未知 id 抛错。 */
export function selectObject(
  scene: Scene,
  id: string,
): { scene: Scene; event: DirectorEvent } {
  if (!scene.objects.some((o) => o.id === id)) {
    throw new Error(`unknown scene object id: ${id}`);
  }
  return {
    scene: { ...scene, selectedId: id },
    event: { type: 'ObjectSelected', id },
  };
}

/** 图层计数：顶层组数（实测）；分组未测，本层以对象数计。 */
export function layerCount(scene: Scene): number {
  return scene.objects.length;
}

export interface DirectorRepository {
  loadScene(nodeId: string): Promise<SceneObject[]>;
  saveScene(nodeId: string, objects: SceneObject[]): Promise<void>;
}
