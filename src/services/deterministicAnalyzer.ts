import {
  AnalysisResult,
  DiscrepancyItem,
  ExtractedClaim,
  HandoffRecord,
  HandoffTask,
  MissingInfoItem,
  SourceDocument,
} from '../types';
import { computeDiscrepancyFingerprint } from './verification';

export interface ProposedAnalysisOutput {
  analysis: AnalysisResult;
  suggestedTasks: Omit<HandoffTask, 'id' | 'handoffId' | 'createdAt' | 'status'>[];
}

interface ParsedMedication {
  drugKey: string;
  displayName: string;
  dose: string | null; // null = unspecified
  frequency: string;
  uncertain: boolean;
  rawLine: string;
  sourceDoc: SourceDocument;
}

interface ParsedAllergy {
  isNkda: boolean;
  ambiguous: boolean;
  substance: string;
  rawLine: string;
  unverifiedHint: boolean;
  sourceDoc: SourceDocument;
}

const KNOWN_MED_STOPWORDS = new Set([
  // Section & clinical headers
  'medication',
  'medications',
  'meds',
  'drug',
  'drugs',
  'dose',
  'dosage',
  'strength',
  'amount',
  'target',
  'maximum',
  'minimum',
  'max',
  'min',
  'total',
  'daily',
  'weekly',
  'once',
  'twice',
  'oral',
  'tablet',
  'tablets',
  'capsule',
  'capsules',
  'still',
  'recorded',
  'patient',
  'history',
  'take',
  'taking',
  'taken',
  'started',
  'stopped',
  'continued',
  'continue',
  'increased',
  'decreased',
  'reduced',
  'changed',
  'adjusted',
  'prescribed',
  'current',
  'previous',
  'prior',
  'discharge',
  'admission',
  'referral',
  'clinic',
  'hospital',
  'review',
  'notes',
  'note',
  'follow',
  'pending',
  'blood',
  'lab',
  'laboratory',
  'allergy',
  'allergies',
  'plan',
  'reason',
  'assessment',
  'date',
  'none',
  'no',
  'not',
  'known',
  'please',
  'check',
  'needs',
  'one',
  'two',
  'three',
  // Prepositions / articles / verbs / adverbs that regexes must never treat as drug names
  'at',
  'by',
  'to',
  'of',
  'in',
  'on',
  'or',
  'as',
  'is',
  'be',
  'if',
  'an',
  'the',
  'and',
  'for',
  'with',
  'from',
  'this',
  'that',
  'these',
  'those',
  'per',
  'was',
  'were',
  'are',
  'had',
  'has',
  'have',
  'may',
  'can',
  'will',
  'would',
  'about',
  'around',
  'over',
  'under',
  'below',
  'above',
  'approx',
  'approximately',
  'roughly',
  'up',
  'down',
  'into',
  'than',
  'then',
  'also',
  'only',
  'both',
  'each',
  'every',
  'given',
  'held',
  'give',
  'dose',
  'level',
  'value',
  'weight',
  'height',
  'creatinine',
  'sodium',
  'potassium',
  'calcium',
  'glucose',
  'serum',
  'urine',
  'vitamin', // handled via "Vitamin D" multi-word match, not bare "Vitamin"
  'probably',
  'possibly',
  'maybe',
  'perhaps',
  'unclear',
  'unsure',
  'reportedly',
  'allegedly',
  'supposedly',
  'whether',
  'either',
  'neither',
]);

const SPECIFIC_TEST_KEYWORDS = [
  'cbc',
  'bmp',
  'cmp',
  'hba1c',
  'a1c',
  'egfr',
  'creatinine',
  'potassium',
  'sodium',
  'lipid',
  'cholesterol',
  'tsh',
  't4',
  'inr',
  'pt',
  'ptt',
  'ferritin',
  'hemoglobin',
  'troponin',
  'bnp',
  'urinalysis',
  'uacr',
  'acr',
  'lft',
  'ast',
  'alt',
  'crp',
  'esr',
  'vitamin d 25-oh',
  '25-oh',
  'renal panel',
  'electrolytes',
  'blood culture',
  'xray',
  'x-ray',
  'ct scan',
  'mri',
  'ecg',
  'ekg',
  'echo',
];

const UNCERTAINTY_PATTERN =
  /\b(?:possibl[ey]|probabl[ey]|maybe|perhaps|unclear|unsure|unverified|reportedly|thinks?|suspected|questionable|might|could\s+be|not\s+sure|tbd|confirm\s+whether|either\b.+\bor\b)\b|\?/i;

