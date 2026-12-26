import { AnalysisResult, DiscrepancyItem } from '../types';

/**
 * Generates a stable semantic key for grouping the same underlying discrepancy
 * across re-analysis runs (e.g., "medication|losartan dosage discrepancy").
 */
export function getDiscrepancySemanticKey(disc: DiscrepancyItem): string {
  const normalizedTitle = disc.title.toLowerCase().replace(/\s+/g, ' ').trim();
  return `${disc.category.toLowerCase()}|${normalizedTitle}`;
}

/**
 * Computes a deterministic fingerprint over a discrepancy's exact conflicting evidence.
 * If a document is added, removed, or edited with a different value/date, the fingerprint changes.
 */
export function computeDiscrepancyFingerprint(disc: DiscrepancyItem): string {
  const evidenceParts = disc.conflictingValues
    .map((v) => {
      const normalizedValue = v.value.toLowerCase().replace(/\s+/g, ' ').trim();
      return `${v.sourceDocumentId}|${v.sourceDate}|${normalizedValue}`;
    })
    .sort();
  return `${getDiscrepancySemanticKey(disc)}::${evidenceParts.join('||')}`;
}

function summarizeEvidenceChange(prev: DiscrepancyItem, next: DiscrepancyItem): string {
  const prevSet = new Set(
    prev.conflictingValues.map(
      (v) => `${v.sourceDocumentTitle} (${v.sourceDate}): ${v.value}`
    )
  );
  const nextSet = new Set(
    next.conflictingValues.map(
      (v) => `${v.sourceDocumentTitle} (${v.sourceDate}): ${v.value}`
    )
  );

  const added = [...nextSet].filter((s) => !prevSet.has(s));
  const removed = [...prevSet].filter((s) => !nextSet.has(s));

  const reasons: string[] = [];
  if (added.length > 0) reasons.push(`new/updated evidence: ${added.join('; ')}`);
  if (removed.length > 0) reasons.push(`changed/removed evidence: ${removed.join('; ')}`);

  return reasons.length > 0
    ? `Underlying conflict changed (${reasons.join(' | ')}). Renewed clinician review required.`
    : 'Underlying evidence changed since prior verification. Renewed clinician review required.';
}

/**
 * Merges a freshly computed AnalysisResult with a previous AnalysisResult while
 * preserving valid clinician verification records:
 * - Same underlying discrepancy & identical evidence -> keep "Verified by clinician" + note/reviewer/id.
 * - Same discrepancy topic, but conflicting evidence changed -> set "Needs re-verification"
 *   and keep the prior verification record attached for audit visibility.
 * - New discrepancy -> "Pending verification".
 */
export function mergeAnalysisPreservingVerifications(
  previous: AnalysisResult | null,
  next: AnalysisResult
): AnalysisResult {
  const nowIso = new Date().toISOString();

  const previousByKey = new Map<string, DiscrepancyItem>();
  if (previous) {
    for (const prevDisc of previous.discrepancies) {
      previousByKey.set(getDiscrepancySemanticKey(prevDisc), prevDisc);
    }
  }

  const mergedDiscrepancies: DiscrepancyItem[] = next.discrepancies.map((nextDisc) => {
    const fingerprint = computeDiscrepancyFingerprint(nextDisc);
    const prevDisc = previousByKey.get(getDiscrepancySemanticKey(nextDisc));

    if (!prevDisc) {
      return { ...nextDisc, fingerprint };
    }

    const prevFingerprint =
      prevDisc.fingerprint || computeDiscrepancyFingerprint(prevDisc);
    const wasVerified = prevDisc.reviewStatus === 'Verified by clinician';
    const hadPreviousVerification = Boolean(prevDisc.previousVerification);

    if (prevFingerprint === fingerprint) {
      // Exact same conflict and exact same source evidence -> preserve verification state & metadata
      if (wasVerified) {
        return {
          ...nextDisc,
          id: prevDisc.id,
          fingerprint,
          reviewStatus: 'Verified by clinician',
          reviewedBy: prevDisc.reviewedBy,
          reviewedAt: prevDisc.reviewedAt,
          reviewerNote: prevDisc.reviewerNote,
        };
      }
      if (prevDisc.reviewStatus === 'Needs re-verification' && hadPreviousVerification) {
        return {
          ...nextDisc,
          id: prevDisc.id,
          fingerprint,
          reviewStatus: 'Needs re-verification',
          previousVerification: prevDisc.previousVerification,
        };
      }
      return { ...nextDisc, id: prevDisc.id, fingerprint };
    }

    // Underlying evidence genuinely changed!
    if (wasVerified && prevDisc.reviewedBy && prevDisc.reviewedAt && prevDisc.reviewerNote) {
      return {
        ...nextDisc,
        id: prevDisc.id,
        fingerprint,
        reviewStatus: 'Needs re-verification',
        previousVerification: {
          reviewedBy: prevDisc.reviewedBy,
          reviewedAt: prevDisc.reviewedAt,
          reviewerNote: prevDisc.reviewerNote,
          invalidatedAt: nowIso,
          changeReason: summarizeEvidenceChange(prevDisc, nextDisc),
        },
      };
    }

    if (hadPreviousVerification && prevDisc.previousVerification) {
      return {
        ...nextDisc,
        id: prevDisc.id,
        fingerprint,
        reviewStatus: 'Needs re-verification',
        previousVerification: {
          ...prevDisc.previousVerification,
          invalidatedAt: nowIso,
          changeReason: summarizeEvidenceChange(prevDisc, nextDisc),
        },
      };
    }

    return { ...nextDisc, id: prevDisc.id, fingerprint };
  });

  return {
    ...next,
    discrepancies: mergedDiscrepancies,
  };
}
