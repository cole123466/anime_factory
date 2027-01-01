'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/shared/icons/Icon';
import { EditSceneUseCase } from '../application';
import { InMemoryDirectorRepository } from '../infrastructure';
import type { SceneObjectKind } from '../domain';
import {
  DIRECTOR_TOOLS, FOCAL_ANCHORS, KIND_ICONS, KIND_LABELS,
  toScenePanelView, type ScenePanelView,
} from './sceneViewModel';

/**
 * director3d presentation 接线（stacked #20）：预演台面板只调用
 * EditSceneUseCase 并渲染 sceneViewModel，不内嵌场景规则；装配内存
 * 仓储（#19）作组合根，演示节点 id 固定。实测形态：顶栏约 45
 * （撤销步数/保存态/白色生成空间）、左栏 88 两列前四角标 W/Q/G/R
 * 选中白底黑图、右面板展开 322（图层行高 40 深蓝选中+检查器）、
 * 空图层文案、配额「已使用 N/200」、建机位出 PiP 280×190、焦距
 * 50→85mm 标签与视锥同步。未测/待校准：真实 3D 视口渲染（此处
 * 网格+名牌俯视投影近似）、模型库/动作库弹窗、生成空间消耗
 * （点击只标注）、焦距中间档、轨迹面板、对象拖拽 gizmo。
 */

const ADD_KINDS: SceneObjectKind[] = ['person', 'camera', 'light', 'model'];
const btn = {
  border: 'none', cursor: 'pointer', font: 'inherit',
} as const;

