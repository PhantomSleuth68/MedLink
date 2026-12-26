import React from 'react';
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'error';
  message: string;
}

export const ToastContainer: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print">
      {toasts.map((t) => {
        const colors =
          t.type === 'success'
            ? 'border-emerald-200 bg-white text-emerald-950'
            : t.type === 'error'
            ? 'border-rose-200 bg-white text-rose-950'
            : 'border-sky-200 bg-white text-sky-950';
        const Icon =
          t.type === 'success'
            ? CheckCircle2
            : t.type === 'error'
            ? AlertTriangle
            : Info;
        const iconColor =
          t.type === 'success'
            ? 'text-emerald-600'
            : t.type === 'error'
            ? 'text-rose-600'
            : 'text-sky-600';

        return (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-panel ${colors}`}
          >
            <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${iconColor}`} />
            <p className="text-xs font-medium leading-relaxed flex-1">{t.message}</p>
            <button
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-600 transition"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center">
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-slate-400 shadow-sm border border-slate-200">
      {icon}
    </div>
    <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
    <p className="mt-1 max-w-md text-xs text-slate-500 leading-relaxed">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const StatusStepper: React.FC<{
  steps: string[];
  currentStepIndex: number;
  highlightWarningIndex?: number;
}> = ({ steps, currentStepIndex, highlightWarningIndex }) => (
  <div className="w-full overflow-x-auto pb-1">
    <ol className="flex min-w-[600px] items-center justify-between">
      {steps.map((step, idx) => {
        const isCompleted = idx < currentStepIndex;
        const isCurrent = idx === currentStepIndex;
        const isWarning = isCurrent && highlightWarningIndex === idx;

        return (
          <li key={step} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center gap-1.5">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition border-2 ${
                  isWarning
                    ? 'border-amber-500 bg-amber-50 text-amber-800 ring-4 ring-amber-100'
                    : isCurrent
                    ? 'border-teal-600 bg-teal-600 text-white ring-4 ring-teal-100'
                    : isCompleted
                    ? 'border-navy-800 bg-navy-800 text-white'
                    : 'border-slate-300 bg-white text-slate-400'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <span className="tabular-nums">{idx + 1}</span>
                )}
              </div>
              <span
                className={`text-[11px] font-medium whitespace-nowrap ${
                  isWarning
                    ? 'text-amber-800 font-semibold'
                    : isCurrent
                    ? 'text-navy-900 font-semibold'
                    : isCompleted
                    ? 'text-navy-700'
                    : 'text-slate-400'
                }`}
              >
                {step}
              </span>
            </div>
            {idx < steps.length - 1 && (
              <div
                className={`mx-2 h-0.5 flex-1 -mt-5 rounded ${
                  idx < currentStepIndex ? 'bg-navy-800' : 'bg-slate-200'
                }`}
              />
            )}
          </li>
        );
      })}
    </ol>
  </div>
);
