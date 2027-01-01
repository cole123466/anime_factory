import type { IconName } from '@/shared/icons/Icon';
import { DIRECTOR_TOOL_KEYS, type SceneObjectKind } from '../domain/index.ts';
import type { SceneView } from '../application/index.ts';

/**
 * director3d presentation 视图模型（stacked #20，依赖 domain #17 /
 * application #18 / infrastructure #19）：把用例 SceneView 投影成组件
 * 直接渲染的字段，六处同步（名牌/图层/检查器/PiP/保存/撤销）只读
 * 同一份投影。实测形态见 domain/scene.ts：左栏 88 宽两列、前四工具
 * 角标 选择W/导航Q/移动G/旋转R、右面板展开 322、图层行高 40 深蓝
 * 选中、空图层「当前场景暂无内容」、配额「已使用 N/200」仅计模型、
 * 检查器默认值（身高 1.70m / 焦距 50mm·FOV24.4°→85mm·16.1° /
 * 强度 1.00·光束 45° / 缩放 1.000 等比开）、建机位出 PiP。
 * 推测/待校准：视口名牌的俯视投影坐标（真实 3D 渲染未迁移）、
 * PiP 停靠位置、焦距中间档（只给 50/85 实测锚点按钮，不编造档位）、
 * 生成空间消耗（点击只标注待校准，不发明成本）。
 */

export const KIND_ICONS: Record<SceneObjectKind, IconName> = {
  person: 'person', camera: 'camera', light: 'light', model: 'model',
};

export const KIND_LABELS: Record<SceneObjectKind, string> = {
  person: '人物', camera: '机位', light: '灯光', model: '模型',
};

/** 左栏前四工具（实测角标）；其余添加入口在面板内单独成组。 */
export const DIRECTOR_TOOLS = DIRECTOR_TOOL_KEYS;

/** 焦距只提供实测锚点两档，中间档位未测不编造。 */
export const FOCAL_ANCHORS = [50, 85] as const;

const clampPct = (v: number) => Math.min(94, Math.max(6, v));

export interface ScenePanelView {
  readonly saveLabel: string;
  readonly undoLabel: string;
  readonly quotaLabel: string;
  readonly layerCount: number;
  readonly emptyLayerLabel: string | null;
  readonly layers: readonly {
    id: string; name: string; kind: SceneObjectKind;
    icon: IconName; selected: boolean;
  }[];
  /** 视口名牌：俯视投影近似（x→横、z→纵），选中蓝框。 */
  readonly nameplates: readonly {
    id: string; name: string; icon: IconName; selected: boolean;
    leftPct: number; topPct: number;
  }[];
  readonly inspector: {
    title: string;
    fields: readonly { label: string; value: string }[];
    /** 仅机位检查器给出焦距锚点按钮与当前值。 */
    focalMm: number | null;
  } | null;
  readonly pip: { label: string; frustumScale: number | null } | null;
}

function inspectorFields(view: SceneView): { label: string; value: string }[] {
  const ins = view.inspector;
  if (!ins) return [];
  switch (ins.kind) {
    case 'person': {
      const d = ins.defaults as { heightM: number };
      return [{ label: '身高', value: `${d.heightM.toFixed(2)}m` }];
    }
    case 'camera':
      return [
        { label: '焦距', value: ins.focalMm === null ? '—' : `${ins.focalMm}mm` },
        { label: 'FOV', value: ins.fovDeg === null ? '待校准' : `${ins.fovDeg}°` },
      ];
    case 'light': {
      const d = ins.defaults as { intensity: number; beamDeg: number };
      return [
        { label: '强度', value: d.intensity.toFixed(2) },
        { label: '光束', value: `${d.beamDeg}°` },
      ];
    }
    case 'model': {
      const d = ins.defaults as { scale: number; uniformScale: boolean };
      return [
        { label: '缩放', value: d.scale.toFixed(3) },
        { label: '等比缩放', value: d.uniformScale ? '开' : '关' },
      ];
    }
  }
}

export function toScenePanelView(view: SceneView): ScenePanelView {
  const selected = view.objects.find((o) => o.id === view.selectedId);
  const pipFov = view.pipLabel?.match(/FOV ([\d.]+)°/)?.[1];
  return {
    saveLabel: view.saveState === 'saving' ? '保存中' : '已保存',
    undoLabel: `撤销 ${view.undoSteps} 步`,
    quotaLabel: view.quotaLabel,
    layerCount: view.layerCount,
    emptyLayerLabel: view.emptyLayerLabel,
    layers: view.objects.map((o) => ({
      id: o.id, name: o.name, kind: o.kind,
      icon: KIND_ICONS[o.kind], selected: o.id === view.selectedId,
    })),
    nameplates: view.objects.map((o) => ({
      id: o.id, name: o.name, icon: KIND_ICONS[o.kind],
      selected: o.id === view.selectedId,
      leftPct: clampPct(50 + o.position.x * 8),
      topPct: clampPct(50 + o.position.z * 8),
    })),
    inspector: view.inspector && selected ? {
      title: `${KIND_LABELS[selected.kind]} · ${selected.name}`,
      fields: inspectorFields(view),
      focalMm: view.inspector.focalMm,
    } : null,
    pip: view.pipLabel ? {
      label: view.pipLabel,
      // 视锥宽按实测 FOV 相对 50mm 锚点缩放；未测档位不画视锥。
      frustumScale: pipFov ? Number(pipFov) / 24.4 : null,
    } : null,
  };
}
