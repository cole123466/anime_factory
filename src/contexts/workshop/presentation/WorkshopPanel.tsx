'use client';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/shared/icons/Icon';
import { BrowseWorkshopUseCase } from '../application';
import { InMemoryWorkshopRepository } from '../infrastructure';
import {
  DEMO_WORKSHOP_TOOLS, toWorkshopPanelView,
  type WorkshopPanelView, type WorkshopToolRow,
} from './workshopViewModel';

/**
 * workshop presentation 接线（stacked #16）：工坊面板只调用
 * BrowseWorkshopUseCase 并渲染 workshopViewModel，不内嵌目录规则。
 * 装配内存仓储（#15）+ 原创演示种子作组合根。实测形态：入口左栏
 * 四空心圆环、面板约 400×672 左侧浮动覆盖、标题+×+搜索「搜索功能」
 * 固定列表内滚、30 工具两列行高约 36、hover 右侧预览卡 258 宽、
 * 关闭三方式 toggle/Esc/×、配色居中弹窗 Esc 直回、视频超分选节点
 * 蓝色胶囊。未测：其余 28 工具去向（点击仅标注待校准）、配色弹窗
 * 内容、选节点参数面板、逐项图标（按组语义，待图标 PR 校准）；
 * shared 图标库 workshop 仍为扳手，与实测四圆环不符，单独图标 PR 修。
 */

/** 入口图标：2×2 四空心圆环、右下略小带小尾（实测形态，24 网格重绘）。 */
function FourRings() {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={1.75} aria-hidden>
      <circle cx="7.5" cy="7.5" r="3.4" /><circle cx="16.5" cy="7.5" r="3.4" />
      <circle cx="7.5" cy="16.5" r="3.4" /><circle cx="16.8" cy="16.8" r="2.7" />
      <path d="M18.6 18.6l1.8 1.8" strokeLinecap="round" />
    </svg>
  );
}

