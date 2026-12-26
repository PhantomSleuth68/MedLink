import React from 'react';
import {
  ShieldCheck,
  Building2,
  Hospital,
  CheckCircle2,
  Clock,
  Lock,
  Calendar,
  Info,
} from 'lucide-react';
import { ConsentPermissions, HandoffRecord } from '../types';
import { formatDate, formatDateTime } from '../utils/format';
import { StatusStepper } from '../components/Feedback';

interface PatientViewPageProps {
  handoff: HandoffRecord;
  isPreviewMode: boolean;
  onUpdateConsent: (handoffId: string, updated: ConsentPermissions) => void;
  onBackToDashboard?: () => void;
}

const PATIENT_STEPS = [
  'Care transfer prepared',
  'Sent to hospital',
  'Received by care team',
  'Confirming details',
  'Care team review',
  'Transfer complete',
];

function statusToPatientStep(status: HandoffRecord['status']): number {
  switch (status) {
    case 'Draft':
      return 0;
    case 'Sent':
      return 1;
    case 'Acknowledged':
      return 2;
    case 'Awaiting information':
      return 3;
    case 'Under review':
      return 4;
    case 'Completed':
      return 5;
  }
}

export const PatientViewPage: React.FC<PatientViewPageProps> = ({
  handoff,
  isPreviewMode,
  onUpdateConsent,
  onBackToDashboard,
}) => {
  const stepIndex = statusToPatientStep(handoff.status);

  // STRICT PRIVACY FILTER: Never show internal org comments, internal tasks, or unverified draft notes
  const patientUpdates = handoff.activityLog
    .filter((entry) => entry.patientVisible)
    .slice()
    .reverse();

  const patientTasks = handoff.tasks.filter((t) => t.patientVisible);

  const toggleConsent = (key: keyof Pick<
    ConsentPermissions,
    | 'shareReferralSummary'
    | 'shareMedicationHistory'
    | 'shareAllergiesAndRisks'
    | 'sharePendingTests'
    | 'allowInterOrgUpdates'
  >) => {
    onUpdateConsent(handoff.id, {
      ...handoff.consent,
      [key]: !handoff.consent[key],
      consentedAt: new Date().toISOString(),
    });
  };

  const consentItems: Array<{
    key: keyof Pick<
      ConsentPermissions,
      | 'shareReferralSummary'
      | 'shareMedicationHistory'
      | 'shareAllergiesAndRisks'
      | 'sharePendingTests'
      | 'allowInterOrgUpdates'
    >;
    title: string;
    description: string;
  }> = [
    {
      key: 'shareReferralSummary',
      title: 'Referral Summary',
      description: 'Allow sharing the reason for your referral between participating clinics.',
    },
    {
      key: 'shareMedicationHistory',
      title: 'Medication List',
      description: 'Share supplied medication lists so care teams can check for differences.',
    },
    {
      key: 'shareAllergiesAndRisks',
      title: 'Allergy Information',
      description: 'Share documented allergies so your receiving team can confirm them with you.',
    },
    {
      key: 'sharePendingTests',
      title: 'Pending Test Status',
      description: 'Let participating teams track whether any test results are still waiting.',
    },
    {
      key: 'allowInterOrgUpdates',
      title: 'Progress Updates',
      description: 'Allow your referring clinic and receiving hospital to exchange status updates.',
    },
  ];

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {isPreviewMode && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-start gap-2.5 text-xs text-sky-900">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-sky-600" />
            <span>
              <strong>Patient-Facing Preview ({handoff.patient.fullName}):</strong> Internal
              organisational comments, clinician-only tasks, and unauthorised records are
              automatically hidden from this view.
            </span>
          </div>
          {onBackToDashboard && (
            <button
              onClick={onBackToDashboard}
              className="btn-secondary text-xs shrink-0 py-1.5"
            >
              Back to Clinician View
            </button>
          )}
        </div>
      )}

      {/* Calm Header Card */}
      <section className="card p-6 bg-gradient-to-br from-white via-white to-teal-50/40">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Patient Care Transfer View
            </span>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-navy-900">
              Hello, {handoff.patient.fullName}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Track how your care information is moving between your healthcare teams.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shrink-0">
            <div className="text-slate-400 font-medium">Reference ID</div>
            <div className="mt-0.5 text-sm font-bold text-navy-900 tabular-nums">
              {handoff.id}
            </div>
            <div className="mt-1 text-slate-500 tabular-nums">
              Updated {formatDate(handoff.updatedAt)}
            </div>
          </div>
        </div>

        {/* Simplified Progress Stepper */}
        <div className="mt-6 pt-5 border-t border-slate-100">
          <div className="text-xs font-semibold text-slate-700 mb-3">
            Your Care Transfer Progress
          </div>
          <StatusStepper
            steps={PATIENT_STEPS}
            currentStepIndex={stepIndex}
            highlightWarningIndex={handoff.status === 'Awaiting information' ? 3 : undefined}
          />
          <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700 leading-relaxed">
            {handoff.patientSummaryNote}
          </div>
        </div>
      </section>

      {/* Organisations & Follow-Up Date */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Building2 className="h-4 w-4 text-navy-700" />
            From Clinic
          </div>
          <div className="mt-1.5 text-sm font-bold text-navy-900">
            {handoff.sendingOrgName}
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Hospital className="h-4 w-4 text-teal-700" />
            To Hospital / Clinic
          </div>
          <div className="mt-1.5 text-sm font-bold text-navy-900">
            {handoff.receivingOrgName}
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Calendar className="h-4 w-4 text-sky-700" />
            Follow-Up Appointment
          </div>
          <div className="mt-1.5 text-sm font-bold text-navy-900">
            {handoff.followUpAppointmentDate
              ? formatDate(handoff.followUpAppointmentDate)
              : 'Not yet confirmed'}
          </div>
          {!handoff.followUpAppointmentDate && (
            <div className="mt-0.5 text-[11px] text-amber-700">
              Your care team will confirm a date with you.
            </div>
          )}
        </div>
      </section>

      {/* Patient-Visible Next Steps & Updates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="card p-5">
          <h2 className="text-base font-bold text-navy-900">
            What Happens Next
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Patient-relevant follow-up steps shared by your care teams.
          </p>

          <div className="mt-4 space-y-3">
            {patientTasks.length === 0 ? (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600">
                No action is needed from you right now. Your care team will reach out if anything is required.
              </div>
            ) : (
              patientTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                >
                  {t.status === 'Completed' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-slate-900">
                      {t.description}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      Status: <span className="font-medium text-slate-700">{t.status}</span> ·
                      Target date: {t.dueDate ? formatDate(t.dueDate) : 'Not specified'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-base font-bold text-navy-900">
            Recent Care Transfer Updates
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Verified milestones visible to you.
          </p>

          <div className="mt-4 space-y-3">
            {patientUpdates.length === 0 ? (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600">
                No updates posted yet.
              </div>
            ) : (
              patientUpdates.map((entry) => (
                <div
                  key={entry.id}
                  className="relative pl-5 pb-3 border-l-2 border-teal-200 last:border-l-transparent last:pb-0"
                >
                  <span className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-teal-600" />
                  <div className="text-xs font-semibold text-navy-900">
                    {entry.action}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {entry.actorOrg} · {formatDateTime(entry.timestamp)}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Consent & Sharing Permissions */}
      <section className="card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
              <Lock className="h-4 w-4 text-teal-600" />
              Consent & Sharing Permissions
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Control which parts of this fictional demo handoff are authorized to share between organisations.
            </p>
          </div>
          <span className="text-[11px] text-slate-400 whitespace-nowrap">
            Updated {formatDateTime(handoff.consent.consentedAt)}
          </span>
        </div>

        <div className="divide-y divide-slate-100 mt-2">
          {consentItems.map((item) => {
            const enabled = handoff.consent[item.key];
            return (
              <div
                key={item.key}
                className="flex items-start justify-between gap-4 py-3"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900">{item.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => toggleConsent(item.key)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition ${
                    enabled ? 'bg-teal-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                      enabled ? 'translate-x-4' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-4 rounded-lg bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 leading-relaxed">
          <strong>Privacy Notice:</strong> Internal organisational comments and draft working notes
          are intentionally excluded from the patient view. MedLink does not provide medical
          advice, diagnoses, or dosage recommendations — please contact your care team directly
          with questions about medications or test results.
        </div>
      </section>
    </div>
  );
};
