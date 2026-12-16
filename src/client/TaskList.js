import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives';
import React, { useState } from 'react';

import { isInFlight, kindLabel, progressOf, statusDot, statusLabel, timeLabel } from './format.js';

const metaOf = (task) => {
  const parts = [kindLabel(task.mediaType), statusLabel(task.status)];
  const progress = progressOf(task);
  if (progress !== null) parts.push(`${progress}%`);
  const when = timeLabel(task.updatedAt || task.at);
  if (when) parts.push(when);
  if (task.model) parts.push(task.model);
  return parts.join(' · ');
};

/** 一条任务：状态点 + 提示词 + 状态行；失败时给出真实错误，不提供重新提交入口。 */
const TaskRow = ({ task }) => {
  const [copied, setCopied] = useState(false);
  const progress = progressOf(task);
  const error = task.error || task.refreshError;
  const copyError = () => {
    if (!error) return;
    navigator.clipboard?.writeText?.(error).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };
  return (
    <li className="wr-task">
      <span className="wr-task__dot"><StateDot state={statusDot(task.status)} /></span>
      <div className="wr-task__main">
        <p className="wr-task__prompt" title={task.prompt || undefined}>{task.prompt || `${kindLabel(task.mediaType)}生成任务`}</p>
        <p className="wr-task__meta">{metaOf(task)}</p>
        {progress !== null && (
          <div className="wr-task__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
            <span style={{ width: `${progress}%` }} />
          </div>
        )}
        {error && (
          <div className="wr-task__error-row">
            <p className="wr-task__error">{error}</p>
            <button type="button" className="wr-task__copy-err" onClick={copyError}>
              {copied ? '已复制' : '复制'}
            </button>
          </div>
        )}
        {task.status === 'unknown' && !error && (
          <p className="wr-task__meta">远端状态暂时没有读到，可以点「刷新进度」重新查询，不会重新提交。</p>
        )}
      </div>
    </li>
  );
};

export const TaskList = ({ tasks }) => (
  <ul className="wr-tasks">
    {tasks.map(task => <TaskRow key={task.id} task={task} />)}
  </ul>
);

export const hasInFlight = tasks => tasks.some(isInFlight);
