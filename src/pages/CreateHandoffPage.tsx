import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Upload,
  Plus,
  Trash2,
  Sparkles,
  AlertTriangle,
  FileText,
  ShieldCheck,
  Send,
  Save,
  CheckCircle2,
  Info,
} from 'lucide-react';
import {
  DemoUser,
  DocumentType,
  HandoffRecord,
  PriorityLevel,
  SourceDocument,
} from '../types';
import { ORGANISATIONS } from '../data/seedData';
import { analyzeHandoff } from '../services/analyzer';
import { ProposedAnalysisOutput } from '../services/deterministicAnalyzer';
import { generateHandoffId, generateId } from '../utils/format';
import { AnalysisModeBadge } from '../components/Badges';

interface CreateHandoffPageProps {
  currentUser: DemoUser;
  existingIds: string[];
  onCancel: () => void;
  onSaveHandoff: (record: HandoffRecord) => void;
}

const DOC_TYPES: DocumentType[] = [
  'Referral request',
  'Hospital discharge summary',
  'Community clinic follow-up',
  'Laboratory report',
  'Medication list',
  'Clinical note',
  'Uploaded file',
];

export const CreateHandoffPage: React.FC<CreateHandoffPageProps> = ({
  currentUser,
  existingIds,
  onCancel,
  onSaveHandoff,
}) => {
  const sendingOrg =
    ORGANISATIONS.find((o) => o.id === currentUser.organisationId) || ORGANISATIONS[0];
  const defaultReceivingOrg =
    ORGANISATIONS.find((o) => o.id !== sendingOrg.id) || ORGANISATIONS[1];

  const [patientName, setPatientName] = useState('');
  const [patientId, setPatientId] = useState(`PT-2026-${Math.floor(420 + Math.random() * 500)}`);
  const [patientDob, setPatientDob] = useState('1982-04-12');
  const [receivingOrgId, setReceivingOrgId] = useState(defaultReceivingOrg.id);
  const [priority, setPriority] = useState<PriorityLevel>('Standard');
  const [reasonForReferral, setReasonForReferral] = useState('');
  const [medicalHistory, setMedicalHistory] = useState('');
  const [pendingTestsNotes, setPendingTestsNotes] = useState('');
  const [followUpRequirements, setFollowUpRequirements] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');

  // Consent permissions
  const [shareReferralSummary, setShareReferralSummary] = useState(true);
  const [shareMedicationHistory, setShareMedicationHistory] = useState(true);
  const [shareAllergiesAndRisks, setShareAllergiesAndRisks] = useState(true);
  const [sharePendingTests, setSharePendingTests] = useState(true);
  const [allowInterOrgUpdates, setAllowInterOrgUpdates] = useState(true);

  // Documents / notes list
  const [documents, setDocuments] = useState<SourceDocument[]>([
    {
      id: generateId('doc'),
      title: 'Referral request',
      type: 'Referral request',
      organisationName: sendingOrg.name,
      date: new Date().toISOString().slice(0, 10),
      author: currentUser.name,
      content: '',
      patientVisible: true,
    },
  ]);

  // Human approval & preview
  const [humanApproved, setHumanApproved] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [previewResult, setPreviewResult] = useState<ProposedAnalysisOutput | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const receivingOrg =
    ORGANISATIONS.find((o) => o.id === receivingOrgId) || defaultReceivingOrg;

  const updateDoc = (id: string, patch: Partial<SourceDocument>) => {
    setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
    setPreviewResult(null);
  };

  const addBlankDoc = () => {
    setDocuments((prev) => [
      ...prev,
      {
        id: generateId('doc'),
        title: 'Clinical note',
        type: 'Clinical note',
        organisationName: sendingOrg.name,
        date: new Date().toISOString().slice(0, 10),
        author: currentUser.name,
        content: '',
        patientVisible: false,
      },
    ]);
  };

  const removeDoc = (id: string) => {
    if (documents.length <= 1) return;
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    setPreviewResult(null);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newDocs: SourceDocument[] = [];
    for (const file of Array.from(files)) {
      const isTextLike =
        file.type.startsWith('text/') ||
        /\.(txt|md|csv|json|log)$/i.test(file.name);

      let content = '';
      if (isTextLike) {
        content = await file.text();
      } else {
        content = `[Uploaded attachment metadata: ${file.name} (${Math.max(
          1,
          Math.round(file.size / 1024)
        )} KB, ${file.type || 'binary file'}). Paste extracted note text below so MedLink Demo Mode can analyse its contents.]`;
      }

      newDocs.push({
        id: generateId('doc'),
        title: file.name.replace(/\.[^.]+$/, ''),
        type: 'Uploaded file',
        organisationName: sendingOrg.name,
        date: new Date().toISOString().slice(0, 10),
        author: currentUser.name,
        content,
        fileName: file.name,
        fileSize: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        fileMimeType: file.type || 'application/octet-stream',
        patientVisible: false,
      });
    }

    setDocuments((prev) => [...prev, ...newDocs]);
    setPreviewResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const loadSampleConflict = () => {
    setPatientName('Arjun Mehta');
    setPatientId('PT-2026-0891');
    setPatientDob('1972-11-03');
    setPriority('Priority');
    setReasonForReferral(
      'Medication reconciliation and pending renal lab review following outpatient visit.'
    );
    setMedicalHistory('Type 2 diabetes, stage 2 CKD monitoring.');
    setPendingTestsNotes('Blood result needs checking; test name and responsible person unspecified.');
    setFollowUpRequirements('Confirm follow-up appointment date after medication review.');
    setFollowUpDate('');
    setDocuments([
      {
        id: generateId('doc'),
        title: 'Referral request',
        type: 'Referral request',
        organisationName: sendingOrg.name,
        date: '2026-12-23',
        author: currentUser.name,
        patientVisible: true,
        content: [
          'Medications:',
          'Metformin 500 mg twice daily',
          'Atorvastatin dose unspecified',
          'Allergy: Sulfa drugs (mild rash, unverified)',
          'Follow-up appointment: Not yet booked.',
        ].join('\n'),
      },
      {
        id: generateId('doc'),
        title: 'Hospital discharge summary',
        type: 'Hospital discharge summary',
        organisationName: receivingOrg.name,
        date: '2026-12-25',
        author: 'Inpatient Team',
        patientVisible: true,
        content: [
          'Discharge Medications:',
          'Metformin 1000 mg twice daily',
          'Atorvastatin 20 mg once daily',
          'Allergies: No known drug allergies (NKDA)',
          'One laboratory result pending; test and responsible person unspecified.',
        ].join('\n'),
      },
    ]);
    setPreviewResult(null);
    setErrors([]);
  };

  const buildDraftRecord = (status: 'Draft' | 'Sent'): HandoffRecord => {
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const birthYear = Number(patientDob.slice(0, 4));
    const computedAge =
      Number.isFinite(birthYear) && birthYear > 1900 ? new Date().getFullYear() - birthYear : 45;
    const newHandoffId = generateHandoffId(existingIds);

    return {
      id: newHandoffId,
      patient: {
        id: patientId.trim() || `PT-2026-${Math.floor(420 + Math.random() * 500)}`,
        fullName: patientName.trim() || 'Unnamed Fictional Patient',
        dob: patientDob || '1980-01-01',
        age: Math.max(0, computedAge),
        fictional: true,
      },
      sendingOrgId: sendingOrg.id,
      sendingOrgName: sendingOrg.name,
      receivingOrgId: receivingOrg.id,
      receivingOrgName: receivingOrg.name,
      createdDate: today,
      updatedAt: nowIso,
      status,
      priority,
      reasonForReferral: reasonForReferral.trim(),
      medicalHistory: medicalHistory.trim(),
      pendingTestsNotes: pendingTestsNotes.trim(),
      followUpRequirements: followUpRequirements.trim(),
      followUpAppointmentDate: followUpDate || null,
      humanApprovalConfirmed: status === 'Sent' ? humanApproved : false,
      approvedBy: status === 'Sent' ? currentUser.name : undefined,
      approvedAt: status === 'Sent' ? nowIso : undefined,
      consent: {
        shareReferralSummary,
        shareMedicationHistory,
        shareAllergiesAndRisks,
        sharePendingTests,
        allowInterOrgUpdates,
        consentedBy: `${patientName.trim() || 'Patient'} (fictional demo consent)`,
        consentedAt: nowIso,
      },
      documents: documents.filter((d) => d.title.trim() || d.content.trim()),
      analysis: null,
      tasks: [],
      comments: [],
      activityLog: [
        {
          id: generateId('act'),
          handoffId: newHandoffId,
          timestamp: nowIso,
          actorName: currentUser.name,
          actorOrg: sendingOrg.name,
          action:
            status === 'Sent'
              ? 'Handoff approved and sent'
              : 'Draft handoff saved',
          detail:
            status === 'Sent'
              ? `Submitted to ${receivingOrg.name} with human approval confirmed.`
              : 'Saved as draft. Human approval required before sending.',
          kind: 'created',
          patientVisible: status === 'Sent',
        },
      ],
      patientSummaryNote:
        status === 'Sent'
          ? `Your referral from ${sendingOrg.name} has been sent to ${receivingOrg.name} and is awaiting confirmation.`
          : 'This referral is currently being prepared by your care team and has not been sent yet.',
    };
  };

  const validateForSend = (status: 'Draft' | 'Sent'): string[] => {
    const errs: string[] = [];
    if (!patientName.trim()) errs.push('Patient name (fictional) is required.');
    if (!patientId.trim()) errs.push('Patient identifier is required.');
    if (!reasonForReferral.trim()) errs.push('Reason for referral is required.');
    if (documents.every((d) => !d.content.trim())) {
      errs.push('Add content to at least one document or clinical note.');
    }
    if (status === 'Sent') {
      if (!shareReferralSummary) {
        errs.push('Consent to share referral summary is required before sending.');
      }
      if (!humanApproved) {
        errs.push('Human approval confirmation is required before sending a handoff.');
      }
    }
    return errs;
  };

  const handleRunPreview = async () => {
    const errs: string[] = [];
    if (documents.every((d) => !d.content.trim())) {
      errs.push('Enter document note text before running MedLink analysis.');
    }
    if (errs.length > 0) {
      setErrors(errs);
      return;
    }
    setErrors([]);
    setIsAnalyzing(true);
    const draft = buildDraftRecord('Draft');
    const result = await analyzeHandoff(draft);
    // Tiny visual pause so users see analysis feedback
    await new Promise((r) => setTimeout(r, 450));
    setPreviewResult(result);
    setIsAnalyzing(false);
  };

  const handleSubmit = async (status: 'Draft' | 'Sent') => {
    const validationErrors = validateForSend(status);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setErrors([]);
    const record = buildDraftRecord(status);
    const output = previewResult ?? (await analyzeHandoff(record));
    record.analysis = output.analysis;

    // Seed suggested tasks strictly with Unassigned / Not specified unless explicitly known
    const nowIso = new Date().toISOString();
    record.tasks = output.suggestedTasks.map((t) => ({
      ...t,
      id: generateId('task'),
      handoffId: record.id,
      status: 'Open',
      createdAt: nowIso,
    }));

    record.activityLog.push({
      id: generateId('act'),
      handoffId: record.id,
      timestamp: nowIso,
      actorName:
        output.analysis.mode === 'live_ai'
          ? 'MedLink AI Proxy'
          : 'MedLink Analyzer (Simulated)',
      actorOrg: 'System',
      action:
        output.analysis.mode === 'live_ai'
          ? 'AI-assisted analysis completed'
          : 'Simulated analysis completed (Demo Mode)',
      detail: `Identified ${output.analysis.discrepancies.length} discrepanc${
        output.analysis.discrepancies.length === 1 ? 'y' : 'ies'
      } and ${output.analysis.missingInfo.length} missing field(s).`,
      kind: 'analysis',
      patientVisible: false,
    });

    onSaveHandoff(record);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <button
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-navy-900 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Create Patient Handoff
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Sending from <strong className="text-navy-900">{sendingOrg.name}</strong>. Use fictional
            patient data only.
          </p>
        </div>
        <button
          type="button"
          onClick={loadSampleConflict}
          className="btn-secondary text-xs self-start sm:self-center"
        >
          <Sparkles className="h-3.5 w-3.5 text-teal-600" />
          Load Sample Conflict Scenario
        </button>
      </div>

      {/* Validation Errors */}
      {errors.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900"
        >
          <div className="flex items-center gap-2 font-bold mb-1.5">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            Please review the following before continuing:
          </div>
          <ul className="list-disc pl-5 space-y-1">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Section 1: Patient & Transfer Details */}
      <section className="card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <h2 className="text-base font-bold text-navy-900">
            1. Fictional Patient & Transfer Details
          </h2>
          <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
            Fictional data only
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="patient-name" className="label-text">
              Patient Full Name *
            </label>
            <input
              id="patient-name"
              type="text"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="e.g., Arjun Mehta"
              className="input-field"
            />
          </div>
          <div>
            <label htmlFor="patient-id" className="label-text">
              Patient Identifier *
            </label>
            <input
              id="patient-id"
              type="text"
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="input-field tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="patient-dob" className="label-text">
              Date of Birth
            </label>
            <input
              id="patient-dob"
              type="date"
              value={patientDob}
              onChange={(e) => setPatientDob(e.target.value)}
              className="input-field tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="receiving-org" className="label-text">
              Receiving Organisation *
            </label>
            <select
              id="receiving-org"
              value={receivingOrgId}
              onChange={(e) => setReceivingOrgId(e.target.value)}
              className="input-field"
            >
              {ORGANISATIONS.filter((o) => o.id !== sendingOrg.id).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} — {o.department}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="priority-level" className="label-text">
              Priority
            </label>
            <select
              id="priority-level"
              value={priority}
              onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              className="input-field"
            >
              <option value="Standard">Standard</option>
              <option value="Priority">Priority</option>
              <option value="Urgent">Urgent</option>
            </select>
          </div>
        </div>
      </section>

      {/* Section 2: Referral Summary & History */}
      <section className="card p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-navy-900 pb-3 border-b border-slate-100">
          2. Referral Reason, History & Follow-Up
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="referral-reason" className="label-text">
              Reason for Referral *
            </label>
            <textarea
              id="referral-reason"
              rows={2}
              value={reasonForReferral}
              onChange={(e) => setReasonForReferral(e.target.value)}
              placeholder="Summarize why care is transitioning between organisations..."
              className="input-field"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="medical-history" className="label-text">
              Relevant Medical History
            </label>
            <textarea
              id="medical-history"
              rows={2}
              value={medicalHistory}
              onChange={(e) => setMedicalHistory(e.target.value)}
              placeholder="Key background conditions or recent encounters..."
              className="input-field"
            />
          </div>
          <div>
            <label htmlFor="pending-tests" className="label-text">
              Known Pending Tests
            </label>
            <textarea
              id="pending-tests"
              rows={2}
              value={pendingTestsNotes}
              onChange={(e) => setPendingTestsNotes(e.target.value)}
              placeholder="Leave blank if none, or note pending labs/imaging..."
              className="input-field"
            />
          </div>
          <div>
            <label htmlFor="follow-up-req" className="label-text">
              Follow-Up Requirements
            </label>
            <textarea
              id="follow-up-req"
              rows={2}
              value={followUpRequirements}
              onChange={(e) => setFollowUpRequirements(e.target.value)}
              placeholder="e.g., medication reconciliation, post-discharge review..."
              className="input-field"
            />
          </div>
          <div>
            <label htmlFor="follow-up-date" className="label-text">
              Confirmed Follow-Up Appointment Date (Optional)
            </label>
            <input
              id="follow-up-date"
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              className="input-field tabular-nums"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Leave empty if unconfirmed — MedLink will flag the missing appointment.
            </p>
          </div>
        </div>
      </section>

      {/* Section 3: Documents & Notes */}
      <section className="card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-navy-900">
              3. Source Documents & Clinical Notes
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter notes or upload text files (.txt, .md, .csv, .json). Every extracted claim links back to its source.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.csv,.json,.pdf,.png,.jpg,.jpeg"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary text-xs py-1.5"
            >
              <Upload className="h-3.5 w-3.5" />
              Attach File
            </button>
            <button
              type="button"
              onClick={addBlankDoc}
              className="btn-secondary text-xs py-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Note
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {documents.map((doc, idx) => (
            <div
              key={doc.id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-navy-900">
                  <FileText className="h-4 w-4 text-teal-600" />
                  Source Document #{idx + 1}
                  {doc.fileName && (
                    <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {doc.fileName} ({doc.fileSize})
                    </span>
                  )}
                </div>
                {documents.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeDoc(doc.id)}
                    className="text-slate-400 hover:text-rose-600 transition p-1"
                    aria-label="Remove document"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="label-text">Document Title</label>
                  <input
                    type="text"
                    value={doc.title}
                    onChange={(e) => updateDoc(doc.id, { title: e.target.value })}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="label-text">Type</label>
                  <select
                    value={doc.type}
                    onChange={(e) =>
                      updateDoc(doc.id, { type: e.target.value as DocumentType })
                    }
                    className="input-field"
                  >
                    {DOC_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label-text">Date</label>
                  <input
                    type="date"
                    value={doc.date}
                    onChange={(e) => updateDoc(doc.id, { date: e.target.value })}
                    className="input-field tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="label-text">Document Content / Notes</label>
                <textarea
                  rows={4}
                  value={doc.content}
                  onChange={(e) => updateDoc(doc.id, { content: e.target.value })}
                  placeholder="Example: Losartan 50 mg once daily; Vitamin D dose unspecified; Allergy: Penicillin (mild rash); One lab result pending."
                  className="input-field font-mono text-xs leading-relaxed"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={doc.patientVisible}
                  onChange={(e) =>
                    updateDoc(doc.id, { patientVisible: e.target.checked })
                  }
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                Authorised for patient-facing summary view (uncheck for internal staff notes)
              </label>
            </div>
          ))}
        </div>

        {/* Interactive Analysis Preview */}
        <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Info className="h-4 w-4 text-teal-600 shrink-0" />
            Run pre-submission analysis to catch conflicts and missing fields before sending.
          </div>
          <button
            type="button"
            onClick={handleRunPreview}
            disabled={isAnalyzing}
            className="btn-teal shrink-0"
          >
            <Sparkles className="h-4 w-4" />
            {isAnalyzing ? 'Analysing Records...' : 'Run MedLink Analysis Preview'}
          </button>
        </div>

        {previewResult && (
          <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-navy-900">
                <CheckCircle2 className="h-4 w-4 text-teal-600" />
                Pre-Submission Analysis Preview
              </div>
              <AnalysisModeBadge mode={previewResult.analysis.mode} />
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              {previewResult.analysis.structuredSummary}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg bg-white border border-slate-200 p-3">
                <div className="text-slate-500">Discrepancies Flagged</div>
                <div className="text-xl font-bold text-rose-700 tabular-nums mt-0.5">
                  {previewResult.analysis.discrepancies.length}
                </div>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-3">
                <div className="text-slate-500">Missing / Unspecified Fields</div>
                <div className="text-xl font-bold text-amber-700 tabular-nums mt-0.5">
                  {previewResult.analysis.missingInfo.length}
                </div>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-3">
                <div className="text-slate-500">Suggested Follow-Up Tasks</div>
                <div className="text-xl font-bold text-navy-900 tabular-nums mt-0.5">
                  {previewResult.suggestedTasks.length}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {previewResult.analysis.disclaimer}
            </p>
          </div>
        )}
      </section>

      {/* Section 4: Consent & Human Approval Gate */}
      <section className="card p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-navy-900 pb-3 border-b border-slate-100 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-teal-600" />
          4. Sharing Consent & Human Approval
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            ['Referral summary *', shareReferralSummary, setShareReferralSummary],
            ['Medication history', shareMedicationHistory, setShareMedicationHistory],
            ['Allergies & risks', shareAllergiesAndRisks, setShareAllergiesAndRisks],
            ['Pending test status', sharePendingTests, setSharePendingTests],
            ['Inter-org updates', allowInterOrgUpdates, setAllowInterOrgUpdates],
          ].map(([label, val, setter]) => (
            <label
              key={label as string}
              className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 cursor-pointer hover:bg-slate-100"
            >
              <input
                type="checkbox"
                checked={val as boolean}
                onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span className="font-medium text-slate-800">{label as string}</span>
            </label>
          ))}
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-navy-200 bg-navy-50/70 p-4 cursor-pointer">
          <input
            type="checkbox"
            checked={humanApproved}
            onChange={(e) => setHumanApproved(e.target.checked)}
            className="mt-0.5 rounded border-navy-300 text-teal-600 focus:ring-teal-500"
          />
          <div className="text-xs text-navy-900 leading-relaxed">
            <strong>Human approval confirmation (required to send):</strong> I confirm that I
            have reviewed the fictional patient details, source documents, and sharing permissions.
            MedLink will not automatically resolve discrepancies or modify verified clinical records.
          </div>
        </label>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-2">
          <button type="button" onClick={onCancel} className="btn-ghost">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleSubmit('Draft')}
            className="btn-secondary"
          >
            <Save className="h-4 w-4" />
            Save as Draft
          </button>
          <button
            type="button"
            onClick={() => handleSubmit('Sent')}
            className="btn-primary"
          >
            <Send className="h-4 w-4" />
            Approve & Send Handoff
          </button>
        </div>
      </section>
    </div>
  );
};
