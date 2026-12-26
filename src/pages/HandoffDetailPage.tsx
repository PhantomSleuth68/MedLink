import React, { useState } from 'react';
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  FileText,
  MessageSquare,
  ClipboardList,
  History,
  Sparkles,
  Download,
  UserCheck,
  ShieldAlert,
  Plus,
  Send,
  Flag,
  Lock,
  Eye,
  Calendar,
  FileWarning,
  Link2,
} from 'lucide-react';
import {
  DemoUser,
  DocumentType,
  HANDOFF_STATUS_ORDER,
  HandoffRecord,
  HandoffStatus,
  HandoffTask,
  SourceDocument,
} from '../types';
import { ORGANISATIONS } from '../data/seedData';
import { ConsentRestrictionSummary } from '../services/consent';
import {
  canAcknowledgeHandoff,
  canRequestClarification,
  canTransitionStatus,
  getSelectableStatuses,
} from '../services/workflow';
import {
  downloadTextFile,
  formatDate,
  formatDateTime,
  generateId,
} from '../utils/format';
import {
  AnalysisModeBadge,
  PriorityBadge,
  StatusBadge,
  TaskStatusBadge,
  VerificationBadge,
} from '../components/Badges';
import { EmptyState, StatusStepper } from '../components/Feedback';

interface HandoffDetailPageProps {
  currentUser: DemoUser;
  handoff: HandoffRecord;
  restrictions: ConsentRestrictionSummary;
  underlyingUnverifiedCount: number;
  onBack: () => void;
  onMutateHandoff: (
    handoffId: string,
    updater: (prev: HandoffRecord) => HandoffRecord,
    toastMessage?: string,
    toastType?: 'success' | 'info' | 'error'
  ) => void;
  onNotify: (message: string, type?: 'success' | 'info' | 'error') => void;
  onOpenPatientPreview: () => void;
}

type DetailTab = 'overview' | 'documents' | 'tasks' | 'comments' | 'activity';

