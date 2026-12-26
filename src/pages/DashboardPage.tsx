import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileWarning,
  PlusCircle,
  Search,
  Sparkles,
  Filter,
} from 'lucide-react';
import {
  DemoUser,
  HANDOFF_STATUS_ORDER,
  HandoffRecord,
  HandoffStatus,
} from '../types';
import { formatDate } from '../utils/format';
import { PriorityBadge, StatusBadge } from '../components/Badges';
import { EmptyState } from '../components/Feedback';

interface DashboardPageProps {
  currentUser: DemoUser;
  handoffs: HandoffRecord[];
  onOpenHandoff: (handoffId: string) => void;
  onCreateNew: () => void;
  onOpenTasks: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  currentUser,
  handoffs,
  onOpenHandoff,
  onCreateNew,
  onOpenTasks,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<HandoffStatus | 'All'>('All');
  const [directionFilter, setDirectionFilter] = useState<'All' | 'Incoming' | 'Outgoing'>('All');
  const [onlyIssues, setOnlyIssues] = useState(false);

  const metrics = useMemo(() => {
    const total = handoffs.length;
    const awaitingAck = handoffs.filter((h) => h.status === 'Sent').length;
    const missingInfo = handoffs.filter(
      (h) => (h.analysis?.missingInfo.filter((m) => m.status !== 'Resolved').length ?? 0) > 0
    ).length;
    const pendingTasks = handoffs.reduce(
      (sum, h) => sum + h.tasks.filter((t) => t.status !== 'Completed').length,
      0
    );
    const recentlyCompleted = handoffs.filter((h) => h.status === 'Completed').length;

    return { total, awaitingAck, missingInfo, pendingTasks, recentlyCompleted };
  }, [handoffs]);

  const mayaHandoff = useMemo(
    () => handoffs.find((h) => h.id === 'HO-1042' || h.patient.fullName === 'Maya Rao'),
    [handoffs]
  );

