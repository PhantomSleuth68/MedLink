import React from 'react';
import {
  HandoffStatus,
  PriorityLevel,
  TaskStatus,
  VerificationState,
} from '../types';
import {
  getPriorityStyles,
  getStatusStyles,
  getTaskStatusStyles,
  getVerificationStyles,
} from '../utils/format';

export const StatusBadge: React.FC<{ status: HandoffStatus; size?: 'sm' | 'md' }> = ({
  status,
  size = 'sm',
}) => {
  const styles = getStatusStyles(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${
        size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-xs'
      } ${styles.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} />
      {status}
    </span>
  );
};

export const PriorityBadge: React.FC<{ priority: PriorityLevel }> = ({ priority }) => (
  <span
    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${getPriorityStyles(
      priority
    )}`}
  >
    {priority}
  </span>
);

export const VerificationBadge: React.FC<{ state: VerificationState }> = ({ state }) => (
  <span
    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getVerificationStyles(
      state
    )}`}
  >
    {state}
  </span>
);

export const TaskStatusBadge: React.FC<{ status: TaskStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${getTaskStatusStyles(
      status
    )}`}
  >
    {status}
  </span>
);

export const MedLinkLogo: React.FC<{
  compact?: boolean;
  dark?: boolean;
}> = ({ compact = false, dark = false }) => (
  <div className="flex items-center gap-2.5 select-none">
    <div
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-sm ${
        dark
          ? 'bg-teal-500 text-navy-950'
          : 'bg-navy-800 text-white'
      }`}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M4 12H8L10.5 7L13.5 17L16 12H20"
          stroke={dark ? '#071523' : '#2DD4BF'}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="4" cy="12" r="2" fill="currentColor" />
        <circle cx="20" cy="12" r="2" fill="currentColor" />
      </svg>
    </div>
    {!compact && (
      <div className="leading-tight">
        <div
          className={`text-base font-bold tracking-tight ${
            dark ? 'text-white' : 'text-navy-900'
          }`}
        >
          Med<span className={dark ? 'text-teal-400' : 'text-teal-600'}>Link</span>
        </div>
        <div
          className={`text-[10px] font-medium tracking-wide ${
            dark ? 'text-slate-300' : 'text-slate-500'
          }`}
        >
          Care Handoff Platform
        </div>
      </div>
    )}
  </div>
);

export const AnalysisModeBadge: React.FC<{
  mode: 'simulated' | 'live_ai';
  label?: string;
}> = ({ mode, label }) => {
  if (mode === 'live_ai') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-300 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
        <span className="h-1.5 w-1.5 rounded-full bg-teal-600" />
        {label || 'Live AI Analysis'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      Simulated Analysis (Demo Mode)
    </span>
  );
};
