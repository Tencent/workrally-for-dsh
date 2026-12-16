/**
 * WorkRally 创作台：左侧入口 + 主面板 + 右侧栏标签，三处共用同一个工作台组件。
 * 连接与授权由 DSH 的 MCP 设置负责，这里不管理凭据。
 */
import React from 'react';

import { appendDraft } from './place.js';
import { consumePendingDraft } from './store.js';
import { Workbench } from './Workbench.js';
import css from './styles.less';

export const name = 'dsh-workrally';
export const inject = ['slots', 'conversation'];

export const WORKRALLY_PANEL_ID = 'dsh-workrally';
export const WORKRALLY_TAB_ID = 'dsh-workrally/studio';
export const WORKRALLY_TAB_KIND = 'dsh-workrally-studio';
const STYLE_ID = 'dsh-workrally-style';
const MARK_PATH = 'M25.801 8.49877L20.9076 22.2511L18.5301 13.3913H15.5154C15.5516 15.0322 15.0303 24.7208 11.7429 23.562C10.6943 23.1929 10.2363 21.546 10.1654 19.4079C9.94699 12.7946 12.9738 7.82223 14.5361 5.89355C14.7139 5.67507 14.6913 5.38426 14.4096 5.36166C13.5282 5.29385 11.1116 5.36166 10.1202 5.42645C7.50176 5.58014 3.30736 6.22354 2.70923 6.60324C2.5646 6.69365 2.45914 6.89405 2.48023 7.13815C2.75292 10.3596 5.20267 26.8182 11.3692 26.7519C15.7444 26.7052 16.3471 20.2019 16.4344 16.9111L17.2405 20.0091L19.1644 26.767H22.5648L29.1442 8.49877H25.8041H25.801Z';

const PanelIcon = () => (
  <svg width="20" height="20" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d={MARK_PATH} /></svg>
);

/** 当前正在主视图里的会话。 */
const currentSessionId = (ctx) => {
  const sessions = ctx.get?.('sessions');
  const list = sessions?.list?.getSnapshot?.() || sessions?.getSnapshot?.();
  const rows = Object.values(list?.byId || {});
  const main = rows.find(row => (row?.retainedBy?.mainView ?? 0) > 0);
  if (main?.id) return main.id;
  const retained = rows.find(row => Object.values(row?.retainedBy || {}).some(count => count > 0));
  return retained?.id || rows[0]?.id || '';
};

const installStyle = (ctx) => {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  document.head.appendChild(style);
  ctx.on?.('dispose', () => style.remove());
};

export function apply(ctx) {
  installStyle(ctx);
  // 取服务时再解析，避免注册时宿主服务尚未就绪。
  const host = {
    get conversation() { return ctx.get('conversation'); },
    get sessions() { return ctx.get('sessions'); },
  };
  if (typeof window !== 'undefined' && typeof window.setInterval === 'function') {
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const sid = currentSessionId(ctx);
      if (!sid) return;
      consumePendingDraft()
        .then((draft) => {
          if (draft?.text) appendDraft(host, sid, draft.text);
        })
        .catch(() => {});
    }, 800);
    ctx.on?.('dispose', () => window.clearInterval?.(timer));
  }
  if (ctx.slots?.inject) {
    ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist',
      id: WORKRALLY_PANEL_ID,
      order: 40,
      label: () => 'WorkRally',
    }, PanelIcon));
    ctx.slots.inject('main', () => ctx.slots.register({
      name: 'main',
      key: WORKRALLY_PANEL_ID,
      inject: () => ({
        variant: 'page',
        getSession: () => currentSessionId(ctx),
        host,
        onPlaced: () => ctx.get?.('layout')?.selectPanel?.(null),
      }),
    }, Workbench));
  }
  ctx.inject(['sidebarRightTabs'], (owner) => {
    const tabs = owner.get('sidebarRightTabs');
    if (!tabs || typeof tabs.register !== 'function' || !owner.slots) return;
    owner.effect(() => tabs.register({
      id: WORKRALLY_TAB_ID,
      kind: WORKRALLY_TAB_KIND,
      priority: 'extension',
      title: () => 'WorkRally',
      guide: [{
        id: 'studio',
        order: 40,
        title: () => 'WorkRally',
        description: () => '当前对话的生成任务与成果',
      }],
    }), 'dsh-workrally.studio-tab');
    owner.slots.inject('sidebar.right.pane.tab', () => owner.slots.register({
      name: 'sidebar.right.pane.tab',
      key: WORKRALLY_TAB_ID,
      inject: sessionId => ({ sessionId, variant: 'pane', host }),
    }, Workbench));
    owner.slots.inject('sidebar.right.pane.tab.title', () => owner.slots.register(
      { name: 'sidebar.right.pane.tab.title', key: WORKRALLY_TAB_ID },
      () => 'WorkRally',
    ));
  });
}

export default { name, inject, apply };