export function WorkshopPanel() {
  const useCase = useMemo(() => new BrowseWorkshopUseCase(
    new InMemoryWorkshopRepository(DEMO_WORKSHOP_TOOLS)), []);
  const [view, setView] = useState<WorkshopPanelView | null>(null);
  const [hovered, setHovered] = useState<WorkshopToolRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void useCase.load().then((v) => { if (alive) setView(toWorkshopPanelView(v)); });
    return () => { alive = false; };
  }, [useCase]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setView(toWorkshopPanelView(useCase.escape()));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [useCase]);
  if (view === null) return null;
  const show = (v: Parameters<typeof toWorkshopPanelView>[0]) =>
    setView(toWorkshopPanelView(v));
  const activate = (row: WorkshopToolRow) => {
    const result = useCase.activate(row.id);
    setNotice(result.activation === 'unmeasured'
      ? `「${row.name}」点击去向待校准` : null);
    show(result.view);
  };
  return (
    <div style={{ position: 'relative', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <button type="button" title="创作工坊" aria-label="创作工坊"
        aria-pressed={view.mode !== 'closed'}
        onClick={() => show(useCase.togglePanel())}
        style={{
          width: 44, height: 44, borderRadius: 999, border: 'none', cursor: 'pointer',
          display: 'grid', placeItems: 'center',
          background: view.mode !== 'closed' ? '#f2f2f3' : 'var(--surface)',
          color: view.mode !== 'closed' ? '#111' : 'var(--muted)',
        }}><FourRings /></button>
      {view.selectNodePrompt && (
        <div role="status" style={{
          display: 'flex', gap: 10, alignItems: 'center', padding: '8px 14px',
          borderRadius: 999, background: '#2563eb', color: '#fff', fontSize: 13,
        }}>
          {view.selectNodePrompt}
          <span style={{ opacity: 0.85 }}>上传视频</span>
          <button type="button" aria-label="取消选节点"
            onClick={() => show(useCase.escape())}
            style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'grid' }}>
            <Icon name="close" size={14} />
          </button>
        </div>
      )}
      {view.mode === 'list' && (
        <section aria-label="创作工坊" style={{
          width: 400, maxWidth: '92vw', height: 672, maxHeight: '88vh',
          display: 'flex', flexDirection: 'column',
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 16, padding: 16,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <strong style={{ fontSize: 15 }}>创作工坊</strong>
            <button type="button" aria-label="关闭创作工坊"
              onClick={() => show(useCase.closePanel())}
              style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', display: 'grid' }}>
              <Icon name="close" size={16} />
            </button>
          </div>
          <label style={{
            display: 'flex', alignItems: 'center', gap: 6, marginTop: 12,
            color: 'var(--muted)', border: '1px solid var(--border)',
            borderRadius: 999, padding: '6px 12px',
          }}>
            <Icon name="search" size={15} />
            <input aria-label="搜索功能" value={view.keyword} placeholder="搜索功能"
              onChange={(e) => show(useCase.search(e.target.value))}
              style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'inherit', font: 'inherit', fontSize: 13 }} />
            {view.keyword && (
              <button type="button" aria-label="清空搜索"
                onClick={() => show(useCase.clearSearch())}
                style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', display: 'grid', padding: 0 }}>
                <Icon name="close" size={13} />
              </button>
            )}
          </label>
          <div style={{ overflowY: 'auto', marginTop: 12, paddingRight: 2 }}>
            {view.emptyCopy && (
              <p style={{ color: 'var(--muted)', fontSize: 13, textAlign: 'center', padding: '32px 0' }}>
                {view.emptyCopy}
              </p>
            )}
            {view.sections.map((section) => (
              <div key={section.id} style={{ marginBottom: 14 }}>
                <h3 style={{ fontSize: 12, color: 'var(--muted)', margin: '0 0 6px', fontWeight: 500 }}>
                  {section.label}
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
                  {section.rows.map((row) => (
                    <button key={row.id} type="button"
                      onClick={() => activate(row)}
                      onMouseEnter={() => setHovered(row)}
                      onMouseLeave={() => setHovered(null)}
                      onFocus={() => setHovered(row)}
                      onBlur={() => setHovered(null)}
                      style={{
                        height: 36, display: 'flex', alignItems: 'center', gap: 8,
                        padding: '0 8px', borderRadius: 8, border: 'none', cursor: 'pointer',
                        textAlign: 'left', fontSize: 13,
                        background: hovered?.id === row.id ? 'rgba(255,255,255,0.08)' : 'transparent',
                        color: 'inherit',
                      }}>
                      <Icon name={row.icon} size={16} />{row.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {notice && <p role="status" style={{ fontSize: 12, color: 'var(--muted)', margin: '8px 0 0' }}>{notice}</p>}
        </section>
      )}
      {view.mode === 'list' && hovered && (
        <aside aria-hidden style={{
          width: 258, borderRadius: 12, overflow: 'hidden', flexShrink: 0,
          background: 'var(--surface)', border: '1px solid var(--border)',
        }}>
          <div style={{ height: 145, background: hovered.cover }} />
          <div style={{ padding: '10px 12px' }}>
            <strong style={{ fontSize: 13 }}>{hovered.name}</strong>
            <p style={{ fontSize: 12, color: 'var(--muted)', margin: '4px 0 0' }}>{hovered.description}</p>
          </div>
        </aside>
      )}
      {view.mode === 'modal' && (
        <div role="dialog" aria-modal="true" aria-label={view.activeToolName ?? '工具弹窗'}
          style={{
            width: 520, maxWidth: '92vw', minHeight: 240, borderRadius: 16, padding: 20,
            background: 'var(--surface)', border: '1px solid var(--border)',
          }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <strong style={{ fontSize: 15 }}>{view.activeToolName}</strong>
            <button type="button" aria-label="关闭弹窗"
              onClick={() => show(useCase.closePanel())}
              style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', display: 'grid' }}>
              <Icon name="close" size={16} />
            </button>
          </div>
          <p style={{ fontSize: 13, color: 'var(--muted)' }}>
            弹窗内容待下一切片校准（Esc 直回画布、不恢复工坊）。
          </p>
        </div>
      )}
    </div>
  );
}
