'use client';
import { useMemo, useState } from 'react';
import { Icon } from '@/shared/icons/Icon';
import { EstimateGenerationCostUseCase } from '../application';
import { LocalCostEstimator } from '../infrastructure';
import {
  CLARITY_OPTIONS, COUNT_OPTIONS, IMAGE_PANEL_DEFAULTS, RATIO_OPTIONS,
  TIER_OPTIONS, cardAspectRatio, initialImageQuote, paramsAfterTierSwitch,
  toCostPanelView, type ImageCostParams, type ImageModelTier,
} from './costViewModel';

/**
 * generation presentation 接线（stacked #8）：图片参数面板只调用
 * EstimateGenerationCostUseCase 并渲染 costViewModel，不内嵌定价规则。
 * 装配本地估算适配器（#7）作演示组合根；模拟延迟 450ms 复现改参后
 * 「-」重算占位（原站约 1 秒内落定，个别切换同帧出值）。
 * 实测语义：成本在面板底部右侧生成按钮左侧、闪电 + 数字、无
 * 「预计消耗」；空提示词成本照常显示只禁用生成；比例改卡片形态
 * 不改成本；切专业档自动 2K、切回保留。视频面板为后续切片。
 */

const chip = (active: boolean): React.CSSProperties => ({
  padding: '4px 10px', borderRadius: 999, cursor: 'pointer',
  border: '1px solid var(--border)', fontSize: 13,
  background: active ? '#f2f2f3' : 'transparent',
  color: active ? '#111' : 'var(--muted)',
});

export function GenerationCostPanel() {
  const useCase = useMemo(
    () => new EstimateGenerationCostUseCase(
      new LocalCostEstimator({ latencyMs: 450 }), initialImageQuote()),
    [],
  );
  const [params, setParams] = useState<ImageCostParams>(IMAGE_PANEL_DEFAULTS);
  const [prompt, setPrompt] = useState('');
  const [view, setView] = useState(() => toCostPanelView(useCase.current()));

  const apply = (next: ImageCostParams, tier?: ImageModelTier) => {
    setParams(next);
    const change = tier === undefined
      ? useCase.changeImageParams(next)
      : useCase.switchImageTier(tier, params);
    setView(toCostPanelView(change.pending));
    void change.settled.then((settled) => setView(toCostPanelView(settled)));
  };

  return (
    <section aria-label="图片生成参数面板" style={{
      background: 'var(--surface)', border: '1px solid var(--border)',
      borderRadius: 16, padding: 16, maxWidth: 640,
    }}>
      <div aria-hidden style={{
        width: 120, aspectRatio: cardAspectRatio(params.ratio), maxHeight: 180,
        margin: '0 auto 14px', borderRadius: 12, display: 'grid', placeItems: 'center',
        background: 'linear-gradient(160deg,#3a3f5c,#1d1f2b)', color: 'var(--muted)',
        transition: 'aspect-ratio .25s ease',
      }}>
        <Icon name="image" size={26} />
      </div>
      <textarea
        aria-label="提示词" value={prompt} rows={2}
        placeholder="描述你想生成的画面…"
        onChange={(e) => {
          setPrompt(e.target.value);
          setView(toCostPanelView(useCase.setPrompt(e.target.value)));
        }}
        style={{
          width: '100%', boxSizing: 'border-box', resize: 'none',
          background: 'transparent', border: 'none', outline: 'none',
          color: 'inherit', font: 'inherit',
        }}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '10px 0' }}>
        {TIER_OPTIONS.map((option) => (
          <button key={option.value} type="button" aria-pressed={params.tier === option.value}
            style={chip(params.tier === option.value)}
            onClick={() => apply(paramsAfterTierSwitch(option.value, params), option.value)}>
            {option.label}
          </button>
        ))}
        <span aria-hidden style={{ width: 8 }} />
        {CLARITY_OPTIONS.map((clarity) => (
          <button key={clarity} type="button" aria-pressed={params.clarity === clarity}
            style={chip(params.clarity === clarity)}
            onClick={() => apply({ ...params, clarity })}>
            {clarity}
          </button>
        ))}
        <span aria-hidden style={{ width: 8 }} />
        {COUNT_OPTIONS.map((count) => (
          <button key={count} type="button" aria-pressed={params.count === count}
            style={chip(params.count === count)}
            onClick={() => apply({ ...params, count })}>
            {count} 张
          </button>
        ))}
        <select aria-label="画面比例" value={params.ratio}
          onChange={(e) => apply({ ...params, ratio: e.target.value as ImageCostParams['ratio'] })}
          style={{
            background: 'transparent', color: 'var(--muted)', fontSize: 13,
            border: '1px solid var(--border)', borderRadius: 999, padding: '4px 8px',
          }}>
          {RATIO_OPTIONS.map((ratio) => (
            <option key={ratio} value={ratio}>{ratio === 'auto' ? '自动' : ratio}</option>
          ))}
        </select>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
        {view.calibrationNote && (
          <span style={{ color: 'var(--muted)', fontSize: 12 }}>{view.calibrationNote}</span>
        )}
        <span aria-label="生成成本" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <Icon name="points" size={15} />
          <strong>{view.costLabel}</strong>
          {view.listLabel && (
            <s style={{ color: 'var(--muted)', fontSize: 13 }}>{view.listLabel}</s>
          )}
        </span>
        <button type="button" disabled={view.generateDisabled}
          title={view.generateHint ?? undefined}
          style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px',
            borderRadius: 999, border: 'none', background: '#f2f2f3', color: '#111',
            cursor: view.generateDisabled ? 'default' : 'pointer',
            opacity: view.generateDisabled ? 0.35 : 1,
          }}>
          <Icon name="send" size={14} />生成
        </button>
      </div>
    </section>
  );
}
