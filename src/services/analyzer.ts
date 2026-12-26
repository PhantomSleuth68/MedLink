import { AnalysisResult, HandoffRecord } from '../types';
import {
  ProposedAnalysisOutput,
  runDeterministicAnalysis,
} from './deterministicAnalyzer';
import { mergeAnalysisPreservingVerifications } from './verification';

/**
 * Validates that an external AI proxy response matches the required structured schema
 * and enforces safety invariants (humanVerificationRequired must always be true).
 */
function isValidAnalysisResponse(data: unknown): data is AnalysisResult {
  if (!data || typeof data !== 'object') return false;
  const obj = data as Record<string, unknown>;
  if (
    typeof obj.structuredSummary !== 'string' ||
    !Array.isArray(obj.claims) ||
    !Array.isArray(obj.discrepancies) ||
    !Array.isArray(obj.missingInfo)
  ) {
    return false;
  }

  // Ensure every discrepancy enforces humanVerificationRequired: true
  for (const d of obj.discrepancies) {
    if (!d || typeof d !== 'object') return false;
    const item = d as Record<string, unknown>;
    if (
      typeof item.title !== 'string' ||
      typeof item.whyItConflicts !== 'string' ||
      !Array.isArray(item.conflictingValues)
    ) {
      return false;
    }
    item.humanVerificationRequired = true;
  }

  return true;
}

/**
 * Runs MedLink handoff analysis.
 *
 * Security rule: No AI provider API keys are ever stored or read in frontend code.
 * Only an optional server-side proxy URL (VITE_AI_PROXY_URL) may be configured.
 * If unset or unreachable, MedLink transparently falls back to clearly labelled
 * Simulated Analysis (Demo Mode).
 */
export async function analyzeHandoff(
  handoff: HandoffRecord
): Promise<ProposedAnalysisOutput> {
  const proxyUrl = import.meta.env.VITE_AI_PROXY_URL as string | undefined;

  if (proxyUrl && proxyUrl.trim().length > 0) {
    try {
      const response = await fetch(proxyUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handoffId: handoff.id,
          patientId: handoff.patient.id,
          sendingOrgName: handoff.sendingOrgName,
          receivingOrgName: handoff.receivingOrgName,
          reasonForReferral: handoff.reasonForReferral,
          medicalHistory: handoff.medicalHistory,
          pendingTestsNotes: handoff.pendingTestsNotes,
          followUpRequirements: handoff.followUpRequirements,
          followUpAppointmentDate: handoff.followUpAppointmentDate,
          documents: handoff.documents.map((d) => ({
            id: d.id,
            title: d.title,
            type: d.type,
            organisationName: d.organisationName,
            date: d.date,
            content: d.content,
          })),
        }),
      });

      if (response.ok) {
        const json: unknown = await response.json();
        if (isValidAnalysisResponse(json)) {
          const deterministicFallbackTasks = runDeterministicAnalysis(handoff).suggestedTasks;
          return {
            analysis: mergeAnalysisPreservingVerifications(handoff.analysis, {
              ...json,
              mode: 'live_ai',
              providerLabel: json.providerLabel || 'Configured AI Proxy (Structured Output)',
              analyzedAt: new Date().toISOString(),
              disclaimer:
                'Live AI-assisted extraction for coordination only. Verify all findings against original clinical source records before acting.',
            }),
            suggestedTasks: deterministicFallbackTasks,
          };
        }
      }

      // Proxy returned invalid shape or error — fall back transparently
      const fallback = runDeterministicAnalysis(handoff);
      fallback.analysis = mergeAnalysisPreservingVerifications(
        handoff.analysis,
        fallback.analysis
      );
      fallback.analysis.fallbackNotice =
        'Configured AI proxy did not return valid structured output. Showing Simulated Analysis (Demo Mode) instead.';
      return fallback;
    } catch {
      const fallback = runDeterministicAnalysis(handoff);
      fallback.analysis = mergeAnalysisPreservingVerifications(
        handoff.analysis,
        fallback.analysis
      );
      fallback.analysis.fallbackNotice =
        'Could not reach configured AI proxy. Showing Simulated Analysis (Demo Mode) instead.';
      return fallback;
    }
  }

  const deterministic = runDeterministicAnalysis(handoff);
  return {
    analysis: mergeAnalysisPreservingVerifications(
      handoff.analysis,
      deterministic.analysis
    ),
    suggestedTasks: deterministic.suggestedTasks,
  };
}
