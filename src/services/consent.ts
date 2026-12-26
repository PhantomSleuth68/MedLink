import {
  AnalysisResult,
  DemoUser,
  DiscrepancyItem,
  ExtractedClaim,
  HandoffRecord,
  HandoffTask,
  MissingInfoItem,
  SourceDocument,
} from '../types';

export interface ConsentRestrictionSummary {
  isRestrictedForViewer: boolean;
  restrictedCategories: string[];
  referralSummaryRestricted: boolean;
  medicationRestricted: boolean;
  allergyRestricted: boolean;
  pendingTestsRestricted: boolean;
  interOrgUpdatesRestricted: boolean;
}

const MED_LINE_PATTERN =
  /\b(?:medication|medications|meds|losartan|vitamin\s*d|metformin|amlodipine|omeprazole|ibuprofen|levothyroxine|atorvastatin|lisinopril|aspirin|warfarin|insulin|mg|mcg|iu)\b/i;

const ALLERGY_LINE_PATTERN =
  /\b(?:allerg(?:y|ies|ic)|nkda|no known (?:drug )?allerg|penicillin|sulfa|anaphylaxis|hives|rash)\b/i;

const PENDING_TEST_LINE_PATTERN =
  /\b(?:lab(?:oratory)?|blood\s+result|blood\s+test|investigation|pending\s+(?:lab|blood|test|result)|test\s+and\s+responsible|tsh|bmp|cbc|hba1c|egfr|creatinine)\b/i;

const REFERRAL_LINE_PATTERN =
  /\b(?:reason\s+for\s+referral|medical\s+history|elevated\s+blood\s+pressure|hypertension|history\s+of|diagnosed)\b/i;

function isMedicationTask(task: HandoffTask, medTerms: string[]): boolean {
  const haystack = `${task.description} ${task.source}`.toLowerCase();
  if (/\b(?:medication|med list|dosage|dose|drug|prescription|prescriber)\b/.test(haystack)) {
    return true;
  }
  return medTerms.some((term) => term.length >= 4 && haystack.includes(term));
}

function isAllergyTask(task: HandoffTask): boolean {
  return /\b(?:allerg(?:y|ies)|nkda|penicillin|sulfa)\b/i.test(
    `${task.description} ${task.source}`
  );
}

function isPendingTestTask(task: HandoffTask): boolean {
  return (
    task.category === 'Pending test' ||
    /\b(?:lab(?:oratory)?|blood\s+result|blood\s+test|test\s+name|bmp|cbc|tsh|hba1c)\b/i.test(
      `${task.description} ${task.source}`
    )
  );
}

function containsRestrictedTerm(
  text: string,
  restrictions: ConsentRestrictionSummary,
  medTerms: string[]
): boolean {
  const lower = text.toLowerCase();
  if (restrictions.medicationRestricted) {
    if (MED_LINE_PATTERN.test(text)) return true;
    if (medTerms.some((t) => t.length >= 4 && lower.includes(t))) return true;
  }
  if (restrictions.allergyRestricted && ALLERGY_LINE_PATTERN.test(text)) return true;
  if (restrictions.pendingTestsRestricted && PENDING_TEST_LINE_PATTERN.test(text)) return true;
  if (restrictions.referralSummaryRestricted && REFERRAL_LINE_PATTERN.test(text)) return true;
  return false;
}

function redactDocumentContent(
  content: string,
  restrictions: ConsentRestrictionSummary,
  medTerms: string[]
): { content: string; redactedCount: number } {
  const lines = content.split('\n');
  let redactedCount = 0;

  const nextLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    const lower = trimmed.toLowerCase();

    if (
      restrictions.medicationRestricted &&
      (MED_LINE_PATTERN.test(trimmed) ||
        medTerms.some((t) => t.length >= 4 && lower.includes(t)))
    ) {
      redactedCount++;
      return '[REDACTED — Medication information restricted by patient consent]';
    }
    if (restrictions.allergyRestricted && ALLERGY_LINE_PATTERN.test(trimmed)) {
      redactedCount++;
      return '[REDACTED — Allergy information restricted by patient consent]';
    }
    if (restrictions.pendingTestsRestricted && PENDING_TEST_LINE_PATTERN.test(trimmed)) {
      redactedCount++;
      return '[REDACTED — Pending test information restricted by patient consent]';
    }
    if (restrictions.referralSummaryRestricted && REFERRAL_LINE_PATTERN.test(trimmed)) {
      redactedCount++;
      return '[REDACTED — Referral/history summary restricted by patient consent]';
    }
    return line;
  });

  return { content: nextLines.join('\n'), redactedCount };
}

function isRestrictedClaim(
  claim: ExtractedClaim,
  restrictions: ConsentRestrictionSummary,
  medTerms: string[]
): boolean {
  if (restrictions.medicationRestricted && claim.category === 'Medication') return true;
  if (restrictions.allergyRestricted && claim.category === 'Allergy') return true;
  if (restrictions.pendingTestsRestricted && claim.category === 'Pending Test') return true;
  if (
    restrictions.referralSummaryRestricted &&
    (claim.category === 'Condition' || claim.category === 'History')
  ) {
    return true;
  }
  // Catch cross-category mentions (e.g., "Vitamin D insufficiency" inside a History claim)
  const combined = `${claim.label} ${claim.value} ${claim.excerpt}`;
  if (containsRestrictedTerm(combined, restrictions, medTerms)) return true;
  return false;
}

