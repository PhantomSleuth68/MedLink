import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSeedHandoffs, DEMO_USERS } from '../src/data/seedData.ts';
import {
  canAcknowledgeHandoff,
  canRequestClarification,
  canTransitionStatus,
  getSelectableStatuses,
} from '../src/services/workflow.ts';
import { projectHandoffForViewer } from '../src/services/consent.ts';
import { runDeterministicAnalysis } from '../src/services/deterministicAnalyzer.ts';
import { mergeAnalysisPreservingVerifications } from '../src/services/verification.ts';
import type { HandoffRecord } from '../src/types/index.ts';

const clinicUser = DEMO_USERS.find((u) => u.role === 'referring_clinic')!;
const hospitalUser = DEMO_USERS.find((u) => u.role === 'receiving_hospital')!;
const patientUser = DEMO_USERS.find((u) => u.role === 'patient')!;

function makeCustomHandoff(overrides: Partial<HandoffRecord> = {}): HandoffRecord {
  const base = buildSeedHandoffs()[0];
  return {
    ...base,
    id: 'HO-TEST',
    status: 'Sent',
    acknowledgedAt: undefined,
    acknowledgedBy: undefined,
    humanApprovalConfirmed: true,
    approvedBy: clinicUser.name,
    approvedAt: '2026-12-26T10:00:00.000Z',
    documents: [],
    analysis: null,
    tasks: [],
    comments: [],
    activityLog: [],
    pendingTestsNotes: '',
    followUpRequirements: '',
    followUpAppointmentDate: null,
    ...overrides,
  };
}

// ============================================================
// PRIORITY 1: Workflow & Role Validation
// ============================================================

test('Priority 1: Sending org cannot acknowledge its own sent handoff', () => {
  const sent = makeCustomHandoff({ status: 'Sent' });
  const check = canAcknowledgeHandoff(sent, clinicUser);
  assert.equal(check.allowed, false);
  assert.match(check.reason ?? '', /sending organisation cannot acknowledge/i);
});

test('Priority 1: Receiving org cannot acknowledge a Draft handoff', () => {
  const draft = makeCustomHandoff({ status: 'Draft', humanApprovalConfirmed: false });
  const check = canAcknowledgeHandoff(draft, hospitalUser);
  assert.equal(check.allowed, false);
  assert.match(check.reason ?? '', /before it has been approved and sent/i);
});

test('Priority 1: Receiving org CAN acknowledge a Sent handoff', () => {
  const sent = makeCustomHandoff({ status: 'Sent' });
  assert.equal(canAcknowledgeHandoff(sent, hospitalUser).allowed, true);
  assert.equal(canRequestClarification(sent, hospitalUser).allowed, false);
});

test('Priority 1: Blocks Draft -> Completed and Draft -> Acknowledged and Sent -> Completed', () => {
  const draft = makeCustomHandoff({ status: 'Draft', humanApprovalConfirmed: false });
  assert.equal(canTransitionStatus(draft, 'Completed', clinicUser).allowed, false);
  assert.equal(canTransitionStatus(draft, 'Completed', hospitalUser).allowed, false);
  assert.equal(canTransitionStatus(draft, 'Acknowledged', hospitalUser).allowed, false);
  assert.equal(canTransitionStatus(draft, 'Under review', hospitalUser).allowed, false);
  assert.equal(canTransitionStatus(draft, 'Sent', clinicUser).allowed, false); // missing approval
  assert.equal(
    canTransitionStatus(draft, 'Sent', clinicUser, { humanApprovalConfirmed: true }).allowed,
    true
  );

  const sent = makeCustomHandoff({ status: 'Sent' });
  assert.equal(canTransitionStatus(sent, 'Completed', hospitalUser).allowed, false);
  assert.equal(canTransitionStatus(sent, 'Under review', hospitalUser).allowed, false);
});

