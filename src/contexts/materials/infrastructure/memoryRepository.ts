import {
  assertAssetPlacement,
  type LibraryTab, type MaterialAsset, type MaterialsRepository,
} from '../domain/index.ts';

/**
 * materials infrastructure 适配器（本地内存实现，stacked 于 domain #9 /
 * application #10）。
 *
 * InMemoryMaterialsRepository 实现 domain 的 MaterialsRepository 端口，
 * 只做存储与隔离，不含浏览规则（两页签/七文件夹/筛选/空态在
 * domain/application）。结构依据 2027-01-01 原站只读实测，见
 * domain/library.ts；后续接本地持久化/API 时替换本文件实现，端口不变。
 *
 * 工程约定（非原站实测）：种子数据在构造时即校验归属自洽与 id 唯一，
 * 坏数据尽早抛错而不是等到呈现层；list 返回拷贝，外部改动不回写
 * 仓储内部状态。素材的增删改（上传/收藏/删除）原站未测，本适配器
 * 不发明写接口，只提供只读 list 与整体替换种子供演示装配。
 */

const cloneAsset = (asset: MaterialAsset): MaterialAsset => ({ ...asset });

export class InMemoryMaterialsRepository implements MaterialsRepository {
  private assets: MaterialAsset[];

  constructor(seed: readonly MaterialAsset[] = []) {
    this.assets = InMemoryMaterialsRepository.validated(seed);
  }

  /** 按页签列出素材（本项目 / 资产），返回拷贝与内部状态隔离。 */
  async list(tab: LibraryTab): Promise<MaterialAsset[]> {
    return this.assets.filter((a) => a.tab === tab).map(cloneAsset);
  }

  /** 整体替换种子（演示装配/刷新用）；校验规则与构造时一致。 */
  replaceAll(seed: readonly MaterialAsset[]): void {
    this.assets = InMemoryMaterialsRepository.validated(seed);
  }

  get size(): number {
    return this.assets.length;
  }

  private static validated(seed: readonly MaterialAsset[]): MaterialAsset[] {
    const seen = new Set<string>();
    for (const asset of seed) {
      assertAssetPlacement(asset);
      if (seen.has(asset.id)) {
        throw new Error(`duplicate material id: ${asset.id}`);
      }
      seen.add(asset.id);
    }
    return seed.map(cloneAsset);
  }
}
