import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives';
import React, { useEffect, useId, useState } from 'react';

import { copyText } from './clipboard.js';
import { isInFlight, kindLabel, progressOf, statusDot, statusLabel, timeLabel } from './format.js';
import { ChevronRightIcon } from './icons.js';

const STATUS_EN = {
  submitted: 'Submitted', queued: 'Queued', running: 'Generating', success: 'Completed',
  failed: 'Failed', cancelled: 'Cancelled', unknown: 'Unknown',
};
const KIND_EN = { image: 'Image', video: 'Video', audio: 'Audio', '3d': '3D' };
const clock = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const CopyError = ({ error, en }) => {
  const [copied, setCopied] = useState(null);
  useEffect(() => {
    if (copied === null) return;
    const timer = window.setTimeout(() => setCopied(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const label = copied === null ? (en ? 'Copy error' : '复制错误')
    : copied ? (en ? 'Copied' : '已复制') : (en ? 'Copy failed' : '复制失败');
  return (
    <button
      type="button"
      className="wr-task__copy-err"
      aria-live="polite"
      onClick={async () => setCopied(await copyText(error).catch(() => false))}
    >
      {label}
    </button>
  );
};

const TaskRow = ({ task, en }) => {
  const progress = progressOf(task);
  const error = task.error || task.refreshError;
  const kind = en ? KIND_EN[task.mediaType] || 'Media' : kindLabel(task.mediaType);
  const prompt = task.prompt || (en ? `${kind} generation` : `${kind}生成任务`);
  const status = en ? STATUS_EN[task.status] || STATUS_EN.unknown : statusLabel(task.status);
  const at = task.updatedAt || task.at;
  const when = en && Number.isFinite(Date.parse(at)) ? clock.format(Date.parse(at)) : timeLabel(at);
  const meta = [kind, status, progress !== null && `${progress}%`, when, task.model].filter(Boolean).join(' · ');

  return (
    <li className="wr-task">
      <span className="wr-task__dot" aria-hidden="true"><StateDot state={statusDot(task.status)} /></span>
      <div className="wr-task__main">
        <p className="wr-task__prompt" title={prompt}>{prompt}</p>
        <p className="wr-task__meta">{meta}</p>
        {progress !== null && (
          <div className="wr-task__bar" role="progressbar" aria-label={prompt} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
            <span style={{ width: `${progress}%` }} />
          </div>
        )}
        {error && (
          <div className="wr-task__error-row">
            <p className="wr-task__error">{error}</p>
            <CopyError key={error} error={error} en={en} />
          </div>
        )}
        {task.status === 'unknown' && !error && (
          <p className="wr-task__meta">
            {en ? 'Refresh to check this task again without resubmitting it.' : '点击「刷新进度」重新查询，不会重复提交。'}
          </p>
        )}
      </div>
    </li>
  );
};

// 摘要给进行中和失败的任务各留一席。展开时仍按原来的时间顺序显示。
const summarize = (tasks) => {
  const active = tasks.filter(isInFlight);
  const issues = tasks.filter(task => task.status === 'failed' || task.status === 'unknown' || task.error || task.refreshError);
  const priority = issues.find(task => task.status === 'failed') || issues[0];
  const first = active[0] || priority || tasks[0];
  const second = priority && priority !== first ? priority
    : issues.find(task => task !== first) || active[1] || tasks.find(task => task !== first);
  return { active: active.length, issues: issues.length, preview: [first, second].filter(Boolean) };
};

export const TaskList = ({ tasks, lang = 'zh' }) => {
  const id = useId();
  const [open, setOpen] = useState(true);
  const [showAll, setShowAll] = useState(false);
  if (!tasks.length) return null;
  const en = lang === 'en';
  const { active, issues, preview } = summarize(tasks);
  const rows = showAll ? tasks : preview;
  return (
    <>
      <div className="wr-task-head">
        <button type="button" className="wr-task-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <ChevronRightIcon />
          <strong>{en ? 'Tasks' : '任务'} {tasks.length}</strong>
          {active > 0 && <span>{en ? `${active} active` : `${active} 进行中`}</span>}
          {issues > 0 && <span className="wr-task-issues">{en ? `${issues} ${issues === 1 ? 'issue' : 'issues'}` : `${issues} 异常`}</span>}
        </button>
        {open && tasks.length > preview.length && (
          <button type="button" className="wr-task-all" aria-expanded={showAll} aria-controls={id} onClick={() => setShowAll(!showAll)}>
            {showAll ? (en ? 'Summary' : '精简显示') : (en ? 'View all' : '查看全部')}
          </button>
        )}
      </div>
      <ul id={id} className="wr-tasks" aria-label={en ? 'Generation tasks' : '生成任务'} hidden={!open} tabIndex={0}>
        {open && rows.map(task => <TaskRow key={task.id} task={task} en={en} />)}
      </ul>
    </>
  );
};
