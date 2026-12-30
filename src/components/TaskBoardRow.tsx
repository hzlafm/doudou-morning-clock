import React from 'react';
import type { EventIconId } from '../core/types';
import {
  BoardDoneCheckIcon,
  ChevronRightIcon,
  MinimalLockIcon,
  QuickDoneActionCheckIcon,
  SoftEventIcon,
} from './SoftIcons';

export interface TaskBoardRowProps {
  iconId: EventIconId;
  title: string;
  subtitle: string;
  isCompleted: boolean;
  isSkipped: boolean;
  isLocked: boolean;
  isPaused: boolean;
  isOnDemand: boolean;
  isArmed: boolean;
  onStart: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onQuickDoneArm: () => void;
  onQuickDoneConfirm: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

/**
 * Child-safe split task row for Morning, Dinner, and Bedtime boards:
 * - Left: large independent card with prominent 36px picture icon to start/resume with bunny.
 * - Gap: 10px physical dead-zone (wrapper is non-interactive) to prevent cross-taps.
 * - Right: large independent two-tap quick-done block (min 76x68px) to be easy to hit yet
 *   prevent accidental one-tap completion when a child's hand brushes the edge.
 */
export const TaskBoardRow: React.FC<TaskBoardRowProps> = ({
  iconId,
  title,
  subtitle,
  isCompleted,
  isSkipped,
  isLocked,
  isPaused,
  isOnDemand,
  isArmed,
  onStart,
  onQuickDoneArm,
  onQuickDoneConfirm,
}) => {
  const isDone = isCompleted || isSkipped;
  const showQuickDoneBtn = !isDone && !isLocked && !isOnDemand;

  return (
    <div
      className={`soft-task-row ${isCompleted ? 'is-done' : ''} ${
        isSkipped ? 'is-skipped' : ''
      } ${isLocked ? 'is-locked' : ''} ${
        !isDone && !isLocked && isPaused ? 'is-paused-task' : ''
      }`}
    >
      <button
        type="button"
        className={`task-start-card ${isCompleted ? 'is-done' : ''} ${
          isSkipped ? 'is-skipped' : ''
        } ${isLocked ? 'is-locked' : ''} ${
          !isDone && !isLocked && isPaused ? 'is-paused-task' : ''
        }`}
        disabled={isDone || isLocked}
        onClick={onStart}
      >
        <div className={`pillow-icon-well tone-${iconId}`}>
          <SoftEventIcon iconId={iconId} size={36} />
        </div>
        <div className="task-start-text">
          <div className="pillow-title">{title}</div>
          <div
            className={`pillow-sub ${!isDone && !isLocked && isPaused ? 'is-paused-sub' : ''}`}
          >
            {subtitle}
          </div>
        </div>
        {!isDone && !isLocked && (
          <span className="task-start-chevron" aria-hidden="true">
            <ChevronRightIcon size={18} />
          </span>
        )}
      </button>

      {showQuickDoneBtn && (
        <button
          type="button"
          className={`task-done-btn ${isArmed ? 'is-armed' : ''}`}
          aria-label={isArmed ? `再点一次确认「${title}」已完成` : `标记「${title}」已完成`}
          aria-pressed={isArmed}
          onClick={(e) => {
            if (isArmed) {
              onQuickDoneConfirm(e);
            } else {
              onQuickDoneArm();
            }
          }}
        >
          <QuickDoneActionCheckIcon size={26} armed={isArmed} />
          <span className="task-done-btn-label">{isArmed ? '再点确认' : '做好啦'}</span>
          {isArmed && <span className="task-done-arm-bar" aria-hidden="true" />}
        </button>
      )}

      {isCompleted && (
        <div className="task-status-stamp is-done" aria-label="已完成">
          <BoardDoneCheckIcon size={24} />
          <span>已完成</span>
        </div>
      )}

      {isSkipped && (
        <div className="task-status-stamp is-skipped" aria-label="已跳过">
          <span>已跳过</span>
        </div>
      )}

      {!isDone && isLocked && (
        <div className="task-status-stamp is-locked" aria-label="未解锁">
          <MinimalLockIcon size={18} />
          <span>未解锁</span>
        </div>
      )}
    </div>
  );
};