export function DirectorPanel() {
  const useCase = useMemo(
    () => new EditSceneUseCase(new InMemoryDirectorRepository()), []);
  const [view, setView] = useState<ScenePanelView | null>(null);
  const [tool, setTool] = useState<string>('select');
  const [panelOpen, setPanelOpen] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const counter = useRef(0);
  useEffect(() => {
    let alive = true;
    void useCase.load('demo-director-node')
      .then((v) => { if (alive) setView(toScenePanelView(v)); });
    return () => { alive = false; };
  }, [useCase]);
  if (view === null) return null;
  const show = (v: Parameters<typeof toScenePanelView>[0]) =>
    setView(toScenePanelView(v));
  const add = async (kind: SceneObjectKind) => {
    counter.current += 1;
    const n = counter.current;
    // 灯光省略 name 走 domain「主光N」命名；其余演示名原创编号。
    show(await useCase.place({
      id: `${kind}-${n}`, kind,
      name: kind === 'light' ? undefined : `${KIND_LABELS[kind]}${n}`,
      position: { x: (n % 5) - 2, y: 0, z: Math.floor(n / 5) - 1 },
    }));
    setNotice(null);
  };
  const selectedCamera = view.inspector?.focalMm !== null
    && view.inspector !== null
    ? view.layers.find((l) => l.selected)?.id : undefined;
  return (
    <section aria-label="3D 预演台" style={{
      border: '1px solid var(--border)', borderRadius: 16, overflow: 'hidden',
      background: 'var(--surface)', maxWidth: 980,
    }}>
      <div style={{
        height: 45, display: 'flex', alignItems: 'center', gap: 14,
        padding: '0 14px', borderBottom: '1px solid var(--border)', fontSize: 13,
      }}>
        <strong>预演台</strong>
        <span style={{ color: 'var(--muted)' }}>{view.undoLabel}</span>
        <span style={{ color: 'var(--muted)' }}>{view.saveLabel}</span>
        <span style={{ color: 'var(--muted)' }}>{view.quotaLabel}</span>
        <button type="button" style={{
          ...btn, marginLeft: 'auto', background: '#f2f2f3', color: '#111',
          borderRadius: 999, padding: '6px 14px', fontSize: 13,
        }} onClick={() => setNotice('生成空间消耗待校准，未发明成本')}>
          生成空间
        </button>
      </div>
      <div style={{ display: 'flex', minHeight: 420 }}>
        <nav aria-label="预演台工具" style={{
          width: 88, flexShrink: 0, padding: 8,
          display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4,
          alignContent: 'start', borderRight: '1px solid var(--border)',
        }}>
          {DIRECTOR_TOOLS.map((t) => (
            <button key={t.id} type="button" aria-pressed={tool === t.id}
              onClick={() => setTool(t.id)} style={{
                ...btn, position: 'relative', borderRadius: 10, padding: '8px 0 6px',
                display: 'grid', justifyItems: 'center', gap: 2, fontSize: 11,
                background: tool === t.id ? '#f2f2f3' : 'transparent',
                color: tool === t.id ? '#111' : 'var(--muted)',
              }}>
              <Icon name={t.id === 'navigate' ? 'swap' : t.id === 'move' ? 'tidy' : t.id === 'rotate' ? 'history' : 'check'} size={17} />
              {t.label}
              <span aria-hidden style={{
                position: 'absolute', top: 3, right: 5, fontSize: 9, opacity: 0.7,
              }}>{t.key}</span>
            </button>
          ))}
          {ADD_KINDS.map((kind) => (
            <button key={kind} type="button"
              aria-label={`添加${KIND_LABELS[kind]}`}
              onClick={() => void add(kind)} style={{
                ...btn, borderRadius: 10, padding: '8px 0 6px',
                display: 'grid', justifyItems: 'center', gap: 2, fontSize: 11,
                background: 'transparent', color: 'var(--muted)',
              }}>
              <Icon name={KIND_ICONS[kind]} size={17} />
              {KIND_LABELS[kind]}
            </button>
          ))}
        </nav>
        <div style={{
          flex: 1, position: 'relative', minWidth: 0,
          background:
            'linear-gradient(rgba(255,255,255,0.05) 1px,transparent 1px),' +
            'linear-gradient(90deg,rgba(255,255,255,0.05) 1px,transparent 1px),' +
            'radial-gradient(ellipse at 50% 40%,#1d1d22,#101013)',
          backgroundSize: '36px 36px,36px 36px,100% 100%',
        }}>
          {view.nameplates.map((p) => (
            <button key={p.id} type="button" aria-label={`选中${p.name}`}
              onClick={() => show(useCase.select(p.id))} style={{
                ...btn, position: 'absolute', transform: 'translate(-50%,-50%)',
                left: `${p.leftPct}%`, top: `${p.topPct}%`,
                display: 'flex', alignItems: 'center', gap: 5,
                padding: '4px 9px', borderRadius: 999, fontSize: 12,
                background: 'rgba(20,20,24,0.85)', color: 'var(--text)',
                outline: p.selected ? '1.5px solid #4f7cff' : '1px solid var(--border)',
              }}>
              <Icon name={p.icon} size={14} />{p.name}
            </button>
          ))}
          {view.pip && (
            <aside aria-label="机位监视" style={{
              position: 'absolute', right: 12, bottom: 12, width: 280,
              maxWidth: '70%', height: 190, borderRadius: 12, overflow: 'hidden',
              border: '1px solid var(--border)', background: '#141419',
            }}>
              {view.pip.frustumScale !== null && (
                <div aria-hidden style={{
                  position: 'absolute', inset: 0, margin: 'auto',
                  width: `${Math.round(view.pip.frustumScale * 100)}%`, height: '100%',
                  borderLeft: '1px dashed rgba(255,255,255,0.35)',
                  borderRight: '1px dashed rgba(255,255,255,0.35)',
                  transition: 'width 160ms ease',
                }} />
              )}
              <span style={{
                position: 'absolute', left: 10, bottom: 8, fontSize: 12,
                background: 'rgba(0,0,0,0.55)', padding: '2px 8px', borderRadius: 999,
              }}>{view.pip.label}</span>
            </aside>
          )}
        </div>
        {panelOpen ? (
          <aside aria-label="图层与检查器" style={{
            width: 322, flexShrink: 0, borderLeft: '1px solid var(--border)',
            padding: 12, display: 'flex', flexDirection: 'column', gap: 10,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', fontSize: 13 }}>
              <strong>场景图层 · {view.layerCount}</strong>
              <button type="button" aria-label="折叠右面板"
                onClick={() => setPanelOpen(false)} style={{
                  ...btn, marginLeft: 'auto', background: 'none',
                  color: 'var(--muted)', display: 'grid',
                }}><Icon name="arrow-right" size={15} /></button>
            </div>
            {view.emptyLayerLabel && (
              <p style={{ color: 'var(--muted)', fontSize: 13, textAlign: 'center', padding: '18px 0' }}>
                {view.emptyLayerLabel}
              </p>
            )}
            <div>
              {view.layers.map((l) => (
                <button key={l.id} type="button" aria-pressed={l.selected}
                  onClick={() => show(useCase.select(l.id))} style={{
                    ...btn, width: '100%', height: 40, display: 'flex',
                    alignItems: 'center', gap: 8, padding: '0 10px',
                    borderRadius: 8, fontSize: 13, textAlign: 'left',
                    background: l.selected ? '#1d3a8f' : 'transparent',
                    color: 'var(--text)',
                  }}>
                  <Icon name={l.icon} size={16} />{l.name}
                </button>
              ))}
            </div>
            {view.inspector && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                <strong style={{ fontSize: 13 }}>{view.inspector.title}</strong>
                {view.inspector.fields.map((f) => (
                  <div key={f.label} style={{
                    display: 'flex', justifyContent: 'space-between',
                    fontSize: 13, padding: '5px 0', color: 'var(--muted)',
                  }}>
                    <span>{f.label}</span>
                    <span style={{ color: 'var(--text)' }}>{f.value}</span>
                  </div>
                ))}
                {selectedCamera && (
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                    {FOCAL_ANCHORS.map((mm) => (
                      <button key={mm} type="button"
                        aria-pressed={view.inspector?.focalMm === mm}
                        onClick={() => show(useCase.setCameraFocal(selectedCamera, mm))}
                        style={{
                          ...btn, borderRadius: 999, padding: '5px 12px', fontSize: 12,
                          background: view.inspector?.focalMm === mm
                            ? '#f2f2f3' : 'rgba(255,255,255,0.08)',
                          color: view.inspector?.focalMm === mm ? '#111' : 'var(--text)',
                        }}>{mm}mm</button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {notice && <p role="status" style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>{notice}</p>}
          </aside>
        ) : (
          <button type="button" aria-label="展开右面板"
            onClick={() => setPanelOpen(true)} style={{
              ...btn, width: 36, flexShrink: 0, background: 'transparent',
              color: 'var(--muted)', borderLeft: '1px solid var(--border)',
              display: 'grid', placeItems: 'start center', paddingTop: 12,
            }}><Icon name="arrow-down" size={15} /></button>
        )}
      </div>
    </section>
  );
}