function cleanId(prefix: string, idx: number): string {
  return `${prefix}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
}

function normalizeDose(dose: string): string {
  return dose.toLowerCase().replace(/\s+/g, ' ').trim();
}

function formatDrugDisplayName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((w) =>
      w.length === 1 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()
    )
    .join(' ');
}

/**
 * Extracts medications from a single source document.
 *
 * Key accuracy safeguards:
 * - Case-sensitive drug name capture (so lowercase English prose words like "at 50 mg"
 *   or "was 25 mg" are NEVER misparsed as medication names).
 * - Multi-word vitamin handling (e.g., "Vitamin D", "Vitamin B12").
 * - Lowercase drug names are allowed ONLY inside explicit medication-list lines
 *   (e.g., "Medications: losartan 50 mg").
 * - Ambiguous/uncertain statements (e.g., "possibly Losartan 50 mg", "unclear whether...")
 *   are flagged `uncertain: true` so they are returned as Unverified rather than Confirmed.
 */
function parseMedicationsFromDocument(doc: SourceDocument): ParsedMedication[] {
  const results: ParsedMedication[] = [];
  const seenInDoc = new Set<string>();

  const segments = doc.content
    .split(/[\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Explicit drug name pattern: Capitalized word (optionally followed by single letter / B12)
  // NO /i flag on name capture! Only unit/frequency match case-insensitively via inline patterns.
  const doseWithUnitSource =
    '(\\d+(?:\\.\\d+)?\\s*(?:[mM][gG]|[mM][cC][gG]|[gG]|[iI][uU]|[mM][lL]|[uU][nN][iI][tT][sS]?|%))';
  const freqSource =
    '(?:\\s+((?:[oO][nN][cC][eE]|[tT][wW][iI][cC][eE]|[tT][hH][rR][eE][eE]\\s+[tT][iI][mM][eE][sS]|[eE][vV][eE][rR][yY]|[dD][aA][iI][lL][yY]|[wW][eE][eE][kK][lL][yY]|[bB][iI][dD]|[tT][iI][dD]|[qQ][iI][dD]|[oO][dD]|[pP][rR][nN]|[aA][tT]\\s+[nN][iI][gG][hH][tT]|[aA][sS]\\s+[nN][eE][eE][dD][eE][dD]|[nN][iI][gG][hH][tT][lL][yY])[^.,;\\n]*))?';
  const bridgeSource =
    '(?:\\s+(?:still\\s+recorded\\s+as|is|at|dose|dosage|increased\\s+to|reduced\\s+to|changed\\s+to|recorded\\s+as))?';

  const capitalizedDoseRegex = new RegExp(
    `\\b([A-Z][a-zA-Z]{2,}(?:\\s+(?:[A-D]|B12|D3))?)${bridgeSource}\\s+${doseWithUnitSource}\\b${freqSource}`,
    'g'
  );

  // Lowercase drug name regex used ONLY on lines that began with a medication header (e.g., "Medications: losartan 50 mg")
  const medHeaderDoseRegex = new RegExp(
    `^([a-zA-Z][a-zA-Z]{2,}(?:\\s+(?:[a-dA-D]|B12|b12|D3|d3))?)${bridgeSource}\\s+${doseWithUnitSource}\\b${freqSource}`
  );

  const unspecifiedDoseRegex =
    /\b([A-Z][a-zA-Z]{2,}(?:\s+(?:[A-D]|B12|D3))?)\s+(?:dose|dosage)(?:\s+is)?\s+(?:unspecified|unknown|not\s+specified|not\s+recorded|missing|tbd|unclear)\b/g;

  const unspecifiedShortRegex =
    /\b([A-Z][a-zA-Z]{2,}(?:\s+(?:[A-D]|B12|D3))?)\s+(?:unspecified|not\s+specified|not\s+recorded)\b/g;

  let insideMedSection = false;

  for (const segment of segments) {
    const bulletStripped = segment.replace(/^[-*•]\s*/, '').trim();

    if (/^(?:allerg(?:y|ies)|investigation|lab(?:oratory)?|follow[\s-]?up|discharge\s+plan|reason\s+for)/i.test(bulletStripped)) {
      insideMedSection = false;
      continue;
    }

    const hadMedHeader =
      /^(?:current\s+|discharge\s+|clinic\s+record\s+update\s*:\s*|home\s+)?medications?\s*:?\s*/i.test(
        bulletStripped
      ) || /^(?:discharge\s+)?meds?\s*:/i.test(bulletStripped);

    if (hadMedHeader) {
      insideMedSection = true;
    }

    const cleaned = bulletStripped
      .replace(/^(?:current\s+|discharge\s+|home\s+)?medications?\s*:\s*/i, '')
      .replace(/^(?:discharge\s+)?meds?\s*:\s*/i, '')
      .replace(/^clinic\s+record\s+update\s*:\s*/i, '')
      .trim();

    if (!cleaned) continue;

    // Skip lines that are just negation / non-medication notes like "Patient stopped taking..."
    const isNegatedDoseLine = /\b(?:no\s+medications?|stopped|discontinued|not\s+taking|do\s+not\s+take|allergic\s+to)\b/i.test(
      cleaned
    );

    const parts = cleaned.split(/,\s+(?=[A-Z])/);
    for (const rawPart of parts) {
      const part = rawPart.trim();
      if (!part) continue;

      const uncertain =
        UNCERTAINTY_PATTERN.test(part) ||
        isNegatedDoseLine ||
        /\b(?:vs\.?|versus)\b/i.test(part);

      let matched = false;

      // 1) Try standard capitalized drug name + dose (case-sensitive on drug name!)
      let m: RegExpExecArray | null;
      capitalizedDoseRegex.lastIndex = 0;
      while ((m = capitalizedDoseRegex.exec(part)) !== null) {
        const rawName = m[1].trim();
        const words = rawName.split(/\s+/);
        const firstWord = words[0].toLowerCase();
        // Reject bare "Vitamin" without letter, reject stopwords, reject "No", "At", "Was", etc.
        if (words.length === 1 && KNOWN_MED_STOPWORDS.has(firstWord)) continue;
        if (
          words.length === 1 &&
          /^(?:Clinic|Hospital|Patient|Discharge|Referral|Update|Result|Blood|Follow|Dose|Daily)$/i.test(
            firstWord
          )
        ) {
          continue;
        }
        const key = rawName.toLowerCase().replace(/\s+/g, ' ');
        const dose = normalizeDose(m[2]);
        const frequency = (m[3] || '').trim().replace(/[.,;]+$/, '');
        const dedupeKey = `${key}|${dose}`;
        if (seenInDoc.has(dedupeKey)) continue;
        seenInDoc.add(dedupeKey);

        results.push({
          drugKey: key,
          displayName: formatDrugDisplayName(rawName),
          dose,
          frequency,
          uncertain,
          rawLine: part,
          sourceDoc: doc,
        });
        matched = true;
      }

      // 2) If inside an explicit medication list section, also allow lowercase drug names at line start
      if (!matched && (hadMedHeader || insideMedSection)) {
        const lm = part.match(medHeaderDoseRegex);
        if (lm) {
          const rawName = lm[1].trim();
          const words = rawName.split(/\s+/);
          const firstWord = words[0].toLowerCase();
          if (!(words.length === 1 && KNOWN_MED_STOPWORDS.has(firstWord))) {
            const key = rawName.toLowerCase().replace(/\s+/g, ' ');
            const dose = normalizeDose(lm[2]);
            const frequency = (lm[3] || '').trim().replace(/[.,;]+$/, '');
            const dedupeKey = `${key}|${dose}`;
            if (!seenInDoc.has(dedupeKey)) {
              seenInDoc.add(dedupeKey);
              results.push({
                drugKey: key,
                displayName: formatDrugDisplayName(rawName),
                dose,
                frequency,
                uncertain,
                rawLine: part,
                sourceDoc: doc,
              });
              matched = true;
            }
          }
        }
      }

      // 3) Check unspecified medication dose phrasing
      if (!matched) {
        for (const regex of [unspecifiedDoseRegex, unspecifiedShortRegex]) {
          regex.lastIndex = 0;
          while ((m = regex.exec(part)) !== null) {
            const rawName = m[1].trim();
            const words = rawName.split(/\s+/);
            const firstWord = words[0].toLowerCase();
            if (words.length === 1 && KNOWN_MED_STOPWORDS.has(firstWord)) continue;
            const key = rawName.toLowerCase().replace(/\s+/g, ' ');
            const dedupeKey = `${key}|unspecified`;
            if (seenInDoc.has(dedupeKey)) continue;
            seenInDoc.add(dedupeKey);

            results.push({
              drugKey: key,
              displayName: formatDrugDisplayName(rawName),
              dose: null,
              frequency: '',
              uncertain: true,
              rawLine: part,
              sourceDoc: doc,
            });
            matched = true;
          }
          if (matched) break;
        }
      }
    }
  }

  return results;
}

/**
 * Extracts allergy statements from a document with negation & ambiguity handling.
 *
 * Safeguards:
 * - "Not NKDA", "previously NKDA", "formerly no known allergies", "NKDA? No",
 *   "incorrectly recorded as NKDA", "despite NKDA" are NOT treated as asserting NKDA!
 * - Ambiguous/unknown statements ("possible penicillin allergy", "allergy status unclear")
 *   are marked `ambiguous: true` / `unverifiedHint: true` and returned as Unverified.
 */
function parseAllergiesFromDocument(doc: SourceDocument): ParsedAllergy[] {
  const results: ParsedAllergy[] = [];
  const lines = doc.content
    .split(/[\n;]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const nkdaCorePattern =
    /\b(?:nkda|nka|no known (?:drug |medication )?allerg(?:y|ies)|no allergies recorded|no drug allergies)\b/i;

  const nkdaNegatedOrCorrectedPattern =
    /\b(?:not|no\s+longer|never|incorrectly|mistakenly|falsely|wrongly|previously|formerly|prior\s+note\s+said|despite|contrary\s+to|conflicts?\s+with|question(?:able|ed)?)\b.{0,30}\b(?:nkda|nka|no known (?:drug |medication )?allerg(?:y|ies))\b|\b(?:nkda|nka|no known (?:drug |medication )?allerg(?:y|ies))\b.{0,20}(?:\?\s*no|\bdisputed\b|\bincorrect\b|\bwrong\b|\brefuted\b|\bactually\b)/i;

  for (const line of lines) {
    const hasNkdaToken = nkdaCorePattern.test(line);
    const hasNegatedNkda = nkdaNegatedOrCorrectedPattern.test(line);

    // Case 1: Line explicitly refutes or negates a prior NKDA entry
    if (hasNkdaToken && hasNegatedNkda) {
      const strippedAllergy = line
        .replace(/^allerg(?:y|ies)\s*[:\-]?\s*/i, '')
        .trim();
      results.push({
        isNkda: false,
        ambiguous: true,
        substance: strippedAllergy,
        rawLine: line,
        unverifiedHint: true,
        sourceDoc: doc,
      });
      continue;
    }

    // Case 2: Affirmative NKDA / no known drug allergies (only if not questioned or ambiguous)
    if (hasNkdaToken && !hasNegatedNkda) {
      const isUncertainNkda =
        UNCERTAINTY_PATTERN.test(line) ||
        /\b(?:penicillin|sulfa|amoxicillin|aspirin|codeine|morphine|latex|rash|hives|anaphylaxis)\b/i.test(
          line
        );

      if (isUncertainNkda) {
        results.push({
          isNkda: false,
          ambiguous: true,
          substance: line.replace(/^allerg(?:y|ies)\s*[:\-]?\s*/i, '').trim(),
          rawLine: line,
          unverifiedHint: true,
          sourceDoc: doc,
        });
      } else {
        results.push({
          isNkda: true,
          ambiguous: false,
          substance: 'No known drug allergies (NKDA)',
          rawLine: line,
          unverifiedHint: false,
          sourceDoc: doc,
        });
      }
      continue;
    }

    // Case 3: Explicit Allergy: <value> line
    const match = line.match(/\ballerg(?:y|ies)\s*[:\-]?\s*(.+)$/i);
    if (match) {
      const value = match[1].trim();
      if (/^(?:none|n\/a|nil)$/i.test(value)) {
        results.push({
          isNkda: true,
          ambiguous: false,
          substance: 'No known drug allergies (recorded as none)',
          rawLine: line,
          unverifiedHint: false,
          sourceDoc: doc,
        });
        continue;
      }
      if (/^(?:unknown|not documented|unspecified|unclear|unverified|pending)/i.test(value)) {
        results.push({
          isNkda: false,
          ambiguous: true,
          substance: `Allergy status unclear/unspecified (${value})`,
          rawLine: line,
          unverifiedHint: true,
          sourceDoc: doc,
        });
        continue;
      }
      const unverifiedHint = UNCERTAINTY_PATTERN.test(value) ||
        /\b(?:reported by patient|self-reported|possible|unverified)\b/i.test(value);
      results.push({
        isNkda: false,
        ambiguous: false,
        substance: value,
        rawLine: line,
        unverifiedHint,
        sourceDoc: doc,
      });
    }
  }

  return results;
}

export function runDeterministicAnalysis(handoff: HandoffRecord): ProposedAnalysisOutput {
  const nowIso = new Date().toISOString();
  const docs = handoff.documents;

  const claims: ExtractedClaim[] = [];
  const discrepancies: DiscrepancyItem[] = [];
  const missingInfo: MissingInfoItem[] = [];
  const suggestedTasks: Omit<HandoffTask, 'id' | 'handoffId' | 'createdAt' | 'status'>[] = [];

  let claimIdx = 1;
  let discIdx = 1;
  let missIdx = 1;

  // 1. Parse all medications across documents
  const allMeds: ParsedMedication[] = [];
  for (const doc of docs) {
    allMeds.push(...parseMedicationsFromDocument(doc));
  }

  const medsByDrug = new Map<string, ParsedMedication[]>();
  for (const med of allMeds) {
    const existing = medsByDrug.get(med.drugKey) ?? [];
    existing.push(med);
    medsByDrug.set(med.drugKey, existing);
  }

  for (const [, entries] of medsByDrug.entries()) {
    const distinctDoses = Array.from(
      new Set(entries.filter((e) => e.dose !== null).map((e) => e.dose as string))
    );
    const hasUnspecified = entries.some((e) => e.dose === null);
    const displayName = entries[0].displayName;

    for (const entry of entries) {
      let state: ExtractedClaim['verificationState'] = 'Confirmed';
      let note = 'Extracted from supplied source record.';

      if (distinctDoses.length > 1 && entry.dose !== null) {
        state = 'Conflicting';
        note = `Conflicting ${displayName} doses detected across supplied documents. Human verification required.`;
      } else if (entry.dose === null) {
        state = 'Missing';
        note = `Dosage is unspecified in ${entry.sourceDoc.title}.`;
      } else if (entry.uncertain) {
        state = 'Unverified';
        note = 'Statement contains uncertainty or ambiguous phrasing; human verification required.';
      } else if (entries.length === 1) {
        state = 'Unverified';
        note = 'Listed in only one supplied document; not independently corroborated across records.';
      } else if (hasUnspecified && entry.dose !== null) {
        state = 'Unverified';
        note = `Dosage present here, but missing in another supplied record. Confirm reconciliation.`;
      }

      claims.push({
        id: cleanId('claim', claimIdx++),
        category: 'Medication',
        label: displayName,
        value:
          entry.dose === null
            ? 'Dose unspecified'
            : `${entry.dose}${entry.frequency ? ` ${entry.frequency}` : ''}`,
        verificationState: state,
        sourceDocumentId: entry.sourceDoc.id,
        sourceDocumentTitle: entry.sourceDoc.title,
        sourceDate: entry.sourceDoc.date,
        excerpt: entry.rawLine,
        notes: note,
      });
    }

    if (distinctDoses.length > 1) {
      const sortedEntries = entries.filter((e) => e.dose !== null);
      const disc: DiscrepancyItem = {
        id: cleanId('disc', discIdx++),
        title: `${displayName} dosage discrepancy`,
        category: 'Medication',
        severity: 'high',
        summary: `Conflicting ${displayName} doses recorded across documents (${distinctDoses.join(' vs. ')}). MedLink does not decide which dose is correct.`,
        whyItConflicts: `Supplied records list different dosages for ${displayName} (${distinctDoses.join(' vs. ')}) across different dates/organisations. Unresolved dosing differences risk duplicate therapy, under-treatment, or adverse events during transitions of care.`,
        humanVerificationRequired: true,
        conflictingValues: sortedEntries.map((e) => ({
          value: `${e.displayName} ${e.dose}${e.frequency ? ` ${e.frequency}` : ''}`,
          sourceDocumentId: e.sourceDoc.id,
          sourceDocumentTitle: e.sourceDoc.title,
          sourceDate: e.sourceDoc.date,
          organisationName: e.sourceDoc.organisationName,
        })),
        reviewStatus: 'Pending verification',
      };
      disc.fingerprint = computeDiscrepancyFingerprint(disc);
      discrepancies.push(disc);

      const uniqueSourceTitles = Array.from(
        new Set(sortedEntries.map((e) => e.sourceDoc.title))
      );
      suggestedTasks.push({
        description: `Verify ${displayName} dosage discrepancy (${distinctDoses.join(' vs. ')}) with sending and receiving clinicians`,
        category: 'Verification',
        responsible: null,
        dueDate: null,
        source: uniqueSourceTitles.join('; '),
        sourceDocumentId: sortedEntries[0].sourceDoc.id,
        patientVisible: false,
      });
    }

    if (hasUnspecified) {
      const missingEntries = entries.filter((e) => e.dose === null);
      const presentEntry = entries.find((e) => e.dose !== null);
      for (const mEntry of missingEntries) {
        missingInfo.push({
          id: cleanId('miss', missIdx++),
          field: `${displayName} dosage`,
          description: presentEntry
            ? `${displayName} dose is unspecified in "${mEntry.sourceDoc.title}" (${mEntry.sourceDoc.date}), whereas "${presentEntry.sourceDoc.title}" (${presentEntry.sourceDoc.date}) records ${presentEntry.dose}${presentEntry.frequency ? ` ${presentEntry.frequency}` : ''}. Do not assume without clinician verification.`
            : `${displayName} is mentioned in "${mEntry.sourceDoc.title}" (${mEntry.sourceDoc.date}) without a specified dosage or frequency.`,
          sourceDocumentId: mEntry.sourceDoc.id,
          sourceDocumentTitle: mEntry.sourceDoc.title,
          sourceDate: mEntry.sourceDoc.date,
          impact: 'Incomplete medication record prevents safe reconciliation on transfer.',
          status: 'Open',
        });
      }

      suggestedTasks.push({
        description: `Confirm missing ${displayName} dosage in ${missingEntries[0].sourceDoc.title}${presentEntry ? ` (cross-check with ${presentEntry.sourceDoc.title})` : ''}`,
        category: 'Missing record',
        responsible: null,
        dueDate: null,
        source: missingEntries[0].sourceDoc.title,
        sourceDocumentId: missingEntries[0].sourceDoc.id,
        patientVisible: false,
      });
    }
  }

  // 2. Parse Allergies across documents
  const allAllergies: ParsedAllergy[] = [];
  for (const doc of docs) {
    allAllergies.push(...parseAllergiesFromDocument(doc));
  }

  const nkdaEntries = allAllergies.filter((a) => a.isNkda);
  const namedAllergies = allAllergies.filter((a) => !a.isNkda && !a.ambiguous);

  for (const allergy of allAllergies) {
    const isConflicting =
      !allergy.ambiguous && nkdaEntries.length > 0 && namedAllergies.length > 0;
    claims.push({
      id: cleanId('claim', claimIdx++),
      category: 'Allergy',
      label: allergy.ambiguous
        ? 'Ambiguous Allergy Statement'
        : allergy.isNkda
        ? 'Allergy Status'
        : 'Reported Allergy',
      value: allergy.substance,
      verificationState: isConflicting
        ? 'Conflicting'
        : allergy.ambiguous || allergy.unverifiedHint
        ? 'Unverified'
        : 'Confirmed',
      sourceDocumentId: allergy.sourceDoc.id,
      sourceDocumentTitle: allergy.sourceDoc.title,
      sourceDate: allergy.sourceDoc.date,
      excerpt: allergy.rawLine,
      notes: allergy.ambiguous
        ? 'Statement is negated, ambiguous, or contradictory within the note; human verification required.'
        : isConflicting
        ? 'Inconsistent with allergy status recorded in another document.'
        : allergy.unverifiedHint
        ? 'Marked as unverified or patient-reported.'
        : 'Recorded in supplied source document.',
    });
  }

  if (nkdaEntries.length > 0 && namedAllergies.length > 0) {
    const involved = [...namedAllergies, ...nkdaEntries];
    const disc: DiscrepancyItem = {
      id: cleanId('disc', discIdx++),
      title: 'Inconsistent allergy information',
      category: 'Allergy',
      severity: 'high',
      summary: `A documented allergy ("${namedAllergies[0].substance}") conflicts with a "No known drug allergies (NKDA)" record in another document.`,
      whyItConflicts: `One record indicates a potential medication allergy while another states no known allergies. MedLink flags this inconsistency for human verification and never automatically overwrites allergy records.`,
      humanVerificationRequired: true,
      conflictingValues: involved.map((a) => ({
        value: a.substance,
        sourceDocumentId: a.sourceDoc.id,
        sourceDocumentTitle: a.sourceDoc.title,
        sourceDate: a.sourceDoc.date,
        organisationName: a.sourceDoc.organisationName,
      })),
      reviewStatus: 'Pending verification',
    };
    disc.fingerprint = computeDiscrepancyFingerprint(disc);
    discrepancies.push(disc);

    suggestedTasks.push({
      description:
        'Verify inconsistent allergy record (named allergy vs. NKDA) with patient and care team',
      category: 'Verification',
      responsible: null,
      dueDate: null,
      source: Array.from(new Set(involved.map((a) => a.sourceDoc.title))).join('; '),
      sourceDocumentId: namedAllergies[0].sourceDoc.id,
      patientVisible: false,
    });
  }

  // 3. Pending labs/tests & unspecified test name / responsible person
  const pendingLabSourceDocs: SourceDocument[] = [];
  let foundPendingLabFromForm = false;
  let foundUnspecifiedTestOrOwner = false;

  for (const doc of docs) {
    const sentences = doc.content
      .split(/[\n.;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const sentence of sentences) {
      const lower = sentence.toLowerCase();

      // Exclude explicit negations like "no pending labs", "no lab results pending", "all lab results reviewed"
      const isNegatedPending =
        /\b(?:no\s+pending\s+(?:lab|blood|test|result)|no\s+(?:lab|blood|test)(?:oratory)?\s+results?\s+(?:are\s+)?pending|all\s+(?:lab|blood|test)(?:oratory)?\s+results?\s+(?:reviewed|completed|received)|none\s+pending)\b/.test(
          lower
        );
      if (isNegatedPending) continue;

      const mentionsPendingLab =
        /\b(?:lab(?:oratory)?\s+result|blood\s+result|blood\s+test|lab\s+report|test\s+result|result\s+pending|pending\s+(?:lab|blood|test|result)|needs?\s+checking)\b/.test(
          lower
        ) &&
        /\b(?:pending|awaiting|needs?\s+checking|not\s+received|outstanding|missing|to\s+be\s+checked|unspecified)\b/.test(
          lower
        );

      if (mentionsPendingLab) {
        if (!pendingLabSourceDocs.some((d) => d.id === doc.id)) {
          pendingLabSourceDocs.push(doc);
        }
        const hasSpecificTest = SPECIFIC_TEST_KEYWORDS.some((kw) => lower.includes(kw));
        const explicitlyUnspecified =
          /\b(?:unspecified|unknown|not\s+specified|unclear|unassigned)\b/.test(lower);
        const mentionsResponsibleMissing =
          /\b(?:responsible\s+person|owner|assigned)\b.*\b(?:unspecified|unknown|not\s+specified|none|missing|unassigned)\b/.test(
            lower
          ) ||
          /\b(?:test\s+and\s+responsible\s+person\s+(?:are\s+)?unspecified)\b/.test(lower);

        claims.push({
          id: cleanId('claim', claimIdx++),
          category: 'Pending Test',
          label: 'Pending laboratory / blood result',
          value: hasSpecificTest
            ? sentence
            : 'Pending result (specific test name not provided)',
          verificationState:
            hasSpecificTest && !explicitlyUnspecified && !UNCERTAINTY_PATTERN.test(sentence)
              ? 'Unverified'
              : 'Missing',
          sourceDocumentId: doc.id,
          sourceDocumentTitle: doc.title,
          sourceDate: doc.date,
          excerpt: sentence,
          notes: mentionsResponsibleMissing
            ? 'Both test name and responsible person are unspecified.'
            : 'Requires follow-up and confirmation once results are available.',
        });

        if (mentionsResponsibleMissing || (!hasSpecificTest && explicitlyUnspecified)) {
          foundUnspecifiedTestOrOwner = true;
          missingInfo.push({
            id: cleanId('miss', missIdx++),
            field: 'Test name and responsible person',
            description: `"${doc.title}" (${doc.date}) flags a blood/laboratory result needing follow-up, but does not specify the exact test name or the responsible organisation/person.`,
            sourceDocumentId: doc.id,
            sourceDocumentTitle: doc.title,
            sourceDate: doc.date,
            impact:
              'Without a named test and assigned owner, pending results risk going unchecked after transfer.',
            status: 'Open',
          });
        } else if (!hasSpecificTest) {
          missingInfo.push({
            id: cleanId('miss', missIdx++),
            field: 'Pending laboratory result details',
            description: `"${doc.title}" (${doc.date}) reports a pending laboratory result, but the test name and attached report are missing.`,
            sourceDocumentId: doc.id,
            sourceDocumentTitle: doc.title,
            sourceDate: doc.date,
            impact: 'Receiving team cannot verify completion or track the correct report.',
            status: 'Open',
          });
        }
      }
    }
  }

  // Check structured pendingTestsNotes form field — attribute STRICTLY to 'Handoff submission form'!
  if (
    pendingLabSourceDocs.length === 0 &&
    handoff.pendingTestsNotes.trim().length > 0 &&
    !/^(none|n\/a|nil|no pending)/i.test(handoff.pendingTestsNotes.trim())
  ) {
    foundPendingLabFromForm = true;
    const lower = handoff.pendingTestsNotes.toLowerCase();
    const hasSpecificTest = SPECIFIC_TEST_KEYWORDS.some((kw) => lower.includes(kw));
    claims.push({
      id: cleanId('claim', claimIdx++),
      category: 'Pending Test',
      label: 'Pending test / follow-up note',
      value: handoff.pendingTestsNotes.trim(),
      verificationState: hasSpecificTest ? 'Unverified' : 'Missing',
      sourceDocumentId: 'handoff-form',
      sourceDocumentTitle: 'Handoff submission form',
      sourceDate: handoff.createdDate,
      excerpt: handoff.pendingTestsNotes.trim(),
      notes: 'Captured directly from structured handoff submission form field (pending tests).',
    });
  }

  if (pendingLabSourceDocs.length > 0 || foundPendingLabFromForm) {
    const actualSourceLabel =
      pendingLabSourceDocs.length > 0
        ? pendingLabSourceDocs.map((d) => `${d.title} (${d.date})`).join('; ')
        : 'Handoff submission form';

    suggestedTasks.push({
      description: foundUnspecifiedTestOrOwner
        ? 'Obtain missing laboratory report, identify specific test name, and assign a responsible owner'
        : 'Obtain and review pending laboratory result mentioned in handoff records',
      category: 'Pending test',
      responsible: null,
      dueDate: null,
      source: actualSourceLabel,
      sourceDocumentId:
        pendingLabSourceDocs.length > 0 ? pendingLabSourceDocs[0].id : undefined,
      patientVisible: true,
    });
  }

  // 4. Follow-up appointment confirmation check (ignore negated "not confirmed")
  const docsMentionConfirmedAppt = docs.some((d) => {
    const lines = d.content.split(/[\n.;]+/);
    return lines.some((line) => {
      if (/\b(?:not|never|unconfirmed|no\s+confirmed|not\s+yet)\b/i.test(line)) {
        return false;
      }
      return (
        /\bfollow[\s-]?up\s+appointment\s+(?:is\s+)?confirmed\b/i.test(line) ||
        /\bappointment\s+(?:confirmed|booked)\s+(?:for\s+)?\d{4}-\d{2}-\d{2}\b/i.test(line)
      );
    });
  });

  if (!handoff.followUpAppointmentDate && !docsMentionConfirmedAppt) {
    missingInfo.push({
      id: cleanId('miss', missIdx++),
      field: 'Confirmed follow-up appointment',
      description:
        'No confirmed follow-up appointment date is recorded in the handoff form or in any supplied source document.',
      sourceDocumentTitle: 'All supplied records',
      sourceDate: handoff.createdDate,
      impact:
        'Absence of a booked follow-up appointment increases the risk of care discontinuity after discharge or referral.',
      status: 'Open',
    });

    claims.push({
      id: cleanId('claim', claimIdx++),
      category: 'Follow-up',
      label: 'Follow-up appointment',
      value: 'Not confirmed / Not scheduled',
      verificationState: 'Missing',
      sourceDocumentId: 'all-records',
      sourceDocumentTitle: 'All supplied records',
      sourceDate: handoff.createdDate,
      excerpt:
        handoff.followUpRequirements || 'No confirmed follow-up appointment date found.',
      notes: 'Absence evaluated across the handoff form and all supplied documents.',
    });

    suggestedTasks.push({
      description:
        'Confirm and schedule follow-up appointment date with receiving organisation',
      category: 'Follow-up',
      responsible: null,
      dueDate: null,
      source: 'MedLink analysis — missing appointment across all supplied records',
      patientVisible: true,
    });
  } else if (handoff.followUpAppointmentDate) {
    claims.push({
      id: cleanId('claim', claimIdx++),
      category: 'Follow-up',
      label: 'Follow-up appointment',
      value: `Scheduled for ${handoff.followUpAppointmentDate}`,
      verificationState: 'Confirmed',
      sourceDocumentId: 'handoff-form',
      sourceDocumentTitle: 'Handoff submission form',
      sourceDate: handoff.createdDate,
      excerpt: `Follow-up appointment date: ${handoff.followUpAppointmentDate}`,
      notes: 'Entered in structured handoff submission form.',
    });
  } else {
    const apptDoc = docs.find((d) =>
      /\b(?:follow[\s-]?up\s+appointment\s+(?:is\s+)?confirmed|appointment\s+(?:confirmed|booked)\s+(?:for\s+)?\d{4}-\d{2}-\d{2})\b/i.test(
        d.content
      )
    );
    if (apptDoc) {
      claims.push({
        id: cleanId('claim', claimIdx++),
        category: 'Follow-up',
        label: 'Follow-up appointment',
        value: 'Confirmed date mentioned in document',
        verificationState: 'Unverified',
        sourceDocumentId: apptDoc.id,
        sourceDocumentTitle: apptDoc.title,
        sourceDate: apptDoc.date,
        excerpt: apptDoc.content,
        notes: 'Date referenced in document text; confirm booking in scheduling system.',
      });
    }
  }

  // 5. Structured referral reason & medical history — attribute STRICTLY to 'Handoff submission form'
  if (handoff.reasonForReferral.trim()) {
    claims.push({
      id: cleanId('claim', claimIdx++),
      category: 'Condition',
      label: 'Reason for referral',
      value: handoff.reasonForReferral.trim(),
      verificationState: 'Confirmed',
      sourceDocumentId: 'handoff-form',
      sourceDocumentTitle: 'Handoff submission form',
      sourceDate: handoff.createdDate,
      excerpt: handoff.reasonForReferral.trim(),
      notes: 'Provided directly in structured handoff submission form.',
    });
  }

  if (handoff.medicalHistory.trim()) {
    claims.push({
      id: cleanId('claim', claimIdx++),
      category: 'History',
      label: 'Relevant medical history',
      value: handoff.medicalHistory.trim(),
      verificationState: 'Confirmed',
      sourceDocumentId: 'handoff-form',
      sourceDocumentTitle: 'Handoff submission form',
      sourceDate: handoff.createdDate,
      excerpt: handoff.medicalHistory.trim(),
      notes: 'Provided directly in structured handoff submission form.',
    });
  }

  const summaryParts: string[] = [
    `Structured review of ${docs.length} supplied record${docs.length === 1 ? '' : 's'} for ${handoff.patient.fullName} (${handoff.patient.id}) transferring from ${handoff.sendingOrgName} to ${handoff.receivingOrgName}.`,
  ];

  if (discrepancies.length > 0) {
    summaryParts.push(
      `Identified ${discrepancies.length} discrepanc${discrepancies.length === 1 ? 'y' : 'ies'} requiring human clinician verification (${discrepancies.map((d) => d.title).join('; ')}).`
    );
  } else {
    summaryParts.push(
      'No cross-document medication or allergy contradictions were detected by rule checks.'
    );
  }

  if (missingInfo.length > 0) {
    summaryParts.push(
      `Detected ${missingInfo.length} missing or unspecified information item${missingInfo.length === 1 ? '' : 's'} (${missingInfo.map((m) => m.field).join('; ')}).`
    );
  }

  summaryParts.push(
    'MedLink does not recommend diagnoses, treatments, or medication dosages. All discrepancies must be resolved by qualified healthcare professionals.'
  );

  return {
    analysis: {
      mode: 'simulated',
      providerLabel: 'MedLink Deterministic Rule Analyzer (Demo Mode)',
      analyzedAt: nowIso,
      structuredSummary: summaryParts.join(' '),
      disclaimer:
        'Simulated Analysis (Demo Mode): Findings are generated locally by deterministic pattern rules, NOT a live AI model or clinical decision engine. Human verification is required before taking action.',
      claims,
      discrepancies,
      missingInfo,
      suggestedTaskCount: suggestedTasks.length,
    },
    suggestedTasks,
  };
}
