'use client';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/shared/icons/Icon';
import { BrowseLibraryUseCase } from '../application';
import { InMemoryMaterialsRepository } from '../infrastructure';
import type { AssetSection, KindFilter, LibraryTab } from '../domain/index.ts';
import { DEMO_MATERIALS, toLibraryPanelView, type LibraryPanelView } from './libraryViewModel';

/**
 * materials presentation 接线（stacked #12）：素材库面板只调用
 * BrowseLibraryUseCase 并渲染 libraryViewModel，不内嵌浏览规则。
 * 装配内存仓储（#11）+ 原创演示种子作组合根。实测结构：两页签
 * 本项目/资产、七预置文件夹、收藏/我的素材、八档类型筛选、七类
 * 素材图标（24 网格 SVG）。空态文案/计数角标为推测待校准；
 * 排序/多选/选择器/上传收藏删除未测，不发明。
 */

const chip = (active: boolean): React.CSSProperties => ({
  padding: '4px 10px', borderRadius: 999, cursor: 'pointer',
  border: '1px solid var(--border)', fontSize: 13,
  background: active ? '#f2f2f3' : 'transparent',
  color: active ? '#111' : 'var(--muted)',
});

export function MaterialsLibraryPanel() {
  const useCase = useMemo(
    () => new BrowseLibraryUseCase(new InMemoryMaterialsRepository(DEMO_MATERIALS)), []);
  const [view, setView] = useState<LibraryPanelView | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void useCase.load().then((v) => { if (alive) setView(toLibraryPanelView(v)); });
    return () => { alive = false; };
  }, [useCase]);
  if (view === null) {
    return <section aria-label="素材库" style={{ color: 'var(--muted)' }}>素材库加载中…</section>;
  }
  const show = (v: Parameters<typeof toLibraryPanelView>[0]) => setView(toLibraryPanelView(v));
  const isProject = view.tabs.find((t) => t.active)?.id === 'project';
  return (
    <section aria-label="素材库" style={{
      background: 'var(--surface)', border: '1px solid var(--border)',
      borderRadius: 16, padding: 16, maxWidth: 760,
    }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        {view.tabs.map((t) => (
          <button key={t.id} type="button" aria-pressed={t.active} style={chip(t.active)}
            onClick={() => show(useCase.switchTab(t.id as LibraryTab))}>{t.label}</button>
        ))}
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto', color: 'var(--muted)' }}>
          <Icon name="search" size={16} />
          <input aria-label="搜索素材" value={view.keyword} placeholder="搜索素材"
            onChange={(e) => show(useCase.setKeyword(e.target.value))}
            style={{ background: 'transparent', border: '1px solid var(--border)', borderRadius: 999, padding: '4px 10px', color: 'inherit', font: 'inherit', fontSize: 13 }} />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 16, marginTop: 14, alignItems: 'flex-start' }}>
        <nav aria-label={isProject ? '预置文件夹' : '资产分区'} style={{ display: 'grid', gap: 2, minWidth: 132 }}>
          {view.scopes.map((s) => (
            <button key={s.id} type="button" aria-pressed={s.active}
              onClick={() => show(isProject
                ? useCase.openFolder(s.active ? null : s.id)
                : useCase.openSection(s.active ? null : (s.id as AssetSection)))}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left',
                padding: '6px 8px', borderRadius: 8, border: 'none', cursor: 'pointer',
                background: s.active ? '#f2f2f3' : 'transparent',
                color: s.active ? '#111' : 'var(--muted)', fontSize: 13,
              }}>
              <Icon name="folder" size={16} />{s.label}
              <span style={{ marginLeft: 'auto', opacity: 0.7 }}>{s.count}</span>
            </button>
          ))}
        </nav>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {view.filters.map((f) => (
              <button key={f.id} type="button" aria-pressed={f.active} style={chip(f.active)}
                onClick={() => show(useCase.setFilter(f.id as KindFilter))}>{f.label}</button>
            ))}
          </div>
          {view.emptyCopy !== null ? (
            <div style={{ padding: '28px 0', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
              <p>{view.emptyCopy}</p>
              {view.showClearFilters && (
                <button type="button" style={chip(false)}
                  onClick={() => show(useCase.clearFilters())}>清除筛选</button>
              )}
            </div>
          ) : (
            <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(120px,1fr))', gap: 10 }}>
              {view.cards.map((c) => (
                <li key={c.id}>
                  <button type="button" aria-pressed={selected === c.id}
                    onClick={() => { useCase.select(c.id); setSelected(c.id); }}
                    style={{
                      width: '100%', textAlign: 'left', cursor: 'pointer', padding: 0,
                      background: 'transparent', color: 'inherit',
                      border: selected === c.id ? '1px solid #f2f2f3' : '1px solid var(--border)',
                      borderRadius: 12, overflow: 'hidden',
                    }}>
                    <span aria-hidden style={{ display: 'grid', placeItems: 'center', height: 72, background: c.cover, color: '#e8e8ec' }}>
                      <Icon name={c.icon} size={24} />
                    </span>
                    <span style={{ display: 'block', padding: '6px 8px', fontSize: 12 }}>
                      {c.name}<span style={{ color: 'var(--muted)' }}> · {c.kindLabel}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
