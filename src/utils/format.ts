import { HandoffStatus, PriorityLevel, TaskStatus, VerificationState } from '../types';

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return 'Not specified';
  try {
    // Handle YYYY-MM-DD cleanly without timezone shift
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      return dt.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    }
    const dt = new Date(dateStr);
    if (Number.isNaN(dt.getTime())) return dateStr;
    return dt.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function formatDateTime(isoStr: string | null | undefined): string {
  if (!isoStr) return 'Not specified';
  try {
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return isoStr;
    return dt.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return isoStr;
  }
}

export function getStatusStyles(status: HandoffStatus): {
  badge: string;
  dot: string;
  border: string;
} {
  switch (status) {
    case 'Draft':
      return {
        badge: 'bg-slate-100 text-slate-700 border-slate-200',
        dot: 'bg-slate-400',
        border: 'border-slate-300',
      };
    case 'Sent':
      return {
        badge: 'bg-sky-50 text-sky-800 border-sky-200',
        dot: 'bg-sky-500',
        border: 'border-sky-300',
      };
    case 'Acknowledged':
      return {
        badge: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        dot: 'bg-indigo-500',
        border: 'border-indigo-300',
      };
    case 'Awaiting information':
      return {
        badge: 'bg-amber-50 text-amber-800 border-amber-200',
        dot: 'bg-amber-500',
        border: 'border-amber-300',
      };
    case 'Under review':
      return {
        badge: 'bg-teal-50 text-teal-800 border-teal-200',
        dot: 'bg-teal-500',
        border: 'border-teal-300',
      };
    case 'Completed':
      return {
        badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dot: 'bg-emerald-500',
        border: 'border-emerald-300',
      };
  }
}

export function getPriorityStyles(priority: PriorityLevel): string {
  switch (priority) {
    case 'Urgent':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'Priority':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Standard':
      return 'bg-slate-50 text-slate-600 border-slate-200';
  }
}

export function getVerificationStyles(state: VerificationState): string {
  switch (state) {
    case 'Confirmed':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Unverified':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'Conflicting':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'Missing':
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}

export function getTaskStatusStyles(status: TaskStatus): string {
  switch (status) {
    case 'Open':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'In progress':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'Completed':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  }
}

export function generateHandoffId(existingIdsOrCount: string[] | number): string {
  if (typeof existingIdsOrCount === 'number') {
    return `HO-${1043 + existingIdsOrCount}`;
  }
  const maxNum = existingIdsOrCount.reduce((max, id) => {
    const match = id.match(/(\d+)$/);
    const num = match ? Number(match[1]) : 0;
    return Number.isFinite(num) && num > max ? num : max;
  }, 1042);
  return `HO-${maxNum + 1}`;
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
