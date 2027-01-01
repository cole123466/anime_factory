'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/shared/icons/Icon';
import { EditTimelineUseCase } from '../application';
import { InMemoryEditingRepository } from '../infrastructure';
import type { AspectRatio, EditingTabId, MaterialFilter } from '../domain';
import {
  toTimelinePanelView, type TimelinePanelView, } from './timelineViewModel';
/**
 * editing presentation 接线（stacked #24）：剪辑面板只调用
 * EditTimelineUseCase 并渲染 timelineViewModel，不内嵌时间轴规则；
 * 装配内存仓储（#23）作组合根，演示片段为原创种子。实测形态：
 * 顶栏约 48「回画布」+白色「导出」、九页签默认「文字」、页签栏+
 * 内容面板、预览黑框随画幅变形+时间码+圆播放钮、时间轴刻度
 * 5 秒大格+红播放头+空轨文案、空工具栏六项禁用（约 35%）+
 * 自动吸附高亮、分割 Ctrl+B、Esc 只关下拉不退出。未测/待校准：
 * 导出参数（点击只发 ExportRequested 并标注）、拖拽进轨道幽灵、
 * 选中片段属性面板、非空工具栏可用性、播放为演示推进。
 */
const DEMO_CLIPS = [
  { id: 'clip-1', trackId: 'main', startMs: 0, durationMs: 6000, sourceId: '开场镜头' },
  { id: 'clip-2', trackId: 'main', startMs: 6000, durationMs: 4000, sourceId: '转场镜头' }, ];