  const filteredHandoffs = useMemo(() => {
    return handoffs
      .filter((h) => {
        if (statusFilter !== 'All' && h.status !== statusFilter) return false;
        if (directionFilter === 'Incoming' && h.receivingOrgId !== currentUser.organisationId)
          return false;
        if (directionFilter === 'Outgoing' && h.sendingOrgId !== currentUser.organisationId)
          return false;
        if (onlyIssues) {
          const discCount =
            h.analysis?.discrepancies.filter((d) => d.reviewStatus !== 'Verified by clinician')
              .length ?? 0;
          const missCount =
            h.analysis?.missingInfo.filter((m) => m.status !== 'Resolved').length ?? 0;
          if (discCount === 0 && missCount === 0) return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const match =
            h.id.toLowerCase().includes(q) ||
            h.patient.fullName.toLowerCase().includes(q) ||
            h.patient.id.toLowerCase().includes(q) ||
            h.sendingOrgName.toLowerCase().includes(q) ||
            h.receivingOrgName.toLowerCase().includes(q) ||
            h.reasonForReferral.toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [handoffs, statusFilter, directionFilter, onlyIssues, searchQuery, currentUser.organisationId]);

  const kpiCards = [
    {
      label: 'Total Handoffs',
      value: metrics.total,
      hint: 'Active & archived transfers',
      icon: <Activity className="h-4 w-4 text-navy-700" />,
      iconBg: 'bg-navy-50',
      onClick: () => {
        setStatusFilter('All');
        setOnlyIssues(false);
      },
    },
    {
      label: 'Awaiting Acknowledgement',
      value: metrics.awaitingAck,
      hint: 'Sent · needs receipt confirmation',
      icon: <Clock className="h-4 w-4 text-sky-700" />,
      iconBg: 'bg-sky-50',
      onClick: () => setStatusFilter('Sent'),
    },
    {
      label: 'Missing Information',
      value: metrics.missingInfo,
      hint: 'Handoffs with open info gaps',
      icon: <FileWarning className="h-4 w-4 text-amber-700" />,
      iconBg: 'bg-amber-50',
      onClick: () => {
        setStatusFilter('All');
        setOnlyIssues(true);
      },
    },
    {
      label: 'Pending Tasks',
      value: metrics.pendingTasks,
      hint: 'Open across all handoffs',
      icon: <ClipboardList className="h-4 w-4 text-teal-700" />,
      iconBg: 'bg-teal-50',
      onClick: onOpenTasks,
    },
    {
      label: 'Recently Completed',
      value: metrics.recentlyCompleted,
      hint: 'Closed care transfers',
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-700" />,
      iconBg: 'bg-emerald-50',
      onClick: () => setStatusFilter('Completed'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Organisation Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track incoming and outgoing patient handoffs, open discrepancies, and follow-up tasks.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button onClick={onOpenTasks} className="btn-secondary">
            <ClipboardList className="h-4 w-4" />
            View Tasks
          </button>
          <button onClick={onCreateNew} className="btn-primary">
            <PlusCircle className="h-4 w-4" />
            Create Handoff
          </button>
        </div>
      </div>

      {/* KPI Metrics Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpiCards.map((kpi) => (
          <button
            key={kpi.label}
            onClick={kpi.onClick}
            className="card p-4 text-left transition hover:border-teal-400 hover:shadow-panel focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600">{kpi.label}</span>
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${kpi.iconBg}`}>
                {kpi.icon}
              </span>
            </div>
            <div className="mt-2.5 text-3xl font-bold tracking-tight text-navy-900 tabular-nums">
              {kpi.value}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">{kpi.hint}</div>
          </button>
        ))}
      </section>

      {/* Flagship Demo Spotlight: Maya Rao */}
      {mayaHandoff && (
        <section className="rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50/90 via-white to-teal-50/60 p-5 shadow-card">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-navy-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  <Sparkles className="h-3 w-3 text-teal-400" />
                  Featured Demo Case
                </span>
                <span className="text-xs font-semibold text-slate-600 tabular-nums">
                  {mayaHandoff.id} · {mayaHandoff.patient.id}
                </span>
                <StatusBadge status={mayaHandoff.status} />
              </div>
              <h2 className="text-base font-bold text-navy-900">
                {mayaHandoff.patient.fullName} — Medication Discrepancy & Missing Follow-Up Detected
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {!mayaHandoff.consent.shareMedicationHistory &&
                currentUser.organisationId === mayaHandoff.receivingOrgId ? (
                  <>
                    Some categories are currently restricted by patient consent and withheld from{' '}
                    {mayaHandoff.receivingOrgName}. Open the handoff to review authorised records
                    and pending tasks.
                  </>
                ) : (
                  <>
                    Three synthetic records (Referral request, Hospital discharge summary, Community
                    clinic follow-up) reveal{' '}
                    <strong className="text-rose-700">
                      {mayaHandoff.analysis?.discrepancies.length ?? 0} discrepanc
                      {(mayaHandoff.analysis?.discrepancies.length ?? 0) === 1 ? 'y' : 'ies'}
                    </strong>{' '}
                    and{' '}
                    <strong className="text-amber-800">
                      {mayaHandoff.analysis?.missingInfo.length ?? 0} missing information item
                      {(mayaHandoff.analysis?.missingInfo.length ?? 0) === 1 ? '' : 's'}
                    </strong>{' '}
                    requiring coordination and human verification.
                  </>
                )}
              </p>
            </div>
            <button
              onClick={() => onOpenHandoff(mayaHandoff.id)}
              className="btn-teal shrink-0 self-start lg:self-center"
            >
              Inspect Analysis
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* Search & Filter Toolbar + Active Handoffs Table */}
      <section className="card overflow-hidden">
        <div className="border-b border-slate-200 p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-navy-900">Active Handoffs</h2>
              <p className="text-xs text-slate-500">
                Showing {filteredHandoffs.length} of {handoffs.length} handoffs
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['All', 'Incoming', 'Outgoing'] as const).map((dir) => (
                <button
                  key={dir}
                  onClick={() => setDirectionFilter(dir)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition border ${
                    directionFilter === dir
                      ? 'bg-navy-800 text-white border-navy-800'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by patient name, ID, handoff ID, or organisation..."
                className="input-field pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex items-center">
                <Filter className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as HandoffStatus | 'All')}
                  aria-label="Filter by status"
                  className="input-field pl-8 pr-8 w-auto min-w-[175px]"
                >
                  <option value="All">All statuses</option>
                  {HANDOFF_STATUS_ORDER.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-100 select-none">
                <input
                  type="checkbox"
                  checked={onlyIssues}
                  onChange={(e) => setOnlyIssues(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                Flagged issues only
              </label>
            </div>
          </div>
        </div>

        {filteredHandoffs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="No matching handoffs found"
              description="Try clearing your search term or relaxing the status and issue filters."
              action={
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('All');
                    setDirectionFilter('All');
                    setOnlyIssues(false);
                  }}
                  className="btn-secondary text-xs"
                >
                  Clear filters
                </button>
              }
            />
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pl-5 pr-3">Patient / ID</th>
                    <th className="py-3 px-3">Sending → Receiving</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Flags & Tasks</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 pl-3 pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHandoffs.map((h) => {
                    const openDisc =
                      h.analysis?.discrepancies.filter(
                        (d) => d.reviewStatus !== 'Verified by clinician'
                      ).length ?? 0;
                    const openMiss =
                      h.analysis?.missingInfo.filter((m) => m.status !== 'Resolved').length ?? 0;
                    const openTasks = h.tasks.filter((t) => t.status !== 'Completed').length;

                    return (
                      <tr
                        key={h.id}
                        onClick={() => onOpenHandoff(h.id)}
                        className="group cursor-pointer transition hover:bg-teal-50/35"
                      >
                        <td className="py-3.5 pl-5 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-navy-900 group-hover:text-teal-700">
                              {h.patient.fullName}
                            </span>
                            <PriorityBadge priority={h.priority} />
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            {h.id} · {h.patient.id}
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="text-xs font-medium text-slate-800">
                            {h.sendingOrgName}
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                            <ArrowRight className="h-3 w-3 text-teal-600 shrink-0" />
                            {h.receivingOrgName}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          {formatDate(h.createdDate)}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {openDisc > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                                <AlertTriangle className="h-3 w-3" />
                                {openDisc} conflict{openDisc > 1 ? 's' : ''}
                              </span>
                            )}
                            {openMiss > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                                {openMiss} missing
                              </span>
                            )}
                            {openTasks > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                {openTasks} task{openTasks > 1 ? 's' : ''}
                              </span>
                            )}
                            {openDisc === 0 && openMiss === 0 && openTasks === 0 && (
                              <span className="text-[11px] text-emerald-700 font-medium">
                                All clear
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <StatusBadge status={h.status} />
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 group-hover:underline">
                            Open
                            <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredHandoffs.map((h) => {
                const openDisc =
                  h.analysis?.discrepancies.filter(
                    (d) => d.reviewStatus !== 'Verified by clinician'
                  ).length ?? 0;
                const openMiss =
                  h.analysis?.missingInfo.filter((m) => m.status !== 'Resolved').length ?? 0;

                return (
                  <button
                    key={h.id}
                    onClick={() => onOpenHandoff(h.id)}
                    className="w-full text-left p-4 hover:bg-slate-50 transition space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-navy-900">{h.patient.fullName}</div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {h.id} · {h.patient.id} · {formatDate(h.createdDate)}
                        </div>
                      </div>
                      <StatusBadge status={h.status} />
                    </div>
                    <div className="text-xs text-slate-600">
                      {h.sendingOrgName} → {h.receivingOrgName}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {openDisc > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                          <AlertTriangle className="h-3 w-3" />
                          {openDisc} conflict{openDisc > 1 ? 's' : ''}
                        </span>
                      )}
                      {openMiss > 0 && (
                        <span className="inline-flex items-center rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          {openMiss} missing
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