function redactFieldIfRestricted(
  value: string,
  explicitlyRestricted: boolean,
  explicitPlaceholder: string,
  restrictions: ConsentRestrictionSummary,
  medTerms: string[]
): string {
  if (explicitlyRestricted) return explicitPlaceholder;
  if (!value) return value;
  // Split into sentence/semicolon clauses and redact only clauses referencing restricted categories
  const clauses = value.split(/(?<=;)\s*/);
  if (clauses.length > 1) {
    const redacted = clauses.map((c) => {
      if (containsRestrictedTerm(c, restrictions, medTerms)) {
        return '[Clause redacted by patient consent]';
      }
      return c;
    });
    return redacted.join(' ');
  }
  return containsRestrictedTerm(value, restrictions, medTerms)
    ? '[Content redacted by patient consent]'
    : value;
}

function isRestrictedDiscrepancy(
  disc: DiscrepancyItem,
  restrictions: ConsentRestrictionSummary
): boolean {
  if (restrictions.medicationRestricted && disc.category === 'Medication') return true;
  if (restrictions.allergyRestricted && disc.category === 'Allergy') return true;
  if (restrictions.pendingTestsRestricted && disc.category === 'Pending Test') return true;
  return false;
}

function isRestrictedMissingInfo(
  item: MissingInfoItem,
  restrictions: ConsentRestrictionSummary,
  medTerms: string[]
): boolean {
  const haystack = `${item.field} ${item.description}`.toLowerCase();
  if (restrictions.medicationRestricted) {
    if (/\b(?:dosage|dose|medication)\b/.test(haystack)) return true;
    if (medTerms.some((t) => t.length >= 4 && haystack.includes(t))) return true;
  }
  if (restrictions.allergyRestricted && ALLERGY_LINE_PATTERN.test(haystack)) return true;
  if (
    restrictions.pendingTestsRestricted &&
    /\b(?:laboratory|lab\b|blood\s+result|blood\s+test|test\s+name)\b/.test(haystack)
  ) {
    return true;
  }
  return false;
}

/**
 * Summarizes which patient consent restrictions apply to a handoff.
 */
export function getConsentRestrictions(
  handoff: HandoffRecord,
  user: DemoUser
): ConsentRestrictionSummary {
  const isReceiver =
    user.role !== 'patient' && user.organisationId === handoff.receivingOrgId;

  const referralSummaryRestricted = !handoff.consent.shareReferralSummary;
  const medicationRestricted = !handoff.consent.shareMedicationHistory;
  const allergyRestricted = !handoff.consent.shareAllergiesAndRisks;
  const pendingTestsRestricted = !handoff.consent.sharePendingTests;
  const interOrgUpdatesRestricted = !handoff.consent.allowInterOrgUpdates;

  const restrictedCategories: string[] = [];
  if (referralSummaryRestricted) restrictedCategories.push('Referral Summary & History');
  if (medicationRestricted) restrictedCategories.push('Medication History');
  if (allergyRestricted) restrictedCategories.push('Allergy Information');
  if (pendingTestsRestricted) restrictedCategories.push('Pending Test Status');
  if (interOrgUpdatesRestricted) restrictedCategories.push('Internal Inter-Org Updates');

  return {
    isRestrictedForViewer: isReceiver && restrictedCategories.length > 0,
    restrictedCategories,
    referralSummaryRestricted: isReceiver && referralSummaryRestricted,
    medicationRestricted: isReceiver && medicationRestricted,
    allergyRestricted: isReceiver && allergyRestricted,
    pendingTestsRestricted: isReceiver && pendingTestsRestricted,
    interOrgUpdatesRestricted: isReceiver && interOrgUpdatesRestricted,
  };
}

/**
 * Produces a consent-enforced view of a handoff for the active viewer.
 *
 * For the receiving organisation, restricted categories are REMOVED from:
 * - structured summary, extracted claims, discrepancies, and missingInfo
 * - reasonForReferral, medicalHistory, pendingTestsNotes
 * - source document text (redacted line-by-line)
 * - tasks, comments, and activityLog entries referencing restricted content
 *
 * Note: This is client-side demo enforcement only; production healthcare systems
 * must enforce access control and redaction on a secured backend server.
 */