const btn = { border: 'none', cursor: 'pointer', font: 'inherit' } as const;
const chip = (selected: boolean) => ({
  ...btn, borderRadius: 999, padding: '4px 12px', fontSize: 12,
  background: selected ? '#f2f2f3' : 'rgba(255,255,255,0.08)', color: selected ? '#111' : 'var(--text)',
} as const);
export function TimelinePanel() {
  const useCase = useMemo(() => new EditTimelineUseCase(
    new InMemoryEditingRepository({ 'demo-project': DEMO_CLIPS })), []);
  const [view, setView] = useState<TimelinePanelView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const counter = useRef(0);
  useEffect(() => {
    let alive = true;
    void useCase.load('demo-project')
      .then((v) => { if (alive) setView(toTimelinePanelView(v)); });
    return () => { alive = false; };
  }, [useCase]);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const next = useCase.seek(useCase.view().playheadMs + 200);
      setView(toTimelinePanelView(next));
      if (next.playheadMs >= next.durationMs) setPlaying(false);
    }, 200);
    return () => clearInterval(timer);
  }, [playing, useCase]);
  if (view === null) return null;
  const show = (v: Parameters<typeof toTimelinePanelView>[0]) =>
    setView(toTimelinePanelView(v));
  const split = () => {
    counter.current += 1;
    try {
      show(useCase.splitAtPlayhead(`clip-split-${counter.current}`));
      setNotice(null);
    } catch {
      setNotice('请先选中片段并把播放头移到片段内部再分割（Ctrl+B）');
    }
  };
  return (
    <section aria-label="剪辑" style={{
      border: '1px solid var(--border)', borderRadius: 16, overflow: 'hidden',
      background: 'var(--surface)', maxWidth: 980, }} onKeyDown={(e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault(); split();
      } else if (e.key === 'Escape') {
        show(useCase.view()); useCase.handleEscape();
      }
    }}>
      <div style={{
        height: 48, display: 'flex', alignItems: 'center', gap: 12,
        padding: '0 14px', borderBottom: '1px solid var(--border)', fontSize: 13, }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Icon name="editing" size={16} />回画布
        </span>
        <button type="button" style={{
          ...btn, marginLeft: 'auto', background: '#f2f2f3', color: '#111',
          borderRadius: 999, padding: '6px 16px', fontSize: 13, }} onClick={() => {
          show(useCase.requestExport());
          setNotice('导出参数待校准，未发明设置、未下载');
        }}>导出</button>
      </div>
      <div style={{ display: 'flex', minHeight: 300 }}>
        <nav aria-label="剪辑页签" style={{
          width: 64, flexShrink: 0, padding: 6, display: 'grid', gap: 2,
          alignContent: 'start', borderRight: '1px solid var(--border)', }}>
          {view.tabs.map((t) => (
            <button key={t.id} type="button" aria-pressed={t.selected}
              onClick={() => show(useCase.selectTab(t.id as EditingTabId))}
              style={{
                ...btn, borderRadius: 10, padding: '7px 0 5px', display: 'grid',
                justifyItems: 'center', gap: 2, fontSize: 11,
                background: t.selected ? '#f2f2f3' : 'transparent', color: t.selected ? '#111' : 'var(--muted)',
              }}>
              <Icon name={t.icon} size={17} />{t.label}
            </button>
          ))}
        </nav>
        <div style={{
          width: 280, flexShrink: 0, padding: 12, borderRight: '1px solid var(--border)',
          display: 'flex', flexDirection: 'column', gap: 10, }}>
          {view.materialFilters && (
            <>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {view.materialFilters.map((f) => (
                  <button key={f.id} type="button" aria-pressed={f.selected}
                    style={chip(f.selected)}
                    onClick={() => show(useCase.setMaterialFilter(
                      f.id as MaterialFilter))}>{f.label}</button>
                ))}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Icon name="search" size={15} />
                <input aria-label="搜索素材" value={view.searchKeyword}
                  onChange={(e) => show(useCase.setSearchKeyword(e.target.value))}
                  style={{
                    flex: 1, minWidth: 0, background: 'rgba(255,255,255,0.06)',
                    border: '1px solid var(--border)', borderRadius: 8,
                    color: 'var(--text)', padding: '6px 8px', font: 'inherit', fontSize: 13, }} />
              </label>
            </>
          )}
          {view.subTabs && (
            <div style={{ display: 'flex', gap: 6 }}>
              {view.subTabs.map((s) => (
                <button key={s.label} type="button" aria-pressed={s.selected}
                  style={chip(s.selected)}
                  onClick={() => show(useCase.selectSubTab(s.label))}>
                  {s.label}
                </button>
              ))}
            </div>
          )}
          <p style={{ color: 'var(--muted)', fontSize: 12, margin: 0 }}>
            分类条目由仓储供给；空态与分类名称待校准，不在此发明。
          </p>
          {notice && (
            <p role="status" style={{ fontSize: 12, color: 'var(--muted)', margin: 0 }}>
              {notice}
            </p>
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0, padding: 14, display: 'grid', gap: 10, alignContent: 'start' }}>
          <div aria-label="预览" style={{
            background: '#000', borderRadius: 12, margin: '0 auto',
            width: 'min(100%, 520px)', aspectRatio: String(view.previewAspect),
            maxHeight: 300, display: 'grid', placeItems: 'center', transition: 'aspect-ratio 200ms ease', }}>
            <button type="button" aria-label={playing ? '暂停' : '播放'}
              onClick={() => setPlaying(!playing)} style={{
                ...btn, width: 52, height: 52, borderRadius: '50%',
                background: '#f2f2f3', color: '#111', display: 'grid', placeItems: 'center',
              }}><Icon name="play" size={22} /></button>
          </div>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, fontSize: 13,
            color: 'var(--muted)', flexWrap: 'wrap', }}>
            <span>{view.timecodeLabel} / {view.durationLabel}</span>
            <span>30fps · 高清</span>
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              {view.aspectRatios.map((r) => (
                <button key={r.id} type="button" aria-pressed={r.selected}
                  style={chip(r.selected)}
                  onClick={() => show(useCase.setAspectRatio(r.id as AspectRatio))}>
                  {r.id}
                </button>
              ))}
            </span>
          </div>
        </div>
      </div>
      <div style={{ borderTop: '1px solid var(--border)', padding: '8px 14px 14px' }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {view.toolbar.map((item) => (
            <button key={item.id} type="button" disabled={!item.enabled}
              aria-pressed={item.highlighted || undefined}
              title={item.enabled || item.highlighted ? item.label : `${item.label}（可用性待校准）`}
              onClick={() => {
                if (item.id === 'undo') show(useCase.undo());
                if (item.id === 'redo') show(useCase.redo());
              }} style={{
                ...btn, borderRadius: 8, padding: '5px 10px', fontSize: 12,
                background: item.highlighted ? '#f2f2f3' : 'rgba(255,255,255,0.06)',
                color: item.highlighted ? '#111' : 'var(--text)',
                opacity: item.enabled || item.highlighted ? 1 : 0.35,
                cursor: item.enabled ? 'pointer' : 'default', }}>{item.label}</button>
          ))}
          <button type="button" disabled={!view.canSplit} onClick={split}
            title="分割（Ctrl+B）" style={{
              ...btn, marginLeft: 'auto', borderRadius: 8, padding: '5px 12px',
              fontSize: 12, background: 'rgba(255,255,255,0.06)',
              color: 'var(--text)', opacity: view.canSplit ? 1 : 0.35,
              cursor: view.canSplit ? 'pointer' : 'default', }}>分割 Ctrl+B</button>
        </div>
        <div style={{ position: 'relative', height: 22, marginTop: 8 }}>
          {view.rulerTicks.map((tick) => (
            <span key={tick.label} style={{
              position: 'absolute', left: `${tick.leftPct}%`, fontSize: 11,
              color: 'var(--muted)', transform: 'translateX(-50%)', }}>{tick.label}</span>
          ))}
        </div>
        <div role="slider" aria-label="播放头" aria-valuemin={0}
          aria-valuemax={100} aria-valuenow={Math.round(view.playheadPct)}
          tabIndex={0} style={{
            position: 'relative', height: 56, borderRadius: 10, background: 'rgba(255,255,255,0.04)',
            border: '1px solid var(--border)', overflow: 'hidden', }} onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            show(useCase.seek(ratio * useCase.view().durationMs));
          }}>
          {view.emptyTrackCopy && (
            <span style={{
              position: 'absolute', inset: 0, display: 'grid',
              placeItems: 'center', color: 'var(--muted)', fontSize: 13, }}>{view.emptyTrackCopy}</span>
          )}
          {view.clips.map((clip) => (
            <button key={clip.id} type="button" aria-pressed={clip.selected}
              aria-label={`选中片段 ${clip.label}`}
              onClick={(e) => { e.stopPropagation(); show(useCase.selectClip(clip.id)); }}
              style={{
                ...btn, position: 'absolute', top: 8, height: 40,
                left: `${clip.leftPct}%`, width: `${clip.widthPct}%`,
                borderRadius: 8, fontSize: 12, color: '#fff', background: `hsl(${clip.hue} 45% 38%)`,
                outline: clip.selected ? '2px solid #f2f2f3' : 'none', overflow: 'hidden', whiteSpace: 'nowrap',
              }}>{clip.label}</button>
          ))}
          <div aria-hidden style={{
            position: 'absolute', top: 0, bottom: 0, width: 2,
            left: `${view.playheadPct}%`, background: '#e5484d', }} />
        </div>
      </div>
    </section>
  );
}
