import React, { useEffect, useMemo, useRef, useState } from 'react';

import {
  CheckIcon,
  CloseIcon,
  MoreHorizontalIcon,
  PaperclipIcon,
  PlusIcon,
  SearchIcon,
  UploadIcon,
  WorkflowIcon,
} from './icons.js';
import {
  cloneWorkflow,
  compileFullWorkflowPrompt,
  compileStepPrompt,
  createBlankWorkflow,
  defaultWorkflows,
  moveWorkflowStep,
  parseImportedWorkflows,
  STEP_KINDS,
  STEP_LINKS,
  STEP_STATUSES,
  workflowProgress,
} from './workflowData.js';

const KIND_MAP = new Map(STEP_KINDS.map(item => [item.id, item]));
const STATUS_MAP = new Map(STEP_STATUSES.map(item => [item.id, item]));
const LINK_MAP = new Map(STEP_LINKS.map(item => [item.id, item]));

const NEXT_STATUS = {
  todo: 'running',
  running: 'done',
  done: 'todo',
  skip: 'todo',
};

export const WorkflowView = ({
  workflows,
  onChangeWorkflows,
  lang = 'zh',
  onPush,
  canPlace = true,
  onJump,
  onSay,
  availableAssets = [],
  recipes = [],
  externalActiveId = '',
  onConsumeExternalActive,
}) => {
  const [activeId, setActiveId] = useState(() => workflows[0]?.id || '');
  const [editingStepId, setEditingStepId] = useState('');
  const [addingStep, setAddingStep] = useState(false);
  const [heroMenuOpen, setHeroMenuOpen] = useState(false);
  const [stepMenuId, setStepMenuId] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importDraft, setImportDraft] = useState('');
  const [importError, setImportError] = useState('');
  const importFileRef = useRef(null);
  const [assetPickerStepId, setAssetPickerStepId] = useState('');
  const [assetPickerQuery, setAssetPickerQuery] = useState('');
  const [assetPickerSource, setAssetPickerSource] = useState('all');
  const [newStep, setNewStep] = useState({
    title: '',
    kind: 'image',
    link: '',
    prompt: '',
  });

  useEffect(() => {
    if (!externalActiveId) return;
    setActiveId(externalActiveId);
    setEditingStepId('');
    setAddingStep(false);
    onConsumeExternalActive?.();
  }, [externalActiveId, onConsumeExternalActive]);

  useEffect(() => {
    if (!heroMenuOpen && !stepMenuId && !importOpen && !assetPickerStepId) return undefined;
    const close = (event) => {
      const wrap = event.target?.closest?.('[data-wf-more]');
      const hitId = wrap?.getAttribute?.('data-wf-more') || '';
      if (heroMenuOpen && hitId !== 'hero') setHeroMenuOpen(false);
      if (stepMenuId && hitId !== stepMenuId) setStepMenuId('');
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setHeroMenuOpen(false);
        setStepMenuId('');
        setImportOpen(false);
        setAssetPickerStepId('');
      }
    };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [heroMenuOpen, stepMenuId, importOpen, assetPickerStepId]);

  const active = useMemo(
    () => workflows.find(item => item.id === activeId) || workflows[0] || null,
    [workflows, activeId],
  );
  const progress = workflowProgress(active);

  const patchActive = (updater) => {
    if (!active) return;
    const nextList = workflows.map(item => (item.id === active.id ? updater(item) : item));
    onChangeWorkflows(nextList);
  };

  const updateStep = (stepId, patch) => {
    patchActive(wf => ({
      ...wf,
      steps: wf.steps.map(step => (step.id === stepId ? { ...step, ...patch } : step)),
    }));
  };

  const handleCreateWorkflow = () => {
    const created = createBlankWorkflow(lang === 'en' ? 'New Workflow' : `自定义工作流 ${workflows.length + 1}`);
    if (!created) return;
    onChangeWorkflows([created, ...workflows]);
    setActiveId(created.id);
    setEditingStepId('');
    setAddingStep(false);
    onSay?.(lang === 'en' ? 'Workflow created' : '已新建工作流');
  };

  const handleCloneWorkflow = () => {
    const copied = cloneWorkflow(active);
    if (!copied) return;
    onChangeWorkflows([copied, ...workflows]);
    setActiveId(copied.id);
    onSay?.(lang === 'en' ? 'Workflow duplicated' : '已复制工作流');
  };

  const handleDeleteWorkflow = (id) => {
    const next = workflows.filter(item => item.id !== id);
    if (next.length === 0) {
      const reset = defaultWorkflows();
      onChangeWorkflows(reset);
      setActiveId(reset[0]?.id || '');
      onSay?.(lang === 'en' ? 'Restored default workflows' : '已恢复默认工作流');
      return;
    }
    onChangeWorkflows(next);
    if (active?.id === id) setActiveId(next[0].id);
    onSay?.(lang === 'en' ? 'Workflow deleted' : '已删除工作流');
  };

  const handleAddStep = (event) => {
    event.preventDefault();
    const title = newStep.title.trim();
    if (!title || !active) return;
    const step = {
      id: `step-${Date.now().toString(36)}`,
      title: title.slice(0, 60),
      kind: newStep.kind || 'plan',
      status: 'todo',
      link: newStep.link || '',
      note: '',
      prompt: newStep.prompt.trim() || `请为「{{topic}}」执行步骤：${title}`,
    };
    patchActive(wf => ({ ...wf, steps: [...wf.steps, step] }));
    setNewStep({ title: '', kind: 'image', link: '', prompt: '' });
    setAddingStep(false);
    onSay?.(lang === 'en' ? 'Step added' : '已添加工作流节点');
  };

  const runStep = (step) => {
    if (!active || !step) return;
    const prompt = compileStepPrompt(active, step.id);
    if (!prompt) return;
    const placed = onPush?.(prompt, `${active.name} · ${step.title}`);
    if (placed && step.status === 'todo') updateStep(step.id, { status: 'running' });
  };

  const runWholeWorkflow = () => {
    if (!active) return;
    const prompt = compileFullWorkflowPrompt(active);
    if (!prompt) return;
    onPush?.(prompt, active.name);
  };

  const resetProgress = () => {
    patchActive(wf => ({
      ...wf,
      steps: wf.steps.map(step => ({ ...step, status: 'todo' })),
    }));
    onSay?.(lang === 'en' ? 'Progress reset' : '已重置流程进度');
  };

  const exportWorkflow = () => {
    if (!active) return;
    const text = JSON.stringify(active, null, 2);
    const okMsg = lang === 'en' ? 'Workflow JSON copied' : '已复制工作流 JSON';
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => onSay?.(okMsg))
        .catch(() => {
          const area = document.createElement('textarea');
          area.value = text;
          area.setAttribute('readonly', '');
          area.style.position = 'fixed';
          area.style.left = '-9999px';
          document.body.appendChild(area);
          area.select();
          try { if (document.execCommand('copy')) onSay?.(okMsg); } catch { /* ignore */ }
          area.remove();
        });
    }
  };

  const openImportModal = () => {
    setImportDraft('');
    setImportError('');
    setImportOpen(true);
  };

  const handleImportSubmit = (event) => {
    event.preventDefault();
    const res = parseImportedWorkflows(importDraft);
    if (res.error || !res.workflows.length) {
      setImportError(res.error || (lang === 'en' ? 'Invalid workflow JSON' : '无效的工作流 JSON'));
      return;
    }
    onChangeWorkflows([...res.workflows, ...workflows]);
    setActiveId(res.workflows[0].id);
    setImportOpen(false);
    setImportDraft('');
    setImportError('');
    onSay?.(lang === 'en' ? `Imported ${res.workflows.length} workflow(s)` : `已导入 ${res.workflows.length} 套工作流`);
  };

  const readImportFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => {
      setImportDraft(txt);
      setImportError('');
    }).catch(() => {
      setImportError(lang === 'en' ? 'Failed to read file' : '文件读取失败');
    });
    event.target.value = '';
  };

  const toggleStepAsset = (stepId, asset) => {
    if (!active || !stepId || !asset) return;
    patchActive(wf => ({
      ...wf,
      steps: wf.steps.map((step) => {
        if (step.id !== stepId) return step;
        const prev = Array.isArray(step.assets) ? step.assets : [];
        const exists = prev.some(a => a.id === asset.id);
        const nextAssets = exists ? prev.filter(a => a.id !== asset.id) : [...prev, asset].slice(0, 6);
        return { ...step, assets: nextAssets };
      }),
    }));
  };

  const pickerStep = active?.steps?.find(s => s.id === assetPickerStepId) || null;
  const filteredPickerAssets = useMemo(() => {
    const kw = assetPickerQuery.trim().toLowerCase();
    return availableAssets.filter((item) => {
      if (assetPickerSource !== 'all' && item.source !== assetPickerSource) return false;
      if (!kw) return true;
      return `${item.title || ''} ${item.id || ''}`.toLowerCase().includes(kw);
    });
  }, [availableAssets, assetPickerQuery, assetPickerSource]);

  return (
    <section className="wrc-panel wrc-wf" role="tabpanel" aria-label={lang === 'en' ? 'Workflows' : '工作流'}>
      <aside className="wrc-wf-side">
        <div className="wrc-wf-side-head">
          <strong>{lang === 'en' ? 'Pipelines' : '工作流模板'}</strong>
          <div className="wrc-wf-side-ops">
            <button
              type="button"
              className="wrc-icon-btn wrc-icon-btn--sm"
              title={lang === 'en' ? 'Import JSON' : '导入 JSON'}
              aria-label={lang === 'en' ? 'Import JSON' : '导入 JSON'}
              onClick={openImportModal}
            >
              <UploadIcon />
            </button>
            <button type="button" className="wrc-refresh-btn wrc-btn-primary" onClick={handleCreateWorkflow}>
              <PlusIcon />
              <span>{lang === 'en' ? 'New' : '新建'}</span>
            </button>
          </div>
        </div>

        <div className="wrc-wf-list" role="listbox" aria-label={lang === 'en' ? 'Workflow list' : '工作流列表'}>
          {workflows.map((wf) => {
            const prog = workflowProgress(wf);
            const on = active?.id === wf.id;
            return (
              <button
                key={wf.id}
                type="button"
                role="option"
                aria-selected={on}
                className="wrc-wf-item"
                data-on={on ? '1' : '0'}
                onClick={() => { setActiveId(wf.id); setEditingStepId(''); setAddingStep(false); }}
              >
                <div className="wrc-wf-item-top">
                  <strong>{wf.name}</strong>
                  {wf.tag ? <span className="wrc-custom-tag">{wf.tag}</span> : null}
                </div>
                <small>{wf.desc || `${prog.total} 个节点`}</small>
                <div className="wrc-wf-item-bar">
                  <span style={{ width: `${prog.pct}%` }} />
                </div>
                <em>{prog.done} / {prog.total} {lang === 'en' ? 'done' : '已完成'}</em>
              </button>
            );
          })}
        </div>

        <div className="wrc-wf-side-foot">
          <button
            type="button"
            className="wrc-refresh-btn"
            onClick={() => {
              const reset = defaultWorkflows();
              onChangeWorkflows(reset);
              setActiveId(reset[0]?.id || '');
              onSay?.(lang === 'en' ? 'Restored defaults' : '已恢复默认工作流');
            }}
          >
            {lang === 'en' ? 'Reset Defaults' : '恢复默认'}
          </button>
        </div>
      </aside>

      {!active ? (
        <div className="wrc-wf-main">
          <div className="wrc-empty-card">
            <span className="wrc-empty-card__icon"><WorkflowIcon /></span>
            <h3>{lang === 'en' ? 'No workflows yet' : '还没有创作工作流'}</h3>
            <p>
              {lang === 'en'
                ? 'Create a custom pipeline or load 4 preset brand film, AI comic drama, and costume try-on pipelines.'
                : '可以新建自定义流程，或一键载入 4 套预设影视/漫剧/换装全流程模板。'}
            </p>
            <div className="wrc-empty-card__acts">
              <button type="button" className="wrc-refresh-btn wrc-btn-primary" onClick={handleCreateWorkflow}>
                <PlusIcon />
                <span>{lang === 'en' ? 'New Workflow' : '新建工作流'}</span>
              </button>
              <button
                type="button"
                className="wrc-refresh-btn"
                onClick={() => {
                  const reset = defaultWorkflows();
                  onChangeWorkflows(reset);
                  setActiveId(reset[0]?.id || '');
                  onSay?.(lang === 'en' ? 'Loaded default pipelines' : '已载入默认工作流模板');
                }}
              >
                <span>{lang === 'en' ? 'Load 4 Presets' : '载入 4 套预设工作流'}</span>
              </button>
              <button
                type="button"
                className="wrc-refresh-btn"
                onClick={openImportModal}
              >
                <UploadIcon />
                <span>{lang === 'en' ? 'Import JSON' : '导入 JSON'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="wrc-wf-main">
          <div className="wrc-wf-hero">
            <div className="wrc-wf-hero-top">
              <div className="wrc-wf-title-group">
                <input
                  className="wrc-wf-name-input"
                  value={active.name}
                  aria-label={lang === 'en' ? 'Workflow Name' : '工作流名称'}
                  onChange={e => patchActive(wf => ({ ...wf, name: e.target.value }))}
                />
                {active.tag ? <span className="wrc-custom-tag">{active.tag}</span> : null}
                <span className="wrc-canvas-meta">
                  {progress.done}/{progress.total} · {progress.pct}%
                </span>
              </div>
              <div className="wrc-wf-hero-ops">
                <button type="button" className="wrc-refresh-btn wrc-btn-primary" onClick={runWholeWorkflow}>
                  {canPlace ? (lang === 'en' ? 'Add workflow to draft' : '整条写入草稿') : (lang === 'en' ? 'Copy workflow' : '复制整条流程')}
                </button>
                <button type="button" className="wrc-refresh-btn" onClick={() => setAddingStep(v => !v)}>
                  + {lang === 'en' ? 'Add Step' : '添加节点'}
                </button>
                <div className="wrc-more-wrap" data-wf-more="hero" data-open={heroMenuOpen ? '1' : '0'}>
                  <button
                    type="button"
                    className="wrc-icon-btn"
                    aria-expanded={heroMenuOpen}
                    aria-haspopup="menu"
                    aria-label={lang === 'en' ? 'More actions' : '更多操作'}
                    title={lang === 'en' ? 'More actions' : '更多操作'}
                    onClick={() => setHeroMenuOpen(v => !v)}
                  >
                    <MoreHorizontalIcon />
                  </button>
                  {heroMenuOpen && (
                    <div className="wrc-more-menu" role="menu">
                      <button
                        type="button"
                        className="wrc-more-item"
                        role="menuitem"
                        onClick={() => { resetProgress(); setHeroMenuOpen(false); }}
                      >
                        {lang === 'en' ? 'Reset Progress' : '重置进度'}
                      </button>
                      <button
                        type="button"
                        className="wrc-more-item"
                        role="menuitem"
                        onClick={() => { handleCloneWorkflow(); setHeroMenuOpen(false); }}
                      >
                        {lang === 'en' ? 'Clone Workflow' : '复制工作流'}
                      </button>
                      <button
                        type="button"
                        className="wrc-more-item"
                        role="menuitem"
                        onClick={() => { exportWorkflow(); setHeroMenuOpen(false); }}
                      >
                        {lang === 'en' ? 'Export JSON' : '导出 JSON'}
                      </button>
                      <button
                        type="button"
                        className="wrc-more-item"
                        role="menuitem"
                        onClick={() => { openImportModal(); setHeroMenuOpen(false); }}
                      >
                        {lang === 'en' ? 'Import JSON' : '导入 JSON'}
                      </button>
                      <div className="wrc-more-sep" role="separator" />
                      <button
                        type="button"
                        className="wrc-more-item wrc-more-item--danger"
                        role="menuitem"
                        onClick={() => { handleDeleteWorkflow(active.id); setHeroMenuOpen(false); }}
                      >
                        {lang === 'en' ? 'Delete Workflow' : '删除工作流'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="wrc-wf-topic-row">
              <label>
                <span>{lang === 'en' ? 'Project Topic / Story Idea ({{topic}})' : '当前项目主题 / 故事点子（自动填充所有节点的 {{topic}}）'}</span>
                <input
                  value={active.topic}
                  placeholder={lang === 'en' ? 'e.g. Cyberpunk neon tea house short film…' : '例如：赛博国风霓虹茶馆 60 秒品牌短片 / 废柴弟子捡到说谎残碑…'}
                  onChange={e => patchActive(wf => ({ ...wf, topic: e.target.value }))}
                />
              </label>
            </div>

            <div className="wrc-wf-progress">
              <div className="wrc-wf-progress-fill" style={{ width: `${progress.pct}%` }} />
            </div>
          </div>

          {addingStep && (
            <form className="wrc-custom-form wrc-wf-add-form" onSubmit={handleAddStep}>
              <div className="wrc-custom-form-head">
                <strong>{lang === 'en' ? 'Add Workflow Step' : '添加新节点'}</strong>
                <button type="button" onClick={() => setAddingStep(false)}>{lang === 'en' ? 'Cancel' : '取消'}</button>
              </div>
              <div className="wrc-custom-form-grid">
                <label>
                  <span>{lang === 'en' ? 'Step Title' : '节点名称'}</span>
                  <input
                    value={newStep.title}
                    placeholder="例如：角色三视图出图、配音与音效"
                    onChange={e => setNewStep(prev => ({ ...prev, title: e.target.value }))}
                  />
                </label>
                <label>
                  <span>{lang === 'en' ? 'Stage Type' : '节点类型'}</span>
                  <select value={newStep.kind} onChange={e => setNewStep(prev => ({ ...prev, kind: e.target.value }))}>
                    {STEP_KINDS.map(item => (
                      <option key={item.id} value={item.id}>{lang === 'en' ? item.labelEn : item.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>{lang === 'en' ? 'Linked Module' : '关联工具 / 板块'}</span>
                  <select value={newStep.link} onChange={e => setNewStep(prev => ({ ...prev, link: e.target.value }))}>
                    {STEP_LINKS.map(item => (
                      <option key={item.id} value={item.id}>{lang === 'en' ? item.labelEn : item.label}</option>
                    ))}
                  </select>
                </label>
                {recipes.length > 0 && (
                  <label>
                    <span>{lang === 'en' ? 'Fill from Recipe' : '从配方库填入'}</span>
                    <select
                      value=""
                      onChange={(e) => {
                        const hit = recipes.find(r => r.id === e.target.value);
                        if (hit) {
                          setNewStep(prev => ({ ...prev, title: prev.title || hit.title, prompt: hit.prompt }));
                        }
                      }}
                    >
                      <option value="">{lang === 'en' ? 'Choose saved recipe…' : '选择已收藏配方…'}</option>
                      {recipes.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
                    </select>
                  </label>
                )}
                <label className="wrc-custom-wide">
                  <span>{lang === 'en' ? 'Prompt Template (supports {{topic}})' : '节点提示词模板（支持 {{topic}}）'}</span>
                  <textarea
                    rows={3}
                    value={newStep.prompt}
                    placeholder="例如：基于上一步设定，为「{{topic}}」生成…"
                    onChange={e => setNewStep(prev => ({ ...prev, prompt: e.target.value }))}
                  />
                </label>
              </div>
              <div className="wrc-custom-form-actions">
                <button type="submit" className="wrc-refresh-btn wrc-btn-primary">
                  {lang === 'en' ? 'Add to Pipeline' : '加入工作流'}
                </button>
              </div>
            </form>
          )}

          <div className="wrc-wf-steps">
            {active.steps.map((step, idx) => {
              const kindMeta = KIND_MAP.get(step.kind) || STEP_KINDS[0];
              const statusMeta = STATUS_MAP.get(step.status) || STEP_STATUSES[0];
              const linkMeta = step.link ? LINK_MAP.get(step.link) : null;
              const isEditing = editingStepId === step.id;
              return (
                <article key={step.id} className="wrc-wf-step" data-status={step.status}>
                  <div className="wrc-wf-step-rail">
                    <button
                      type="button"
                      className="wrc-wf-step-num"
                      title={lang === 'en' ? 'Toggle done' : '点击标记完成 / 待执行'}
                      onClick={() => updateStep(step.id, { status: step.status === 'done' ? 'todo' : 'done' })}
                    >
                      {step.status === 'done' ? <CheckIcon /> : idx + 1}
                    </button>
                    {idx < active.steps.length - 1 && <i className="wrc-wf-step-line" aria-hidden="true" />}
                  </div>

                  <div className="wrc-wf-step-card">
                    <div className="wrc-wf-step-head">
                      <button
                        type="button"
                        className="wrc-wf-status"
                        data-status={step.status}
                        title={lang === 'en' ? 'Click to cycle status' : '点击切换节点状态'}
                        onClick={() => updateStep(step.id, { status: NEXT_STATUS[step.status] || 'todo' })}
                      >
                        {lang === 'en' ? statusMeta.labelEn : statusMeta.label}
                      </button>
                      <strong>{step.title}</strong>
                      <span className="wrc-custom-tag">{lang === 'en' ? kindMeta.labelEn : kindMeta.label}</span>
                      <div className="wrc-wf-step-ops">
                        <button
                          type="button"
                          className="wrc-refresh-btn wrc-btn-primary"
                          onClick={() => runStep(step)}
                        >
                          {canPlace ? (lang === 'en' ? 'Add step to draft' : '写入此步') : (lang === 'en' ? 'Copy step' : '复制此步')}
                        </button>
                        {linkMeta && (
                          <button
                            type="button"
                            className="wrc-refresh-btn"
                            onClick={() => onJump?.(step.link)}
                          >
                            {lang === 'en' ? linkMeta.labelEn : linkMeta.label} ↗
                          </button>
                        )}
                        <button
                          type="button"
                          className="wrc-wf-mini-btn"
                          onClick={() => setEditingStepId(isEditing ? '' : step.id)}
                        >
                          {isEditing ? (lang === 'en' ? 'Done' : '收起') : (lang === 'en' ? 'Edit' : '编辑')}
                        </button>
                        <div className="wrc-more-wrap" data-wf-more={step.id} data-open={stepMenuId === step.id ? '1' : '0'}>
                          <button
                            type="button"
                            className="wrc-icon-btn wrc-icon-btn--sm"
                            aria-expanded={stepMenuId === step.id}
                            aria-haspopup="menu"
                            aria-label={lang === 'en' ? 'Step actions' : '节点操作'}
                            title={lang === 'en' ? 'Step actions' : '节点操作'}
                            onClick={() => setStepMenuId(cur => (cur === step.id ? '' : step.id))}
                          >
                            <MoreHorizontalIcon />
                          </button>
                          {stepMenuId === step.id && (
                            <div className="wrc-more-menu" role="menu">
                              <button
                                type="button"
                                className="wrc-more-item"
                                role="menuitem"
                                disabled={idx === 0}
                                onClick={() => { patchActive(wf => moveWorkflowStep(wf, step.id, -1)); setStepMenuId(''); }}
                              >
                                {lang === 'en' ? 'Move Up' : '上移'}
                              </button>
                              <button
                                type="button"
                                className="wrc-more-item"
                                role="menuitem"
                                disabled={idx === active.steps.length - 1}
                                onClick={() => { patchActive(wf => moveWorkflowStep(wf, step.id, 1)); setStepMenuId(''); }}
                              >
                                {lang === 'en' ? 'Move Down' : '下移'}
                              </button>
                              <div className="wrc-more-sep" role="separator" />
                              <button
                                type="button"
                                className="wrc-more-item wrc-more-item--danger"
                                role="menuitem"
                                onClick={() => { patchActive(wf => ({ ...wf, steps: wf.steps.filter(s => s.id !== step.id) })); setStepMenuId(''); }}
                              >
                                {lang === 'en' ? 'Remove Step' : '删除节点'}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {!isEditing ? (
                      <>
                        <p className="wrc-wf-step-prompt">
                          {(step.prompt || '').replace(/\{\{\s*topic\s*\}\}/gi, active.topic.trim() || '{{topic}}')}
                        </p>
                        <div className="wrc-wf-note-row">
                          <input
                            value={step.note}
                            placeholder={lang === 'en' ? 'Record output note / asset ID for next steps…' : '记录本步产出（如画布链接 / 资产 ID / 结论），下一步执行时自动带入…'}
                            onChange={e => updateStep(step.id, { note: e.target.value })}
                          />
                          <button
                            type="button"
                            className="wrc-refresh-btn wrc-wf-link-btn"
                            title={lang === 'en' ? 'Link shot or media asset' : '关联片库/媒资素材'}
                            onClick={() => {
                              setAssetPickerQuery('');
                              setAssetPickerSource('all');
                              setAssetPickerStepId(step.id);
                            }}
                          >
                            <PaperclipIcon />
                            <span>{lang === 'en' ? 'Link Asset' : '关联素材'}</span>
                          </button>
                        </div>
                        {Array.isArray(step.assets) && step.assets.length > 0 && (
                          <div className="wrc-wf-asset-chips">
                            {step.assets.map(asset => (
                              <span key={asset.id} className="wrc-wf-asset-chip">
                                {asset.thumb ? <img src={asset.thumb} alt="" /> : null}
                                <span title={asset.title}>{asset.title}</span>
                                <button
                                  type="button"
                                  aria-label={lang === 'en' ? 'Unlink' : '移除'}
                                  onClick={() => toggleStepAsset(step.id, asset)}
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="wrc-custom-form-grid wrc-wf-edit-grid">
                        <label>
                          <span>{lang === 'en' ? 'Title' : '节点名称'}</span>
                          <input
                            value={step.title}
                            onChange={e => updateStep(step.id, { title: e.target.value })}
                          />
                        </label>
                        <label>
                          <span>{lang === 'en' ? 'Type' : '节点类型'}</span>
                          <select value={step.kind} onChange={e => updateStep(step.id, { kind: e.target.value })}>
                            {STEP_KINDS.map(item => (
                              <option key={item.id} value={item.id}>{lang === 'en' ? item.labelEn : item.label}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          <span>{lang === 'en' ? 'Linked Tool' : '关联工具 / 板块'}</span>
                          <select value={step.link} onChange={e => updateStep(step.id, { link: e.target.value })}>
                            {STEP_LINKS.map(item => (
                              <option key={item.id} value={item.id}>{lang === 'en' ? item.labelEn : item.label}</option>
                            ))}
                          </select>
                        </label>
                        {recipes.length > 0 && (
                          <label>
                            <span>{lang === 'en' ? 'Fill from Recipe' : '从配方库填入'}</span>
                            <select
                              value=""
                              onChange={(e) => {
                                const hit = recipes.find(r => r.id === e.target.value);
                                if (hit) updateStep(step.id, { prompt: hit.prompt });
                              }}
                            >
                              <option value="">{lang === 'en' ? 'Choose saved recipe…' : '选择已收藏配方…'}</option>
                              {recipes.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
                            </select>
                          </label>
                        )}
                        <label className="wrc-custom-wide">
                          <span>{lang === 'en' ? 'Prompt Template' : '提示词模板（支持 {{topic}}）'}</span>
                          <textarea
                            rows={3}
                            value={step.prompt}
                            onChange={e => updateStep(step.id, { prompt: e.target.value })}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {importOpen && (
        <div
          className="wrc-asset-detail"
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setImportOpen(false); }}
        >
          <form className="wrc-asset-detail-card wrc-specs-dialog" role="dialog" aria-modal="true" aria-label={lang === 'en' ? 'Import Workflow JSON' : '导入工作流 JSON'} onSubmit={handleImportSubmit}>
            <div className="wrc-asset-detail-head">
              <h2 className="wrc-asset-detail-title">{lang === 'en' ? 'Import Workflow JSON' : '导入工作流 JSON'}</h2>
              <button type="button" className="wrc-asset-detail-close" onClick={() => setImportOpen(false)}>
                <CloseIcon />
                <span>{lang === 'en' ? 'Close' : '关闭'}</span>
              </button>
            </div>
            <div className="wrc-wf-import-bar">
              <input
                ref={importFileRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={readImportFile}
              />
              <button type="button" className="wrc-refresh-btn" onClick={() => importFileRef.current?.click()}>
                <UploadIcon />
                <span>{lang === 'en' ? 'Choose .json File' : '选择本地 .json 文件'}</span>
              </button>
              <span className="wrc-canvas-meta">{lang === 'en' ? 'Supports single workflow object or array' : '支持粘贴导出的单个工作流或工作流数组'}</span>
            </div>
            <textarea
              className="wrc-wf-import-textarea"
              rows={9}
              value={importDraft}
              placeholder={'{\n  "name": "我的工作流",\n  "steps": [{ "title": "步骤 1", "kind": "image", "prompt": "..." }]\n}'}
              onChange={e => { setImportDraft(e.target.value); setImportError(''); }}
            />
            {importError ? <p className="wrc-custom-err">{importError}</p> : null}
            <div className="wrc-custom-form-actions">
              <button type="submit" className="wrc-refresh-btn wrc-btn-primary">
                {lang === 'en' ? 'Import Workflow' : '确认导入'}
              </button>
              <button type="button" className="wrc-refresh-btn" onClick={() => setImportOpen(false)}>
                {lang === 'en' ? 'Cancel' : '取消'}
              </button>
            </div>
          </form>
        </div>
      )}

      {pickerStep && (
        <div
          className="wrc-asset-detail"
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setAssetPickerStepId(''); }}
        >
          <div className="wrc-asset-detail-card wrc-recipes-dialog" role="dialog" aria-modal="true" aria-label={lang === 'en' ? 'Link Assets to Step' : '关联素材到节点'}>
            <div className="wrc-asset-detail-head">
              <div className="wrc-page-head-left">
                <h2 className="wrc-asset-detail-title">{lang === 'en' ? `Link Assets · ${pickerStep.title}` : `关联素材 · ${pickerStep.title}`}</h2>
                <span className="wrc-canvas-meta">{(pickerStep.assets || []).length} / 6</span>
              </div>
              <button type="button" className="wrc-asset-detail-close" onClick={() => setAssetPickerStepId('')}>
                <CloseIcon />
                <span>{lang === 'en' ? 'Done' : '完成'}</span>
              </button>
            </div>
            <div className="wrc-recipes-toolbar">
              <div className="wrc-search-box">
                <SearchIcon />
                <input
                  value={assetPickerQuery}
                  placeholder={lang === 'en' ? 'Filter shots or media…' : '搜索片库或媒资标题…'}
                  onChange={e => setAssetPickerQuery(e.target.value)}
                />
                {assetPickerQuery && (
                  <button type="button" className="wrc-search-clear" onClick={() => setAssetPickerQuery('')}>
                    <CloseIcon />
                  </button>
                )}
              </div>
              <div className="wrc-seg" role="group">
                {[['all', lang === 'en' ? 'All' : '全部'], ['library', lang === 'en' ? 'Library' : '片库'], ['assets', lang === 'en' ? 'Media' : '我的媒资']].map(([id, label]) => (
                  <button key={id} type="button" data-on={assetPickerSource === id ? '1' : '0'} onClick={() => setAssetPickerSource(id)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {filteredPickerAssets.length === 0 ? (
              <p className="wrc-canvas-empty" style={{ margin: '18px 0' }}>
                {availableAssets.length === 0
                  ? (lang === 'en' ? 'No shots or media assets loaded yet.' : '当前还没有可关联的片库或媒资素材。')
                  : (lang === 'en' ? 'No matching assets.' : '没有匹配的素材。')}
              </p>
            ) : (
              <div className="wrc-wf-picker-grid">
                {filteredPickerAssets.map(item => {
                  const selected = (pickerStep.assets || []).some(a => a.id === item.id);
                  return (
                    <button
                      key={`${item.source}-${item.id}`}
                      type="button"
                      className="wrc-wf-picker-card"
                      data-on={selected ? '1' : '0'}
                      onClick={() => toggleStepAsset(pickerStep.id, item)}
                    >
                      <span className="wrc-wf-picker-thumb">
                        {item.thumb ? <img src={item.thumb} alt="" loading="lazy" /> : <span>{item.mediaType}</span>}
                        {selected && <i className="wrc-wf-picker-check"><CheckIcon /></i>}
                      </span>
                      <strong>{item.title}</strong>
                      <small>{item.source === 'assets' ? (lang === 'en' ? 'Media' : '我的媒资') : (lang === 'en' ? 'Library' : '片库')}</small>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
