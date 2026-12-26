import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Search,
  ArrowRight,
  Plus,
  UserX,
  CalendarOff,
} from 'lucide-react';
import { DemoUser, HandoffRecord, HandoffTask, TaskStatus } from '../types';
import { ORGANISATIONS } from '../data/seedData';
import { formatDate, generateId } from '../utils/format';
import { TaskStatusBadge } from '../components/Badges';
import { EmptyState } from '../components/Feedback';

interface TasksPageProps {
  currentUser: DemoUser;
  handoffs: HandoffRecord[];
  onOpenHandoff: (handoffId: string) => void;
  onMutateHandoff: (
    handoffId: string,
    updater: (prev: HandoffRecord) => HandoffRecord,
    toastMessage?: string
  ) => void;
}

export const TasksPage: React.FC<TasksPageProps> = ({
  currentUser,
  handoffs,
  onOpenHandoff,
  onMutateHandoff,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'All'>('All');
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Add task form
  const [targetHandoffId, setTargetHandoffId] = useState(handoffs[0]?.id ?? '');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<HandoffTask['category']>('Follow-up');
  const [responsible, setResponsible] = useState('');
  const [dueDate, setDueDate] = useState('');

  // Inline assign state
  const [editingOwnerId, setEditingOwnerId] = useState<string | null>(null);
  const [ownerDraft, setOwnerDraft] = useState('');

  const resolvedTargetHandoffId = handoffs.some((h) => h.id === targetHandoffId)
    ? targetHandoffId
    : handoffs[0]?.id ?? '';

  const actorOrg =
    ORGANISATIONS.find((o) => o.id === currentUser.organisationId)?.name || 'Organisation';

  const allTasks = useMemo(() => {
    return handoffs.flatMap((h) =>
      h.tasks.map((t) => ({
        ...t,
        patientName: h.patient.fullName,
        patientId: h.patient.id,
        handoffStatus: h.status,
      }))
    );
  }, [handoffs]);

  const stats = useMemo(() => {
    const open = allTasks.filter((t) => t.status !== 'Completed').length;
    const unassigned = allTasks.filter(
      (t) => t.status !== 'Completed' && !t.responsible
    ).length;
    const noDeadline = allTasks.filter(
      (t) => t.status !== 'Completed' && !t.dueDate
    ).length;
    const completed = allTasks.filter((t) => t.status === 'Completed').length;
    return { open, unassigned, noDeadline, completed };
  }, [allTasks]);

  const filteredTasks = useMemo(() => {
    return allTasks
      .filter((t) => {
        if (statusFilter !== 'All' && t.status !== statusFilter) return false;
        if (onlyUnassigned && t.responsible !== null) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const match =
            t.description.toLowerCase().includes(q) ||
            t.patientName.toLowerCase().includes(q) ||
            t.handoffId.toLowerCase().includes(q) ||
            (t.responsible ?? 'unassigned').toLowerCase().includes(q) ||
            t.source.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'Completed' && b.status !== 'Completed') return 1;
        if (a.status !== 'Completed' && b.status === 'Completed') return -1;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [allTasks, statusFilter, onlyUnassigned, searchQuery]);

  const handleToggleComplete = (handoffId: string, taskId: string) => {
    const visibleHandoff = handoffs.find((h) => h.id === handoffId);
    const target = visibleHandoff?.tasks.find((t) => t.id === taskId);
    if (!target) return;

    const nowIso = new Date().toISOString();
    const markingDone = target.status !== 'Completed';

    onMutateHandoff(
      handoffId,
      (prev) => ({
        ...prev,
        updatedAt: nowIso,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: markingDone ? 'Completed' : 'Open',
                completedAt: markingDone ? nowIso : undefined,
                completedBy: markingDone ? currentUser.name : undefined,
              }
            : t
        ),
        activityLog: [
          ...prev.activityLog,
          {
            id: generateId('act'),
            handoffId: prev.id,
            timestamp: nowIso,
            actorName: currentUser.name,
            actorOrg,
            action: markingDone
              ? `Task completed: ${target.description}`
              : `Task reopened: ${target.description}`,
            detail: markingDone
              ? `Marked complete from Outstanding Tasks view.`
              : 'Reopened from Outstanding Tasks view.',
            kind: 'task',
            patientVisible: target.patientVisible,
          },
        ],
      }),
      markingDone ? 'Task completed and handoff activity log updated.' : 'Task reopened.'
    );
  };

  const handleSaveOwner = (handoffId: string, taskId: string) => {
    const visibleHandoff = handoffs.find((h) => h.id === handoffId);
    const target = visibleHandoff?.tasks.find((t) => t.id === taskId);
    if (!target) return;

    const nowIso = new Date().toISOString();
    const nextOwner = ownerDraft.trim() || null;

    onMutateHandoff(
      handoffId,
      (prev) => ({
        ...prev,
        updatedAt: nowIso,
        tasks: prev.tasks.map((t) =>
          t.id === taskId ? { ...t, responsible: nextOwner } : t
        ),
        activityLog: [
          ...prev.activityLog,
          {
            id: generateId('act'),
            handoffId: prev.id,
            timestamp: nowIso,
            actorName: currentUser.name,
            actorOrg,
            action: `Task owner updated: ${nextOwner ?? 'Unassigned'}`,
            detail: target.description,
            kind: 'task',
            patientVisible: false,
          },
        ],
      }),
      `Task owner updated to ${nextOwner ?? 'Unassigned'}.`
    );
    setEditingOwnerId(null);
    setOwnerDraft('');
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedTargetHandoffId || !description.trim()) return;
    const nowIso = new Date().toISOString();

    const newTask: HandoffTask = {
      id: generateId('task'),
      handoffId: resolvedTargetHandoffId,
      description: description.trim(),
      category,
      responsible: responsible.trim() || null,
      dueDate: dueDate || null,
      status: 'Open',
      source: `Created by ${currentUser.name} (${actorOrg})`,
      createdAt: nowIso,
      patientVisible: false,
    };

    onMutateHandoff(
      resolvedTargetHandoffId,
      (prev) => ({
        ...prev,
        updatedAt: nowIso,
        tasks: [newTask, ...prev.tasks],
        activityLog: [
          ...prev.activityLog,
          {
            id: generateId('act'),
            handoffId: prev.id,
            timestamp: nowIso,
            actorName: currentUser.name,
            actorOrg,
            action: `Task created: ${newTask.description}`,
            detail: `Owner: ${newTask.responsible ?? 'Unassigned'} · Due: ${
              newTask.dueDate ?? 'Not specified'
            }`,
            kind: 'task',
            patientVisible: false,
          },
        ],
      }),
      `Task added to ${resolvedTargetHandoffId}.`
    );
    setDescription('');
    setResponsible('');
    setDueDate('');
    setShowCreateModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Outstanding Tasks
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track follow-up responsibilities across all handoffs. Missing owners display{' '}
            <strong className="text-amber-700">Unassigned</strong>; missing deadlines display{' '}
            <strong className="text-slate-800">Not specified</strong>.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal((prev) => !prev)}
          className="btn-primary self-start sm:self-center"
        >
          <Plus className="h-4 w-4" />
          New Task
        </button>
      </div>

      {/* Stats */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            Open Tasks
            <ClipboardList className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-navy-900 tabular-nums">{stats.open}</div>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            Unassigned
            <UserX className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-amber-700 tabular-nums">
            {stats.unassigned}
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            No Due Date
            <CalendarOff className="h-4 w-4 text-slate-500" />
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-700 tabular-nums">
            {stats.noDeadline}
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            Completed
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-3xl font-bold text-emerald-700 tabular-nums">
            {stats.completed}
          </div>
        </div>
      </section>

      {/* Add Task Inline Form */}
      {showCreateModal && (
        <form onSubmit={handleCreateTask} className="card p-5 space-y-4 border-teal-300">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy-900">Create New Handoff Task</h2>
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="label-text">Linked Handoff *</label>
              <select
                value={resolvedTargetHandoffId}
                onChange={(e) => setTargetHandoffId(e.target.value)}
                className="input-field"
              >
                {handoffs.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.id} — {h.patient.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="label-text">Task Description *</label>
              <input
                required
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., Obtain missing laboratory report and verify responsible clinician"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as HandoffTask['category'])}
                className="input-field"
              >
                <option value="Verification">Verification</option>
                <option value="Missing record">Missing record</option>
                <option value="Pending test">Pending test</option>
                <option value="Follow-up">Follow-up</option>
                <option value="Documentation">Documentation</option>
              </select>
            </div>
            <div>
              <label className="label-text">Responsible (optional)</label>
              <input
                type="text"
                value={responsible}
                onChange={(e) => setResponsible(e.target.value)}
                placeholder="Leave blank → Unassigned"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Due Date (optional)</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="input-field tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="submit" className="btn-teal text-xs">
              Add Task
            </button>
          </div>
        </form>
      )}

      {/* Filter & Task List */}
      <section className="card overflow-hidden">
        <div className="border-b border-slate-200 p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks by description, patient, handoff ID, or owner..."
              className="input-field pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as TaskStatus | 'All')}
              className="input-field w-auto min-w-[140px]"
            >
              <option value="All">All statuses</option>
              <option value="Open">Open</option>
              <option value="In progress">In progress</option>
              <option value="Completed">Completed</option>
            </select>
            <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyUnassigned}
                onChange={(e) => setOnlyUnassigned(e.target.checked)}
                className="rounded border-slate-300 text-teal-600"
              />
              Unassigned only
            </label>
          </div>
        </div>

        {filteredTasks.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5" />}
              title="No matching tasks"
              description="All tasks matching these filters are clear."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredTasks.map((task) => {
              const done = task.status === 'Completed';
              return (
                <div
                  key={task.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center gap-3 hover:bg-slate-50/70 transition"
                >
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <button
                      onClick={() => handleToggleComplete(task.handoffId, task.id)}
                      aria-label={done ? 'Reopen task' : 'Complete task'}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${
                        done
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 bg-white hover:border-teal-600'
                      }`}
                    >
                      {done && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-sm font-semibold ${
                            done ? 'line-through text-slate-400' : 'text-navy-900'
                          }`}
                        >
                          {task.description}
                        </span>
                        <TaskStatusBadge status={task.status} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <button
                          onClick={() => onOpenHandoff(task.handoffId)}
                          className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                        >
                          {task.handoffId} · {task.patientName}
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        <span>
                          <strong className="text-slate-700">Source:</strong> {task.source}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Owner & Due Date Columns */}
                  <div className="flex flex-wrap items-center gap-4 pl-8 lg:pl-0 shrink-0 text-xs">
                    <div className="min-w-[160px]">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Responsible
                      </div>
                      {editingOwnerId === task.id ? (
                        <div className="flex items-center gap-1 mt-0.5">
                          <input
                            type="text"
                            value={ownerDraft}
                            onChange={(e) => setOwnerDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setEditingOwnerId(null);
                                setOwnerDraft('');
                              }
                            }}
                            placeholder="Unassigned"
                            className="input-field py-1 px-2 text-xs w-32"
                          />
                          <button
                            onClick={() => handleSaveOwner(task.handoffId, task.id)}
                            className="btn-teal py-1 px-2 text-[11px]"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => {
                              setEditingOwnerId(null);
                              setOwnerDraft('');
                            }}
                            className="btn-ghost py-1 px-1.5 text-[11px]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setEditingOwnerId(task.id);
                            setOwnerDraft(task.responsible ?? '');
                          }}
                          className="mt-0.5 text-left font-medium hover:underline"
                          title="Click to assign or update responsible person/organisation"
                        >
                          {task.responsible ?? (
                            <span className="text-amber-700 font-semibold">Unassigned</span>
                          )}
                        </button>
                      )}
                    </div>

                    <div className="min-w-[110px]">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Due Date
                      </div>
                      <div className="mt-0.5 tabular-nums text-slate-700">
                        {task.dueDate ? (
                          formatDate(task.dueDate)
                        ) : (
                          <span className="italic text-slate-500">Not specified</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