test('Priority 1: Blocks Under review -> Completed while discrepancies remain unverified', () => {
  const maya = buildSeedHandoffs().find((h) => h.id === 'HO-1042')!;
  const underReview: HandoffRecord = { ...maya, status: 'Under review' };

  assert.equal(canTransitionStatus(underReview, 'Completed', hospitalUser).allowed, false);
  assert.ok(!getSelectableStatuses(underReview, hospitalUser).includes('Completed'));

  // Log clinician verification for all discrepancies
  const allVerified: HandoffRecord = {
    ...underReview,
    analysis: {
      ...underReview.analysis!,
      discrepancies: underReview.analysis!.discrepancies.map((d) => ({
        ...d,
        reviewStatus: 'Verified by clinician',
        reviewedBy: hospitalUser.name,
        reviewedAt: '2026-12-27T01:00:00.000Z',
        reviewerNote: 'Confirmed with prescriber and patient.',
      })),
    },
  };
  assert.equal(canTransitionStatus(allVerified, 'Completed', hospitalUser).allowed, true);
  assert.equal(canTransitionStatus(allVerified, 'Completed', clinicUser).allowed, false);
});

test('Priority 1: Patient cannot change workflow status or acknowledge', () => {
  const sent = makeCustomHandoff({ status: 'Sent' });
  assert.equal(canAcknowledgeHandoff(sent, patientUser).allowed, false);
  assert.equal(canTransitionStatus(sent, 'Acknowledged', patientUser).allowed, false);
});

// ============================================================
// PRIORITY 2: Consent Enforcement
// ============================================================

test('Priority 2: Restricting medications & allergies hides them from receiving org across all fields', () => {
  const maya = buildSeedHandoffs().find((h) => h.id === 'HO-1042')!;
  const restricted: HandoffRecord = {
    ...maya,
    consent: {
      ...maya.consent,
      shareMedicationHistory: false,
      shareAllergiesAndRisks: false,
    },
  };

  // Receiving hospital gets redacted projection
  const receiverView = projectHandoffForViewer(restricted, hospitalUser);
  assert.equal(receiverView.restrictions.isRestrictedForViewer, true);
  assert.equal(receiverView.restrictions.medicationRestricted, true);
  assert.equal(receiverView.restrictions.allergyRestricted, true);

  const blob = JSON.stringify(receiverView.handoff).toLowerCase();
  assert.ok(!blob.includes('losartan'), 'Losartan must NOT leak to receiving org');
  assert.ok(!blob.includes('vitamin d'), 'Vitamin D must NOT leak to receiving org');
  assert.ok(!blob.includes('penicillin'), 'Penicillin must NOT leak to receiving org');
  assert.ok(!blob.includes('nkda'), 'NKDA must NOT leak to receiving org');

  // Pending test info (still consented) remains visible!
  assert.ok(
    receiverView.handoff.analysis!.missingInfo.some((m) =>
      m.field.toLowerCase().includes('test name')
    )
  );

  // Sending clinic (author) still sees the full underlying record
  const senderView = projectHandoffForViewer(restricted, clinicUser);
  assert.equal(senderView.restrictions.isRestrictedForViewer, false);
  assert.ok(
    senderView.handoff.analysis!.discrepancies.some((d) =>
      d.title.toLowerCase().includes('losartan')
    )
  );
});

test('Priority 2: Restricting pending tests and referral summary redacts them from receiver', () => {
  const maya = buildSeedHandoffs().find((h) => h.id === 'HO-1042')!;
  const restricted: HandoffRecord = {
    ...maya,
    consent: {
      ...maya.consent,
      shareReferralSummary: false,
      sharePendingTests: false,
    },
  };
  const receiverView = projectHandoffForViewer(restricted, hospitalUser);
  assert.equal(receiverView.handoff.reasonForReferral, '[Restricted by patient consent]');
  assert.equal(receiverView.handoff.pendingTestsNotes, '[Restricted by patient consent]');
  assert.equal(
    receiverView.handoff.analysis!.claims.filter((c) => c.category === 'Pending Test').length,
    0
  );
  assert.equal(
    receiverView.handoff.tasks.filter((t) => t.category === 'Pending test').length,
    0
  );
});

// ============================================================
// PRIORITY 3: Preserve Clinician Verification Across Re-Analysis
// ============================================================