export function projectHandoffForViewer(
  handoff: HandoffRecord,
  user: DemoUser
): { handoff: HandoffRecord; restrictions: ConsentRestrictionSummary } {
  const restrictions = getConsentRestrictions(handoff, user);

  if (!restrictions.isRestrictedForViewer) {
    return { handoff, restrictions };
  }

  // Collect exact medication names extracted from this handoff for thorough redaction
  const medTerms = Array.from(
    new Set(
      (handoff.analysis?.claims ?? [])
        .filter((c) => c.category === 'Medication')
        .map((c) => c.label.toLowerCase())
    )
  );

  // Redact documents
  const redactedDocuments: SourceDocument[] = handoff.documents.map((doc) => {
    const res = redactDocumentContent(doc.content, restrictions, medTerms);
    return res.redactedCount > 0 ? { ...doc, content: res.content } : doc;
  });

  // Filter analysis object
  let projectedAnalysis: AnalysisResult | null = null;
  if (handoff.analysis) {
    const claims = handoff.analysis.claims.filter(
      (c) => !isRestrictedClaim(c, restrictions, medTerms)
    );
    const discrepancies = handoff.analysis.discrepancies.filter(
      (d) => !isRestrictedDiscrepancy(d, restrictions)
    );
    const missingInfo = handoff.analysis.missingInfo.filter(
      (m) => !isRestrictedMissingInfo(m, restrictions, medTerms)
    );

    const summaryParts: string[] = [
      `Consent-filtered view of ${handoff.documents.length} supplied record${
        handoff.documents.length === 1 ? '' : 's'
      } for ${handoff.patient.fullName} (${handoff.patient.id}).`,
    ];
    if (restrictions.restrictedCategories.length > 0) {
      summaryParts.push(
        `Restricted by patient consent and withheld from receiving organisation: ${restrictions.restrictedCategories.join(
          ', '
        )}.`
      );
    }
    if (discrepancies.length > 0) {
      summaryParts.push(
        `${discrepancies.length} visible discrepanc${
          discrepancies.length === 1 ? 'y' : 'ies'
        } require human clinician verification (${discrepancies.map((d) => d.title).join('; ')}).`
      );
    } else {
      summaryParts.push(
        'No visible discrepancies in shared categories (restricted categories are excluded and NOT evaluated here).'
      );
    }
    if (missingInfo.length > 0) {
      summaryParts.push(
        `${missingInfo.length} visible missing information item${
          missingInfo.length === 1 ? '' : 's'
        } (${missingInfo.map((m) => m.field).join('; ')}).`
      );
    }

    projectedAnalysis = {
      ...handoff.analysis,
      structuredSummary: summaryParts.join(' '),
      claims,
      discrepancies,
      missingInfo,
    };
  }

  // Filter tasks referencing restricted data
  const projectedTasks = handoff.tasks.filter((task) => {
    if (restrictions.medicationRestricted && isMedicationTask(task, medTerms)) return false;
    if (restrictions.allergyRestricted && isAllergyTask(task)) return false;
    if (restrictions.pendingTestsRestricted && isPendingTestTask(task)) return false;
    return true;
  });

  // Filter comments
  const projectedComments = handoff.comments.filter((cmt) => {
    if (restrictions.interOrgUpdatesRestricted && cmt.visibility === 'internal') {
      return false;
    }
    if (containsRestrictedTerm(cmt.content, restrictions, medTerms)) return false;
    return true;
  });

  // Redact activity log entries whose action or detail reveals restricted content
  const projectedActivity = handoff.activityLog.map((entry) => {
    const combined = `${entry.action} ${entry.detail ?? ''}`;
    if (
      entry.kind === 'analysis' &&
      (restrictions.medicationRestricted ||
        restrictions.allergyRestricted ||
        restrictions.pendingTestsRestricted)
    ) {
      return {
        ...entry,
        detail: 'Details redacted because one or more categories are restricted by patient consent.',
      };
    }
    if (containsRestrictedTerm(combined, restrictions, medTerms)) {
      return {
        ...entry,
        action:
          entry.kind === 'task'
            ? 'Task activity (restricted category)'
            : entry.kind === 'verification'
            ? 'Human verification logged (restricted category)'
            : entry.kind === 'clarification'
            ? 'Clarification requested (restricted details)'
            : entry.action,
        detail: 'Content withheld per patient consent permissions.',
      };
    }
    return entry;
  });

  const projected: HandoffRecord = {
    ...handoff,
    reasonForReferral: redactFieldIfRestricted(
      handoff.reasonForReferral,
      restrictions.referralSummaryRestricted,
      '[Restricted by patient consent]',
      restrictions,
      medTerms
    ),
    medicalHistory: redactFieldIfRestricted(
      handoff.medicalHistory,
      restrictions.referralSummaryRestricted,
      '[Restricted by patient consent]',
      restrictions,
      medTerms
    ),
    pendingTestsNotes: redactFieldIfRestricted(
      handoff.pendingTestsNotes,
      restrictions.pendingTestsRestricted,
      '[Restricted by patient consent]',
      restrictions,
      medTerms
    ),
    followUpRequirements: redactFieldIfRestricted(
      handoff.followUpRequirements,
      false,
      '[Restricted by patient consent]',
      restrictions,
      medTerms
    ),
    patientSummaryNote: redactFieldIfRestricted(
      handoff.patientSummaryNote,
      false,
      '[Restricted by patient consent]',
      restrictions,
      medTerms
    ),
    documents: redactedDocuments,
    analysis: projectedAnalysis,
    tasks: projectedTasks,
    comments: projectedComments,
    activityLog: projectedActivity,
  };

  return { handoff: projected, restrictions };
}
