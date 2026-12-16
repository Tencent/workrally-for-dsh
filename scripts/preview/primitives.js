// 预览用的最小替身：复刻 primitives 的 Button / Pill / SegmentedTabs / StateDot，样式直接取自官方包的 CSS Module。
import React, { forwardRef } from 'react';

import buttonCss from '../../node_modules/@deepseek-ai/dsh-client-ui-primitives/lib/Button.module.css';
import pillCss from '../../node_modules/@deepseek-ai/dsh-client-ui-primitives/lib/Pill.module.css';
import tabsCss from '../../node_modules/@deepseek-ai/dsh-client-ui-primitives/lib/SegmentedTabs.module.css';
import dotCss from '../../node_modules/@deepseek-ai/dsh-client-ui-primitives/lib/StateDot.module.css';

const cx = (...names) => names.filter(Boolean).join(' ');

export const Button = forwardRef(({ variant = 'ghost', size = 'md', icon, className, children, ...rest }, ref) => (
  <button ref={ref} type="button" className={cx(buttonCss.button, buttonCss[variant], buttonCss[size], className)} {...rest}>
    {icon != null && <span className={buttonCss.icon}>{icon}</span>}
    {children}
  </button>
));

export const Pill = ({ active = false, className, children, onClick, ...rest }) => (onClick
  ? <button type="button" className={cx(pillCss.pill, pillCss.interactive, active && pillCss.active, className)} onClick={onClick} {...rest}>{children}</button>
  : <span className={cx(pillCss.pill, active && pillCss.active, className)}>{children}</span>);

export const StateDot = ({ state, size, className }) => {
  const edge = size ?? (state === 'ongoing' ? 14 : 10);
  if (state === 'ongoing') {
    return (
      <svg className={cx(dotCss.spinner, className)} data-state="ongoing" width={edge} height={edge} viewBox="0 0 24 24" aria-hidden="true">
        <g className={dotCss.spinnerMotion}>
          <circle className={dotCss.spinnerTrack} cx="12" cy="12" r="9.5" />
          <circle className={dotCss.spinnerArc} cx="12" cy="12" r="9.5" />
        </g>
      </svg>
    );
  }
  return <span className={cx(dotCss.dot, className)} data-state={state} style={{ width: edge, height: edge }} />;
};

export const SegmentedTabs = ({ items, value, onChange, label, className, size = 'md' }) => {
  const selected = items.findIndex(item => item.value === value);
  return (
    <div role="tablist" data-size={size} aria-label={label} className={cx(tabsCss.tabs, className)} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      <span className={tabsCss.indicator} aria-hidden="true" style={{ width: `calc((100% - 2 * var(--segmented-tabs-inset)) / ${items.length})`, transform: `translateX(${selected * 100}%)` }} />
      {items.map(item => (
        <Pill key={item.value} id={item.id} role="tab" className={tabsCss.tab} aria-selected={value === item.value} aria-controls={item.panelId} tabIndex={value === item.value ? 0 : -1} onClick={() => onChange(item.value)}>
          {item.label}
        </Pill>
      ))}
    </div>
  );
};