test('Priority 3: Re-analysis preserves verification when underlying discrepancy is unchanged', () => {
  const maya = buildSeedHandoffs().find((h) => h.id === 'HO-1042')!;
  const targetDisc = maya.analysis!.discrepancies.find((d) =>
    d.title.toLowerCase().includes('losartan')
  )!;

  const verifiedPrev = {
    ...maya.analysis!,
    discrepancies: maya.analysis!.discrepancies.map((d) =>
      d.id === targetDisc.id
        ? {
            ...d,
            reviewStatus: 'Verified by clinician' as const,
            reviewedBy: 'Dr. Marcus Chen (St. Mercer General Hospital)',
            reviewedAt: '2026-12-27T00:50:00.000Z',
            reviewerNote: 'Confirmed with inpatient pharmacy and prescriber.',
          }
        : d
    ),
  };

  // Add an unrelated note (does not alter Losartan evidence)
  const withUnrelatedNote: HandoffRecord = {
    ...maya,
    documents: [
      ...maya.documents,
      {
        id: 'doc-unrelated',
        title: 'Scheduling call note',
        type: 'Clinical note',
        organisationName: 'Harborview Community Clinic',
        date: '2026-12-27',
        content: 'Patient confirmed preferred phone number for scheduling.',
        patientVisible: false,
      },
    ],
  };

  const fresh = runDeterministicAnalysis(withUnrelatedNote).analysis;
  const merged = mergeAnalysisPreservingVerifications(verifiedPrev, fresh);
  const losartanAfter = merged.discrepancies.find((d) =>
    d.title.toLowerCase().includes('losartan')
  )!;

  assert.equal(losartanAfter.reviewStatus, 'Verified by clinician');
  assert.equal(losartanAfter.reviewedBy, 'Dr. Marcus Chen (St. Mercer General Hospital)');
  assert.equal(
    losartanAfter.reviewerNote,
    'Confirmed with inpatient pharmacy and prescriber.'
  );
  assert.equal(losartanAfter.id, targetDisc.id);
});

test('Priority 3: Adding new conflicting evidence flags previously verified discrepancy for re-verification', () => {
  const maya = buildSeedHandoffs().find((h) => h.id === 'HO-1042')!;
  const targetDisc = maya.analysis!.discrepancies.find((d) =>
    d.title.toLowerCase().includes('losartan')
  )!;

  const verifiedPrev = {
    ...maya.analysis!,
    discrepancies: maya.analysis!.discrepancies.map((d) =>
      d.id === targetDisc.id
        ? {
            ...d,
            reviewStatus: 'Verified by clinician' as const,
            reviewedBy: 'Dr. Marcus Chen',
            reviewedAt: '2026-12-27T00:50:00.000Z',
            reviewerNote: 'Previously verified 50 mg vs 25 mg.',
          }
        : d
    ),
  };

  // Add a brand new pharmacy note introducing Losartan 100 mg!
  const withNewConflict: HandoffRecord = {
    ...maya,
    documents: [
      ...maya.documents,
      {
        id: 'doc-pharm',
        title: 'Pharmacy fill record',
        type: 'Medication list',
        organisationName: 'Local Pharmacy',
        date: '2026-12-27',
        content: 'Losartan 100 mg once daily dispensed last month.',
        patientVisible: false,
      },
    ],
  };

  const fresh = runDeterministicAnalysis(withNewConflict).analysis;
  const merged = mergeAnalysisPreservingVerifications(verifiedPrev, fresh);
  const losartanAfter = merged.discrepancies.find((d) =>
    d.title.toLowerCase().includes('losartan')
  )!;

  assert.equal(losartanAfter.reviewStatus, 'Needs re-verification');
  assert.ok(losartanAfter.previousVerification);
  assert.equal(losartanAfter.previousVerification?.reviewedBy, 'Dr. Marcus Chen');
  assert.match(losartanAfter.previousVerification?.changeReason ?? '', /100 mg/i);
});

// ============================================================
// PRIORITY 4: Correct Source Attribution
// ============================================================