export const HandoffDetailPage: React.FC<HandoffDetailPageProps> = ({
  currentUser,
  handoff,
  restrictions,
  underlyingUnverifiedCount,
  onBack,
  onMutateHandoff,
  onNotify,
  onOpenPatientPreview,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [isReanalyzing, setIsReanalyzing] = useState(false);
  const [highlightedDocId, setHighlightedDocId] = useState<string | null>(null);

  // Draft -> Sent explicit human approval drawer
  const [showSendApproval, setShowSendApproval] = useState(false);
  const [sendApprovalChecked, setSendApprovalChecked] = useState(false);

  // Verification note modal state (inline drawer)
  const [verifyingDiscId, setVerifyingDiscId] = useState<string | null>(null);
  const [verifyNote, setVerifyNote] = useState('');

  // Clarification modal
  const [showClarifyBox, setShowClarifyBox] = useState(false);
  const [clarifyMessage, setClarifyMessage] = useState('');
  const [clarifyCreateTask, setClarifyCreateTask] = useState(true);

  // Add comment form
  const [commentText, setCommentText] = useState('');
  const [commentVisibility, setCommentVisibility] = useState<'internal' | 'patient_safe'>(
    'internal'
  );

  // Add task form
  const [showAddTask, setShowAddTask] = useState(false);
  const [taskDesc, setTaskDesc] = useState('');
  const [taskCategory, setTaskCategory] = useState<HandoffTask['category']>('Follow-up');
  const [taskOwner, setTaskOwner] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [taskPatientVisible, setTaskPatientVisible] = useState(false);

  // Add document form
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocType, setNewDocType] = useState<DocumentType>('Clinical note');
  const [newDocDate, setNewDocDate] = useState(new Date().toISOString().slice(0, 10));
  const [newDocContent, setNewDocContent] = useState('');
  const [newDocPatientVisible, setNewDocPatientVisible] = useState(false);

  const actorOrg =
    ORGANISATIONS.find((o) => o.id === currentUser.organisationId)?.name || 'Organisation';

  const statusIndex = HANDOFF_STATUS_ORDER.indexOf(handoff.status);
  const openDiscCount =
    handoff.analysis?.discrepancies.filter(
      (d) => d.reviewStatus !== 'Verified by clinician'
    ).length ?? 0;
  const openMissCount =
    handoff.analysis?.missingInfo.filter((m) => m.status !== 'Resolved').length ?? 0;
  const openTaskCount = handoff.tasks.filter((t) => t.status !== 'Completed').length;

  const pushActivity = (
    base: HandoffRecord,
    action: string,
    kind: HandoffRecord['activityLog'][number]['kind'],
    detail?: string,
    patientVisible = false
  ): HandoffRecord['activityLog'] => [
    ...base.activityLog,
    {
      id: generateId('act'),
      handoffId: base.id,
      timestamp: new Date().toISOString(),
      actorName: currentUser.name,
      actorOrg,
      action,
      detail,
      kind,
      patientVisible,
    },
  ];

  const ackCheck = canAcknowledgeHandoff(handoff, currentUser);
  const clarifyCheck = canRequestClarification(handoff, currentUser);
  const selectableStatuses = getSelectableStatuses(handoff, currentUser);

  const handleAcknowledge = () => {
    if (!ackCheck.allowed) {
      onNotify(ackCheck.reason || 'Acknowledgement is not permitted.', 'error');
      return;
    }
    const nowIso = new Date().toISOString();
    onMutateHandoff(
      handoff.id,
      (prev) => {
        const recheck = canAcknowledgeHandoff(prev, currentUser);
        if (!recheck.allowed) return prev;
        return {
          ...prev,
          status: 'Acknowledged',
          acknowledgedBy: currentUser.name,
          acknowledgedAt: nowIso,
          updatedAt: nowIso,
          comments: [
            ...prev.comments,
            {
              id: generateId('cmt'),
              handoffId: prev.id,
              authorName: currentUser.name,
              authorRole: currentUser.title,
              organisationName: actorOrg,
              timestamp: nowIso,
              visibility: 'patient_safe',
              type: 'acknowledgement',
              content: `Receipt acknowledged by ${actorOrg}.`,
            },
          ],
          activityLog: pushActivity(
            prev,
            'Receipt acknowledged',
            'acknowledged',
            `${actorOrg} confirmed receipt of handoff ${prev.id}.`,
            true
          ),
          patientSummaryNote: `${actorOrg} has received your care transfer details and is reviewing them.`,
        };
      },
      `Handoff ${handoff.id} acknowledged by ${actorOrg}.`
    );
  };

  const handleApproveAndSendDraft = () => {
    if (!sendApprovalChecked) {
      onNotify('Human clinician approval checkbox is required before sending.', 'error');
      return;
    }
    const check = canTransitionStatus(handoff, 'Sent', currentUser, {
      humanApprovalConfirmed: true,
    });
    if (!check.allowed) {
      onNotify(check.reason || 'Cannot send handoff.', 'error');
      return;
    }
    const nowIso = new Date().toISOString();
    onMutateHandoff(
      handoff.id,
      (prev) => ({
        ...prev,
        status: 'Sent',
        humanApprovalConfirmed: true,
        approvedBy: currentUser.name,
        approvedAt: nowIso,
        updatedAt: nowIso,
        activityLog: pushActivity(
          prev,
          'Handoff approved and sent',
          'status',
          `Human approval recorded by ${currentUser.name}.`,
          true
        ),
        patientSummaryNote: `Your care transfer has been sent to ${prev.receivingOrgName}.`,
      }),
      `Handoff ${handoff.id} approved and sent.`
    );
    setShowSendApproval(false);
    setSendApprovalChecked(false);
  };

  const handleStatusChange = (newStatus: HandoffStatus) => {
    if (newStatus === handoff.status) return;

    // Draft -> Sent requires explicit human approval UI
    if (handoff.status === 'Draft' && newStatus === 'Sent') {
      setShowSendApproval(true);
      setSendApprovalChecked(false);
      return;
    }

    // Sent -> Acknowledged delegates to acknowledge guard
    if (handoff.status === 'Sent' && newStatus === 'Acknowledged') {
      handleAcknowledge();
      return;
    }

    const check = canTransitionStatus(handoff, newStatus, currentUser);
    if (!check.allowed) {
      onNotify(check.reason || 'Transition not permitted.', 'error');
      return;
    }

    const nowIso = new Date().toISOString();
    onMutateHandoff(
      handoff.id,
      (prev) => {
        const recheck = canTransitionStatus(prev, newStatus, currentUser);
        if (!recheck.allowed) return prev;
        return {
          ...prev,
          status: newStatus,
          updatedAt: nowIso,
          activityLog: pushActivity(
            prev,
            `Status updated to ${newStatus}`,
            'status',
            `Previous status: ${prev.status}.`,
            true
          ),
          patientSummaryNote:
            newStatus === 'Completed'
              ? 'Your care transfer is complete. All participating organisations have recorded final follow-up.'
              : newStatus === 'Under review'
              ? `Your care team at ${prev.receivingOrgName} is actively reviewing your referral details.`
              : newStatus === 'Awaiting information'
              ? 'Your care teams are currently confirming additional details to ensure a safe transfer.'
              : prev.patientSummaryNote,
        };
      },
      `Status updated to "${newStatus}".`
    );
  };

  const handleReanalyze = async () => {
    setIsReanalyzing(true);
    await new Promise((r) => setTimeout(r, 350));
    const { runDeterministicAnalysis } = await import('../services/deterministicAnalyzer');
    const { mergeAnalysisPreservingVerifications } = await import('../services/verification');
    const nowIso = new Date().toISOString();

    onMutateHandoff(
      handoff.id,
      (prev) => {
        const fresh = runDeterministicAnalysis(prev);
        const merged = mergeAnalysisPreservingVerifications(prev.analysis, fresh.analysis);
        const preservedCount = merged.discrepancies.filter(
          (d) => d.reviewStatus === 'Verified by clinician'
        ).length;
        const reverifyCount = merged.discrepancies.filter(
          (d) => d.reviewStatus === 'Needs re-verification'
        ).length;

        return {
          ...prev,
          analysis: merged,
          updatedAt: nowIso,
          activityLog: pushActivity(
            prev,
            'Analysis re-run',
            'analysis',
            `Refreshed analysis across ${prev.documents.length} source record(s).${
              preservedCount > 0 ? ` Preserved ${preservedCount} clinician verification(s).` : ''
            }${
              reverifyCount > 0 ? ` Flagged ${reverifyCount} discrepancy(ies) for re-verification.` : ''
            }`,
            false
          ),
        };
      },
      'MedLink analysis refreshed (unchanged clinician verifications preserved).'
    );
    setIsReanalyzing(false);
  };

  const handleRecordVerification = (discId: string) => {
    if (!handoff.analysis) return;
    if (!verifyNote.trim()) return;
    const nowIso = new Date().toISOString();
    const discTitle =
      handoff.analysis.discrepancies.find((d) => d.id === discId)?.title || 'Discrepancy';

    onMutateHandoff(
      handoff.id,
      (prev) => {
        if (!prev.analysis) return prev;
        return {
          ...prev,
          updatedAt: nowIso,
          analysis: {
            ...prev.analysis,
            discrepancies: prev.analysis.discrepancies.map((d) =>
              d.id === discId
                ? {
                    ...d,
                    reviewStatus: 'Verified by clinician',
                    reviewedBy: `${currentUser.name} (${actorOrg})`,
                    reviewedAt: nowIso,
                    reviewerNote: verifyNote.trim(),
                  }
                : d
            ),
          },
          activityLog: pushActivity(
            prev,
            `Human verification logged: ${discTitle}`,
            'verification',
            verifyNote.trim(),
            false
          ),
        };
      },
      `Clinician verification recorded for "${discTitle}".`
    );
    setVerifyingDiscId(null);
    setVerifyNote('');
  };

  const handleSubmitClarification = () => {
    if (!clarifyCheck.allowed) {
      onNotify(clarifyCheck.reason || 'Clarification request is not permitted.', 'error');
      return;
    }
    if (!clarifyMessage.trim()) return;
    const nowIso = new Date().toISOString();

    onMutateHandoff(
      handoff.id,
      (prev) => {
        const newTasks = [...prev.tasks];
        if (clarifyCreateTask) {
          newTasks.unshift({
            id: generateId('task'),
            handoffId: prev.id,
            description: `Clarification requested: ${clarifyMessage.trim().slice(0, 120)}`,
            category: 'Missing record',
            responsible: prev.sendingOrgName,
            dueDate: null,
            status: 'Open',
            source: `Clarification request by ${currentUser.name}`,
            createdAt: nowIso,
            patientVisible: false,
          });
        }
        return {
          ...prev,
          status: 'Awaiting information',
          updatedAt: nowIso,
          tasks: newTasks,
          comments: [
            ...prev.comments,
            {
              id: generateId('cmt'),
              handoffId: prev.id,
              authorName: currentUser.name,
              authorRole: currentUser.title,
              organisationName: actorOrg,
              timestamp: nowIso,
              visibility: 'internal',
              type: 'clarification_request',
              content: clarifyMessage.trim(),
            },
          ],
          activityLog: pushActivity(
            prev,
            'Clarification requested — status set to Awaiting information',
            'clarification',
            clarifyMessage.trim(),
            true
          ),
          patientSummaryNote:
            'Your care teams have requested clarification on a few record details before completing your transfer.',
        };
      },
      'Clarification request sent and status set to Awaiting information.'
    );
    setClarifyMessage('');
    setShowClarifyBox(false);
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    const nowIso = new Date().toISOString();
    onMutateHandoff(
      handoff.id,
      (prev) => ({
        ...prev,
        updatedAt: nowIso,
        comments: [
          ...prev.comments,
          {
            id: generateId('cmt'),
            handoffId: prev.id,
            authorName: currentUser.name,
            authorRole: currentUser.title,
            organisationName: actorOrg,
            timestamp: nowIso,
            visibility: commentVisibility,
            type: 'comment',
            content: commentText.trim(),
          },
        ],
        activityLog: pushActivity(
          prev,
          commentVisibility === 'internal' ? 'Internal note added' : 'Patient-safe update posted',
          'comment',
          commentText.trim(),
          commentVisibility === 'patient_safe'
        ),
      }),
      'Comment added to handoff.'
    );
    setCommentText('');
  };

  const handleToggleTask = (taskId: string) => {
    const nowIso = new Date().toISOString();
    const target = handoff.tasks.find((t) => t.id === taskId);
    if (!target) return;
    const markingDone = target.status !== 'Completed';

    onMutateHandoff(
      handoff.id,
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
        activityLog: pushActivity(
          prev,
          markingDone ? `Task completed: ${target.description}` : `Task reopened: ${target.description}`,
          'task',
          markingDone ? `Completed by ${currentUser.name} (${actorOrg}).` : 'Reopened for follow-up.',
          target.patientVisible
        ),
      }),
      markingDone ? 'Task completed and activity log updated.' : 'Task reopened.'
    );
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskDesc.trim()) return;
    const nowIso = new Date().toISOString();
    const newTask: HandoffTask = {
      id: generateId('task'),
      handoffId: handoff.id,
      description: taskDesc.trim(),
      category: taskCategory,
      responsible: taskOwner.trim() || null,
      dueDate: taskDue || null,
      status: 'Open',
      source: `Added by ${currentUser.name} (${actorOrg})`,
      createdAt: nowIso,
      patientVisible: taskPatientVisible,
    };

    onMutateHandoff(
      handoff.id,
      (prev) => ({
        ...prev,
        updatedAt: nowIso,
        tasks: [newTask, ...prev.tasks],
        activityLog: pushActivity(
          prev,
          `Task created: ${newTask.description}`,
          'task',
          `Owner: ${newTask.responsible ?? 'Unassigned'} · Due: ${newTask.dueDate ?? 'Not specified'}`,
          taskPatientVisible
        ),
      }),
      'Outstanding task added.'
    );
    setTaskDesc('');
    setTaskOwner('');
    setTaskDue('');
    setShowAddTask(false);
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocTitle.trim() || !newDocContent.trim()) return;
    const nowIso = new Date().toISOString();
    const newDoc: SourceDocument = {
      id: generateId('doc'),
      title: newDocTitle.trim(),
      type: newDocType,
      organisationName: actorOrg,
      date: newDocDate,
      author: currentUser.name,
      content: newDocContent.trim(),
      patientVisible: newDocPatientVisible,
    };

    // Analyze against prev in updater? analyzeHandoff is async, so run deterministic analysis
    // inside updater when in demo mode (always preserving prior verifications!).
    const { runDeterministicAnalysis } = await import('../services/deterministicAnalyzer');
    const { mergeAnalysisPreservingVerifications } = await import('../services/verification');

    onMutateHandoff(
      handoff.id,
      (prev) => {
        const draftWithDoc: HandoffRecord = {
          ...prev,
          documents: [...prev.documents, newDoc],
          updatedAt: nowIso,
        };
        const fresh = runDeterministicAnalysis(draftWithDoc);
        const merged = mergeAnalysisPreservingVerifications(prev.analysis, fresh.analysis);
        return {
          ...draftWithDoc,
          analysis: merged,
          activityLog: pushActivity(
            prev,
            `Source document added: ${newDoc.title}`,
            'document',
            'Analysis automatically refreshed while preserving unchanged clinician verifications.',
            newDocPatientVisible
          ),
        };
      },
      'Document added and analysis updated.'
    );

    setNewDocTitle('');
    setNewDocContent('');
    setShowAddDoc(false);
  };

  const jumpToSource = (docId: string) => {
    if (docId === 'handoff-form' || docId === 'all-records') return;
    setHighlightedDocId(docId);
    setActiveTab('documents');
    setTimeout(() => setHighlightedDocId(null), 3500);
  };

  const handleExportSummary = () => {
    const lines = [
      `MEDLINK HANDOFF SUMMARY — ${handoff.id}`,
      `Notice: Fictional demo data only. Coordination tool, not a diagnostic or treatment record.`,
      `--------------------------------------------------`,
      `Patient: ${handoff.patient.fullName} (${handoff.patient.id})`,
      `Sending Organisation: ${handoff.sendingOrgName}`,
      `Receiving Organisation: ${handoff.receivingOrgName}`,
      `Status: ${handoff.status}`,
      `Created: ${handoff.createdDate}`,
      `Follow-Up Appointment: ${handoff.followUpAppointmentDate ?? 'Not confirmed'}`,
      ...(restrictions.isRestrictedForViewer
        ? [
            `CONSENT RESTRICTIONS: Withheld from receiving organisation — ${restrictions.restrictedCategories.join(
              ', '
            )}`,
          ]
        : []),
      ``,
      `STRUCTURED SUMMARY:`,
      handoff.analysis?.structuredSummary ?? 'Not yet analysed.',
      ``,
      `DISCREPANCIES REQUIRING HUMAN VERIFICATION (${handoff.analysis?.discrepancies.length ?? 0}):`,
      ...(handoff.analysis?.discrepancies.map(
        (d, i) =>
          `${i + 1}. ${d.title} [${d.reviewStatus}]\n   Why: ${d.whyItConflicts}\n   Sources: ${d.conflictingValues
            .map((v) => `${v.value} (${v.sourceDocumentTitle}, ${v.sourceDate})`)
            .join(' | ')}`
      ) ?? ['None']),
      ``,
      `OUTSTANDING TASKS (${openTaskCount} open):`,
      ...handoff.tasks.map(
        (t) =>
          `- [${t.status}] ${t.description} | Owner: ${t.responsible ?? 'Unassigned'} | Due: ${
            t.dueDate ?? 'Not specified'
          }`
      ),
    ];
    downloadTextFile(`MedLink-${handoff.id}.txt`, lines.join('\n'));
  };

  const tabs: Array<{ id: DetailTab; label: string; icon: React.ReactNode; count?: number }> = [
    {
      id: 'overview',
      label: 'Overview & Analysis',
      icon: <Sparkles className="h-4 w-4" />,
      count: openDiscCount + openMissCount > 0 ? openDiscCount + openMissCount : undefined,
    },
    {
      id: 'documents',
      label: 'Source Documents',
      icon: <FileText className="h-4 w-4" />,
      count: handoff.documents.length,
    },
    {
      id: 'tasks',
      label: 'Tasks',
      icon: <ClipboardList className="h-4 w-4" />,
      count: openTaskCount > 0 ? openTaskCount : undefined,
    },
    {
      id: 'comments',
      label: 'Comments & Requests',
      icon: <MessageSquare className="h-4 w-4" />,
      count: handoff.comments.length > 0 ? handoff.comments.length : undefined,
    },
    {
      id: 'activity',
      label: 'Activity Log',
      icon: <History className="h-4 w-4" />,
      count: handoff.activityLog.length,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb + Handoff Header */}
      <div className="card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2">
            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-navy-900 no-print"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dashboard
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-navy-900">
                {handoff.patient.fullName}
              </h1>
              <span className="text-xs font-semibold text-slate-500 tabular-nums bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                {handoff.id} · {handoff.patient.id}
              </span>
              <PriorityBadge priority={handoff.priority} />
              <StatusBadge status={handoff.status} size="md" />
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span>
                <strong className="text-slate-800">From:</strong> {handoff.sendingOrgName}
              </span>
              <span>
                <strong className="text-slate-800">To:</strong> {handoff.receivingOrgName}
              </span>
              <span className="tabular-nums">
                <strong className="text-slate-800">Created:</strong> {formatDate(handoff.createdDate)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <strong className="text-slate-800">Follow-up:</strong>{' '}
                {handoff.followUpAppointmentDate ? (
                  formatDate(handoff.followUpAppointmentDate)
                ) : (
                  <span className="text-amber-700 font-medium">Not confirmed</span>
                )}
              </span>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-2 no-print">
            {ackCheck.allowed && (
              <button onClick={handleAcknowledge} className="btn-teal text-xs py-2">
                <UserCheck className="h-4 w-4" />
                Acknowledge Receipt
              </button>
            )}
            {clarifyCheck.allowed && (
              <button
                onClick={() => setShowClarifyBox((prev) => !prev)}
                className="btn-secondary text-xs py-2"
              >
                <Flag className="h-3.5 w-3.5 text-amber-600" />
                Request Clarification
              </button>
            )}
            {handoff.status === 'Draft' && selectableStatuses.includes('Sent') && (
              <button
                onClick={() => {
                  setShowSendApproval(true);
                  setSendApprovalChecked(false);
                }}
                className="btn-primary text-xs py-2"
              >
                <Send className="h-3.5 w-3.5" />
                Approve & Send
              </button>
            )}
            <select
              value={handoff.status}
              onChange={(e) => handleStatusChange(e.target.value as HandoffStatus)}
              disabled={selectableStatuses.length === 0}
              aria-label="Update handoff status"
              title={
                selectableStatuses.length === 0
                  ? 'No further status transitions available for your role at this stage.'
                  : 'Transition handoff to next valid workflow status'
              }
              className="input-field w-auto py-2 text-xs font-medium min-w-[165px]"
            >
              <option value={handoff.status}>Status: {handoff.status}</option>
              {selectableStatuses.map((st) => (
                <option key={st} value={st}>
                  Move to: {st}
                </option>
              ))}
            </select>
            <button
              onClick={handleExportSummary}
              className="btn-ghost text-xs py-2 border border-slate-200"
              title="Download summary text"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={onOpenPatientPreview}
              className="btn-ghost text-xs py-2 border border-slate-200"
              title="Preview patient-facing view"
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Patient View</span>
            </button>
          </div>
        </div>

        {/* Consent restriction notice */}
        {restrictions.isRestrictedForViewer && (
          <div
            role="status"
            className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 flex items-start gap-2.5"
          >
            <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Restricted by patient consent:</strong> The following categories are
              withheld from <strong>{handoff.receivingOrgName}</strong> across this view,
              document text, search, tasks, and exports:{' '}
              <strong>{restrictions.restrictedCategories.join(', ')}</strong>.
            </div>
          </div>
        )}
        {!restrictions.isRestrictedForViewer && restrictions.restrictedCategories.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 flex items-start gap-2">
            <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0 mt-0.5" />
            <span>
              Sending organisation view: Patient has restricted{' '}
              <strong>{restrictions.restrictedCategories.join(', ')}</strong> from the receiving
              organisation.
            </span>
          </div>
        )}

        {/* Workflow hint when completion is blocked by unverified discrepancies */}
        {handoff.status === 'Under review' && underlyingUnverifiedCount > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-[11px] text-amber-900">
            <strong>Workflow check:</strong> Completion is blocked until clinician verification
            is logged for all {underlyingUnverifiedCount} unverified discrepanc
            {underlyingUnverifiedCount === 1 ? 'y' : 'ies'}.
          </div>
        )}

        {/* Inline Draft -> Sent Human Approval Box */}
        {showSendApproval && (
          <div className="rounded-xl border border-navy-200 bg-navy-50/80 p-4 space-y-3 no-print">
            <div className="text-xs font-bold text-navy-900">
              Human Approval Required Before Sending Draft
            </div>
            <label className="flex items-start gap-2.5 text-xs text-navy-900 cursor-pointer">
              <input
                type="checkbox"
                checked={sendApprovalChecked}
                onChange={(e) => setSendApprovalChecked(e.target.checked)}
                className="mt-0.5 rounded border-navy-300 text-teal-600 focus:ring-teal-500"
              />
              <span>
                I confirm I have reviewed this fictional draft handoff and approve sending it to{' '}
                <strong>{handoff.receivingOrgName}</strong>.
              </span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowSendApproval(false);
                  setSendApprovalChecked(false);
                }}
                className="btn-ghost text-xs py-1.5"
              >
                Cancel
              </button>
              <button
                onClick={handleApproveAndSendDraft}
                disabled={!sendApprovalChecked}
                className="btn-primary text-xs py-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                Confirm & Send Handoff
              </button>
            </div>
          </div>
        )}

        {/* Inline Clarification Drawer */}
        {showClarifyBox && (
          <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-3 no-print">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                <Flag className="h-4 w-4 text-amber-600" />
                Flag Missing Information / Request Clarification
              </div>
              <button
                onClick={() => setShowClarifyBox(false)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Cancel
              </button>
            </div>
            <textarea
              rows={2}
              value={clarifyMessage}
              onChange={(e) => setClarifyMessage(e.target.value)}
              placeholder="Specify which medication dose, lab test name, allergy detail, or owner needs confirmation..."
              className="input-field bg-white text-xs"
            />
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clarifyCreateTask}
                  onChange={(e) => setClarifyCreateTask(e.target.checked)}
                  className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                />
                Automatically create an outstanding task assigned to {handoff.sendingOrgName}
              </label>
              <button onClick={handleSubmitClarification} className="btn-primary text-xs py-1.5">
                <Send className="h-3.5 w-3.5" />
                Send Clarification Request
              </button>
            </div>
          </div>
        )}

        {/* Workflow Status Stepper */}
        <div className="pt-4 border-t border-slate-100">
          <StatusStepper
            steps={HANDOFF_STATUS_ORDER}
            currentStepIndex={statusIndex}
            highlightWarningIndex={handoff.status === 'Awaiting information' ? 3 : undefined}
          />
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 pb-px no-print">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
                active
                  ? 'border-teal-600 text-teal-800 bg-teal-50/40'
                  : 'border-transparent text-slate-600 hover:text-navy-900 hover:bg-slate-100/70'
              }`}
            >
              {tab.icon}
              {tab.label}
              {tab.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    active ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & ANALYSIS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* AI Analysis Mode Banner & Structured Summary */}
          <section className="card p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-bold text-navy-900">
                  Structured Handoff Summary
                </h2>
                {handoff.analysis && (
                  <AnalysisModeBadge
                    mode={handoff.analysis.mode}
                    label={handoff.analysis.providerLabel}
                  />
                )}
              </div>
              <button
                onClick={handleReanalyze}
                disabled={isReanalyzing}
                className="btn-secondary text-xs py-1.5 self-start sm:self-center no-print"
              >
                <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                {isReanalyzing ? 'Analysing...' : 'Re-run Analysis'}
              </button>
            </div>

            {handoff.analysis?.fallbackNotice && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                {handoff.analysis.fallbackNotice}
              </div>
            )}

            <p className="text-sm text-slate-700 leading-relaxed">
              {handoff.analysis?.structuredSummary || handoff.reasonForReferral}
            </p>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-slate-600">
              <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {handoff.analysis?.disclaimer ||
                  'Simulated Analysis (Demo Mode): Human verification is required. MedLink never makes clinical decisions or resolves conflicting medical information automatically.'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-[11px] font-medium text-slate-500">
                  Discrepancies Found
                </div>
                <div className="mt-0.5 text-2xl font-bold text-rose-700 tabular-nums">
                  {handoff.analysis?.discrepancies.length ?? 0}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-[11px] font-medium text-slate-500">
                  Missing Information Items
                </div>
                <div className="mt-0.5 text-2xl font-bold text-amber-700 tabular-nums">
                  {handoff.analysis?.missingInfo.length ?? 0}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-[11px] font-medium text-slate-500">
                  Source-Linked Claims
                </div>
                <div className="mt-0.5 text-2xl font-bold text-navy-900 tabular-nums">
                  {handoff.analysis?.claims.length ?? 0}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-[11px] font-medium text-slate-500">
                  Consent Status
                </div>
                <div className="mt-1 text-xs font-bold text-emerald-700 flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5" />
                  Recorded ({handoff.consent.shareReferralSummary ? 'Active' : 'Limited'})
                </div>
              </div>
            </div>
          </section>

          {/* Discrepancies Requiring Human Verification */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-600" />
                Detected Discrepancies ({handoff.analysis?.discrepancies.length ?? 0})
              </h2>
              <span className="text-xs text-slate-500">
                MedLink never silently resolves conflicts
              </span>
            </div>

            {!handoff.analysis || handoff.analysis.discrepancies.length === 0 ? (
              <div className="card p-5 text-xs text-slate-600 flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                No conflicting medication or allergy values were detected across the supplied
                source documents. Always confirm manually with the original records.
              </div>
            ) : (
              <div className="space-y-4">
                {handoff.analysis.discrepancies.map((disc) => {
                  const isVerified = disc.reviewStatus === 'Verified by clinician';
                  const needsReverify = disc.reviewStatus === 'Needs re-verification';
                  return (
                    <div
                      key={disc.id}
                      className={`card overflow-hidden border-l-4 ${
                        isVerified
                          ? 'border-l-emerald-500'
                          : needsReverify
                          ? 'border-l-amber-500'
                          : 'border-l-rose-500'
                      }`}
                    >
                      <div className="p-5 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-bold text-navy-900">
                                {disc.title}
                              </h3>
                              <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                                {disc.category}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                                  isVerified
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : needsReverify
                                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                                    : 'bg-rose-50 text-rose-800 border-rose-200'
                                }`}
                              >
                                {isVerified
                                  ? 'Verified by clinician'
                                  : needsReverify
                                  ? 'Needs re-verification'
                                  : 'Human verification required'}
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs text-slate-700">{disc.summary}</p>
                          </div>
                        </div>

                        {needsReverify && disc.previousVerification && (
                          <div className="rounded-lg bg-amber-50 border border-amber-300 p-3 text-xs text-amber-950 space-y-1">
                            <div className="font-bold">
                              Previous Verification Invalidated — Renewed Review Required
                            </div>
                            <p>{disc.previousVerification.changeReason}</p>
                            <div className="text-[11px] text-amber-900">
                              Prior note by {disc.previousVerification.reviewedBy} (
                              {formatDateTime(disc.previousVerification.reviewedAt)}): &ldquo;
                              {disc.previousVerification.reviewerNote}&rdquo;
                            </div>
                          </div>
                        )}

                        {/* Side-by-side conflicting values */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                          {disc.conflictingValues.map((cv, idx) => (
                            <div
                              key={`${disc.id}-${idx}`}
                              className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5"
                            >
                              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Recorded Value #{idx + 1}
                              </div>
                              <div className="text-sm font-bold text-navy-900">
                                {cv.value}
                              </div>
                              <div className="pt-1 border-t border-slate-200/80 text-[11px] text-slate-600 space-y-0.5">
                                <button
                                  onClick={() => jumpToSource(cv.sourceDocumentId)}
                                  className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline text-left"
                                >
                                  <Link2 className="h-3 w-3 shrink-0" />
                                  {cv.sourceDocumentTitle}
                                </button>
                                <div className="tabular-nums">
                                  {cv.organisationName} · {formatDate(cv.sourceDate)}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Why it conflicts */}
                        <div className="rounded-lg bg-rose-50/60 border border-rose-100 p-3 text-xs text-slate-700">
                          <strong className="text-rose-900">Why this conflicts:</strong>{' '}
                          {disc.whyItConflicts}
                        </div>

                        {/* Verification Log or Action */}
                        {isVerified ? (
                          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-950">
                            <div className="font-bold flex items-center gap-1.5">
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              Human Verification Recorded
                            </div>
                            <p className="mt-1">{disc.reviewerNote}</p>
                            <div className="mt-1 text-[11px] text-emerald-800">
                              Reviewed by {disc.reviewedBy} · {formatDateTime(disc.reviewedAt)}
                            </div>
                          </div>
                        ) : verifyingDiscId === disc.id ? (
                          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2.5 no-print">
                            <label className="label-text mb-0">
                              Record clinician verification note (never auto-resolved)
                            </label>
                            <textarea
                              rows={2}
                              value={verifyNote}
                              onChange={(e) => setVerifyNote(e.target.value)}
                              placeholder="Document how the discrepancy was confirmed directly with the prescriber, pharmacy, or patient..."
                              className="input-field bg-white text-xs"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => {
                                  setVerifyingDiscId(null);
                                  setVerifyNote('');
                                }}
                                className="btn-ghost text-xs py-1.5"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={() => handleRecordVerification(disc.id)}
                                className="btn-teal text-xs py-1.5"
                              >
                                Save Verification Record
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 no-print">
                            <span className="text-[11px] text-slate-500">
                              MedLink does not recommend which value is correct.
                            </span>
                            <button
                              onClick={() => setVerifyingDiscId(disc.id)}
                              className="btn-secondary text-xs py-1.5"
                            >
                              <UserCheck className="h-3.5 w-3.5 text-teal-600" />
                              Log Human Verification
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Missing Information */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
              <FileWarning className="h-4 w-4 text-amber-600" />
              Missing & Unspecified Information ({handoff.analysis?.missingInfo.length ?? 0})
            </h2>

            {!handoff.analysis || handoff.analysis.missingInfo.length === 0 ? (
              <div className="card p-5 text-xs text-slate-600 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                No missing or unspecified required fields flagged.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {handoff.analysis.missingInfo.map((miss) => (
                  <div
                    key={miss.id}
                    className="card p-4 border-l-4 border-l-amber-400 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-navy-900">{miss.field}</h3>
                      <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800 whitespace-nowrap">
                        {miss.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{miss.description}</p>
                    <div className="text-[11px] text-slate-500">
                      <strong className="text-slate-700">Impact:</strong> {miss.impact}
                    </div>
                    {miss.sourceDocumentTitle && (
                      <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                        Source:{' '}
                        {miss.sourceDocumentId ? (
                          <button
                            onClick={() => jumpToSource(miss.sourceDocumentId!)}
                            className="font-medium text-teal-700 hover:underline"
                          >
                            {miss.sourceDocumentTitle}
                          </button>
                        ) : (
                          <span>{miss.sourceDocumentTitle}</span>
                        )}
                        {miss.sourceDate ? ` · ${formatDate(miss.sourceDate)}` : ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Source-Linked Extracted Claims Table */}
          <section className="card overflow-hidden">
            <div className="p-5 border-b border-slate-200">
              <h2 className="text-base font-bold text-navy-900">
                Source-Linked Extracted Claims
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Every extracted item is linked back to its originating document and distinguishes confirmed from unverified, conflicting, or missing entries.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pl-5 pr-3">Category</th>
                    <th className="py-3 px-3">Claim / Value</th>
                    <th className="py-3 px-3">State</th>
                    <th className="py-3 px-3">Source Record</th>
                    <th className="py-3 pl-3 pr-5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(handoff.analysis?.claims ?? []).map((claim) => (
                    <tr key={claim.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pl-5 pr-3 font-medium text-slate-600 whitespace-nowrap">
                        {claim.category}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-navy-900">{claim.label}</div>
                        <div className="text-slate-700 mt-0.5">{claim.value}</div>
                        {claim.notes && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{claim.notes}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <VerificationBadge state={claim.verificationState} />
                      </td>
                      <td className="py-3 px-3">
                        {claim.sourceDocumentId !== 'handoff-form' &&
                        claim.sourceDocumentId !== 'all-records' ? (
                          <button
                            onClick={() => jumpToSource(claim.sourceDocumentId)}
                            className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline text-left"
                          >
                            <Link2 className="h-3 w-3 shrink-0" />
                            {claim.sourceDocumentTitle}
                          </button>
                        ) : (
                          <span className="text-slate-600">{claim.sourceDocumentTitle}</span>
                        )}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-slate-500 whitespace-nowrap tabular-nums">
                        {formatDate(claim.sourceDate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: SOURCE DOCUMENTS */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Supplied Source Documents ({handoff.documents.length})
              </h2>
              <p className="text-xs text-slate-500">
                Adding a new document automatically re-runs analysis across all records.
              </p>
            </div>
            <button
              onClick={() => setShowAddDoc((prev) => !prev)}
              className="btn-primary text-xs py-2 self-start"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Source Document / Note
            </button>
          </div>

          {showAddDoc && (
            <form onSubmit={handleAddDocument} className="card p-5 space-y-3 border-teal-300">
              <h3 className="text-sm font-bold text-navy-900">Add New Document Note</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="label-text">Title *</label>
                  <input
                    required
                    type="text"
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                    placeholder="e.g., Pharmacy reconciliation call"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="label-text">Document Type</label>
                  <select
                    value={newDocType}
                    onChange={(e) => setNewDocType(e.target.value as DocumentType)}
                    className="input-field"
                  >
                    <option value="Clinical note">Clinical note</option>
                    <option value="Laboratory report">Laboratory report</option>
                    <option value="Medication list">Medication list</option>
                    <option value="Hospital discharge summary">Hospital discharge summary</option>
                    <option value="Community clinic follow-up">Community clinic follow-up</option>
                    <option value="Referral request">Referral request</option>
                  </select>
                </div>
                <div>
                  <label className="label-text">Date</label>
                  <input
                    type="date"
                    value={newDocDate}
                    onChange={(e) => setNewDocDate(e.target.value)}
                    className="input-field tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="label-text">Content *</label>
                <textarea
                  required
                  rows={4}
                  value={newDocContent}
                  onChange={(e) => setNewDocContent(e.target.value)}
                  placeholder="Enter note text — MedLink will automatically compare against existing records..."
                  className="input-field font-mono text-xs"
                />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newDocPatientVisible}
                    onChange={(e) => setNewDocPatientVisible(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600"
                  />
                  Authorised for patient-facing summary view
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddDoc(false)}
                    className="btn-ghost text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-teal text-xs">
                    Save & Re-analyse
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="space-y-4">
            {handoff.documents.map((doc) => {
              const isHighlighted = highlightedDocId === doc.id;
              return (
                <article
                  key={doc.id}
                  className={`card p-5 space-y-3 transition ${
                    isHighlighted ? 'ring-2 ring-teal-500 border-teal-400 bg-teal-50/20' : ''
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <FileText className="h-4 w-4 text-teal-600" />
                        <h3 className="text-sm font-bold text-navy-900">{doc.title}</h3>
                        <span className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {doc.type}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                            doc.patientVisible
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {doc.patientVisible ? 'Patient-visible' : 'Internal only'}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {doc.organisationName}
                        {doc.author ? ` · ${doc.author}` : ''} ·{' '}
                        <span className="tabular-nums">{formatDate(doc.date)}</span>
                      </div>
                    </div>
                  </div>
                  <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-800 font-mono leading-relaxed">
                    {doc.content}
                  </pre>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: TASKS */}
      {activeTab === 'tasks' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Outstanding Follow-Up Tasks ({handoff.tasks.length})
              </h2>
              <p className="text-xs text-slate-500">
                Unassigned owners and unspecified deadlines are shown explicitly — never invented.
              </p>
            </div>
            <button
              onClick={() => setShowAddTask((prev) => !prev)}
              className="btn-primary text-xs py-2 self-start"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Task
            </button>
          </div>

          {showAddTask && (
            <form onSubmit={handleAddTask} className="card p-5 space-y-3 border-teal-300">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="label-text">Task Description *</label>
                  <input
                    required
                    type="text"
                    value={taskDesc}
                    onChange={(e) => setTaskDesc(e.target.value)}
                    placeholder="e.g., Obtain missing laboratory report from outpatient lab"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="label-text">Category</label>
                  <select
                    value={taskCategory}
                    onChange={(e) => setTaskCategory(e.target.value as HandoffTask['category'])}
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
                  <label className="label-text">Responsible Org or Person (optional)</label>
                  <input
                    type="text"
                    value={taskOwner}
                    onChange={(e) => setTaskOwner(e.target.value)}
                    placeholder="Leave blank to show Unassigned"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="label-text">Due Date (optional)</label>
                  <input
                    type="date"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    className="input-field tabular-nums"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={taskPatientVisible}
                      onChange={(e) => setTaskPatientVisible(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600"
                    />
                    Visible in patient-facing progress view
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddTask(false)}
                  className="btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-teal text-xs">
                  Create Task
                </button>
              </div>
            </form>
          )}

          {handoff.tasks.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="h-5 w-5" />}
              title="No tasks linked yet"
              description="Add follow-up tasks to ensure pending lab reports, discrepancies, and appointments are tracked."
            />
          ) : (
            <div className="card divide-y divide-slate-100">
              {handoff.tasks.map((task) => {
                const done = task.status === 'Completed';
                return (
                  <div
                    key={task.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-start gap-3 hover:bg-slate-50/70 transition"
                  >
                    <button
                      onClick={() => handleToggleTask(task.id)}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${
                        done
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 bg-white hover:border-teal-600'
                      }`}
                      aria-label={done ? 'Reopen task' : 'Complete task'}
                    >
                      {done && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </button>
                    <div className="flex-1 min-w-0 space-y-1">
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
                        <span>
                          <strong className="text-slate-700">Responsible:</strong>{' '}
                          {task.responsible ?? (
                            <span className="text-amber-700 font-medium">Unassigned</span>
                          )}
                        </span>
                        <span className="tabular-nums">
                          <strong className="text-slate-700">Due:</strong>{' '}
                          {task.dueDate ? (
                            formatDate(task.dueDate)
                          ) : (
                            <span className="italic text-slate-500">Not specified</span>
                          )}
                        </span>
                        <span>
                          <strong className="text-slate-700">Source:</strong> {task.source}
                        </span>
                      </div>
                      {done && task.completedBy && (
                        <div className="text-[11px] text-emerald-700">
                          Completed by {task.completedBy} on {formatDateTime(task.completedAt)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: COMMENTS & REQUESTS */}
      {activeTab === 'comments' && (
        <div className="space-y-4">
          <form onSubmit={handleAddComment} className="card p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h2 className="text-sm font-bold text-navy-900">
                Add Comment or Coordination Update
              </h2>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setCommentVisibility('internal')}
                  className={`rounded-lg px-2.5 py-1 border font-medium ${
                    commentVisibility === 'internal'
                      ? 'bg-navy-800 text-white border-navy-800'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  Internal (Hidden from Patient)
                </button>
                <button
                  type="button"
                  onClick={() => setCommentVisibility('patient_safe')}
                  className={`rounded-lg px-2.5 py-1 border font-medium ${
                    commentVisibility === 'patient_safe'
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  Patient-Safe Update
                </button>
              </div>
            </div>
            <textarea
              rows={3}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={
                commentVisibility === 'internal'
                  ? 'Internal staff note between organisations (not visible in patient portal)...'
                  : 'Clear, non-diagnostic status update visible to the patient...'
              }
              className="input-field"
            />
            <div className="flex justify-end">
              <button type="submit" className="btn-primary text-xs">
                <Send className="h-3.5 w-3.5" />
                Post {commentVisibility === 'internal' ? 'Internal Note' : 'Patient-Safe Update'}
              </button>
            </div>
          </form>

          {handoff.comments.length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="h-5 w-5" />}
              title="No comments yet"
              description="Use comments for inter-organisation clarification, acknowledgement notes, or patient-safe updates."
            />
          ) : (
            <div className="space-y-3">
              {handoff.comments
                .slice()
                .reverse()
                .map((cmt) => (
                  <div
                    key={cmt.id}
                    className={`card p-4 space-y-2 border-l-4 ${
                      cmt.type === 'clarification_request'
                        ? 'border-l-amber-500'
                        : cmt.visibility === 'patient_safe'
                        ? 'border-l-teal-500'
                        : 'border-l-navy-600'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-navy-900">{cmt.authorName}</span>
                        <span className="text-slate-500">{cmt.organisationName}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                            cmt.visibility === 'internal'
                              ? 'bg-slate-100 text-slate-700 border-slate-200'
                              : 'bg-teal-50 text-teal-800 border-teal-200'
                          }`}
                        >
                          {cmt.visibility === 'internal'
                            ? 'Internal — Hidden from Patient'
                            : 'Patient-Safe'}
                        </span>
                        {cmt.type === 'clarification_request' && (
                          <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            Clarification Request
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTime(cmt.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {cmt.content}
                    </p>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CHRONOLOGICAL ACTIVITY LOG */}
      {activeTab === 'activity' && (
        <section className="card p-5 sm:p-6">
          <h2 className="text-base font-bold text-navy-900 mb-1">
            Chronological Activity Log
          </h2>
          <p className="text-xs text-slate-500 mb-5">
            Complete audit trail of handoff actions, acknowledgements, analysis runs, verifications, and completed tasks.
          </p>

          <div className="space-y-4">
            {handoff.activityLog
              .slice()
              .reverse()
              .map((entry) => (
                <div
                  key={entry.id}
                  className="relative pl-6 pb-4 border-l-2 border-slate-200 last:border-l-transparent last:pb-0"
                >
                  <span
                    className={`absolute -left-[6px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white ${
                      entry.kind === 'clarification'
                        ? 'bg-amber-500'
                        : entry.kind === 'verification' || entry.kind === 'acknowledged'
                        ? 'bg-emerald-500'
                        : entry.kind === 'analysis'
                        ? 'bg-teal-600'
                        : 'bg-navy-700'
                    }`}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-navy-900">{entry.action}</span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {formatDateTime(entry.timestamp)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {entry.actorName} · {entry.actorOrg}
                    {!entry.patientVisible && (
                      <span className="ml-2 inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        Internal
                      </span>
                    )}
                  </div>
                  {entry.detail && (
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      {entry.detail}
                    </p>
                  )}
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
};
