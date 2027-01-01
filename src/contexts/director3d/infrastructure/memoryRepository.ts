import {
  MODEL_QUOTA, usedModelQuota,
  type DirectorRepository, type SceneObject,
} from '../domain/index.ts';

/**
 * director3d infrastructure 适配器（本地内存实现，stacked 于
 * domain #17 / application #18）。
 *
 * InMemoryDirectorRepository 实现 domain 的 DirectorRepository 端口，
 * 按预演台节点 id 分开存场景对象，只做存储与隔离，不含编辑规则
 * （添加自动选中/撤销步数/配额计数/焦距锚点在 domain/application，
 * 依据 2027-01-01 07:30 原站只读实测，见 domain/scene.ts）。
 * 后续接本地持久化/API 时替换本文件实现，端口不变。
 *
 * 工程约定（非原站实测）：未知节点 load 返回空场景（新建预演台
 * 节点即空场景，空图层文案由 application 投影）；种子与 save 在
 * 写入前校验 id 唯一与模型配额（仅计 kind=model，上限 200），
 * 校验失败抛错且不半写入，坏数据不静默落盘；load/save 均深拷贝
 * （含 position），外部改动不回写仓储。保存时序/失败提示的原站
 * 表现未测，本层不发明重试或提示策略，错误原样上抛。
 */

const cloneObject = (object: SceneObject): SceneObject => ({
  ...object,
  position: { ...object.position },
});

export class InMemoryDirectorRepository implements DirectorRepository {
  private scenes: Map<string, SceneObject[]>;

  constructor(seed: Readonly<Record<string, readonly SceneObject[]>> = {}) {
    this.scenes = new Map(
      Object.entries(seed).map(([nodeId, objects]) => [
        nodeId,
        InMemoryDirectorRepository.validated(objects),
      ]),
    );
  }

  /** 读取节点场景；未知节点为空场景。返回深拷贝隔离。 */
  async loadScene(nodeId: string): Promise<SceneObject[]> {
    return (this.scenes.get(nodeId) ?? []).map(cloneObject);
  }

  /**
   * 整体保存节点场景（application 每次添加后落盘）：先校验
   * id 唯一/模型配额，失败抛错且保留旧场景，不半写入。
   */
  async saveScene(nodeId: string, objects: SceneObject[]): Promise<void> {
    this.scenes.set(nodeId, InMemoryDirectorRepository.validated(objects));
  }

  /** 已存场景的节点数（演示装配/诊断用）。 */
  get size(): number {
    return this.scenes.size;
  }

  private static validated(
    objects: readonly SceneObject[],
  ): SceneObject[] {
    const seen = new Set<string>();
    for (const object of objects) {
      if (seen.has(object.id)) {
        throw new Error(`duplicate scene object id: ${object.id}`);
      }
      seen.add(object.id);
    }
    const models = usedModelQuota({
      objects, selectedId: null, undoSteps: 0,
    });
    if (models > MODEL_QUOTA) {
      throw new Error(`model quota exhausted (${MODEL_QUOTA})`);
    }
    return objects.map(cloneObject);
  }
}