test('Priority 4: Structured form fields and dynamic lab tasks never misattribute to wrong document', () => {
  const custom = makeCustomHandoff({
    reasonForReferral: 'Custom referral reason',
    medicalHistory: 'Custom history note',
    pendingTestsNotes: 'Pending CBC result',
    documents: [
      {
        id: 'doc-a',
        title: 'Alpha Intake Memo',
        type: 'Clinical note',
        organisationName: 'Harborview Community Clinic',
        date: '2026-12-24',
        content: 'Metformin 500 mg twice daily.',
        patientVisible: true,
      },
    ],
  });

  const result = runDeterministicAnalysis(custom);

  const pendingClaim = result.analysis.claims.find((c) => c.category === 'Pending Test');
  assert.ok(pendingClaim);
  assert.equal(pendingClaim.sourceDocumentId, 'handoff-form');
  assert.equal(pendingClaim.sourceDocumentTitle, 'Handoff submission form');

  const reasonClaim = result.analysis.claims.find((c) => c.label === 'Reason for referral');
  assert.equal(reasonClaim?.sourceDocumentTitle, 'Handoff submission form');

  const followUpClaim = result.analysis.claims.find((c) => c.label === 'Follow-up appointment');
  assert.equal(followUpClaim?.sourceDocumentId, 'all-records');
  assert.equal(followUpClaim?.sourceDocumentTitle, 'All supplied records');

  // Verify custom-named pending lab doc produces its ACTUAL title, never hardcoded strings
  const customLab = makeCustomHandoff({
    documents: [
      {
        id: 'doc-z',
        title: 'Zeta Urgent Care Sheet',
        type: 'Clinical note',
        organisationName: 'Harborview Community Clinic',
        date: '2026-12-25',
        content: 'Blood result needs checking; test and responsible person unspecified.',
        patientVisible: true,
      },
    ],
  });
  const labResult = runDeterministicAnalysis(customLab);
  const labTask = labResult.suggestedTasks.find((t) => t.category === 'Pending test');
  assert.ok(labTask);
  assert.ok(labTask.source.includes('Zeta Urgent Care Sheet'));
  assert.ok(!labTask.source.includes('Hospital discharge summary'));
});

// ============================================================
// PRIORITY 5: Analyzer Accuracy (False Positives, Negations, Ambiguity)
// ============================================================

test('Priority 5: Rejects lowercase prose false positives like "at 50 mg" or "was 25 mg"', () => {
  const docHandoff = makeCustomHandoff({
    documents: [
      {
        id: 'doc-prose',
        title: 'Narrative note',
        type: 'Clinical note',
        organisationName: 'Harborview Community Clinic',
        date: '2026-12-26',
        content:
          'Patient started at 50 mg initially; previous level was 25 mg; target around 10 mg. Taken about 500 mg total.',
        patientVisible: true,
      },
    ],
  });
  const res = runDeterministicAnalysis(docHandoff);
  const medClaims = res.analysis.claims.filter((c) => c.category === 'Medication');
  assert.equal(
    medClaims.length,
    0,
    `Unexpected medication false positives: ${JSON.stringify(medClaims)}`
  );
});

test('Priority 5: Handles negated NKDA, uncertain allergies, and ambiguous medications as Unverified', () => {
  const handoff = makeCustomHandoff({
    documents: [
      {
        id: 'doc-neg-nkda',
        title: 'Corrected note',
        type: 'Clinical note',
        organisationName: 'Harborview Community Clinic',
        date: '2026-12-26',
        content: [
          'Allergies: Incorrectly recorded as NKDA previously; patient reports possible penicillin rash.',
          'Possibly Losartan 50 mg once daily (unclear whether 25 mg or 50 mg).',
          'No pending lab results.',
          'Follow-up appointment not confirmed yet.',
        ].join('\n'),
        patientVisible: true,
      },
    ],
  });

  const res = runDeterministicAnalysis(handoff);
  const allergyClaims = res.analysis.claims.filter((c) => c.category === 'Allergy');
  assert.equal(allergyClaims.length, 1);
  assert.equal(allergyClaims[0].verificationState, 'Unverified');
  assert.equal(res.analysis.discrepancies.length, 0);

  // Uncertain Losartan statement must be Unverified, NOT Confirmed
  const medClaims = res.analysis.claims.filter((c) => c.category === 'Medication');
  assert.ok(medClaims.every((c) => c.verificationState === 'Unverified'));

  // "No pending lab results." must NOT trigger a pending lab claim
  const pendingClaims = res.analysis.claims.filter((c) => c.category === 'Pending Test');
  assert.equal(pendingClaims.length, 0);

  // "Follow-up appointment not confirmed yet." must still flag missing appointment
  assert.ok(
    res.analysis.missingInfo.some((m) => m.field === 'Confirmed follow-up appointment')
  );
});
