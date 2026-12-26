import { DemoUser, HandoffRecord, HandoffStatus } from '../types';

export interface ValidationResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Valid directed transitions for the MedLink handoff workflow.
 * No workflow-skipping transitions (e.g., Draft -> Completed, Draft -> Acknowledged,
 * Sent -> Completed, Awaiting information -> Completed) are permitted.
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<HandoffStatus, HandoffStatus[]> = {
  Draft: ['Sent'],
  Sent: ['Acknowledged'],
  Acknowledged: ['Under review', 'Awaiting information'],
  'Awaiting information': ['Under review', 'Acknowledged'],
  'Under review': ['Awaiting information', 'Completed'],
  Completed: [],
};

export function isSendingOrgUser(handoff: HandoffRecord, user: DemoUser): boolean {
  return user.role !== 'patient' && user.organisationId === handoff.sendingOrgId;
}

export function isReceivingOrgUser(handoff: HandoffRecord, user: DemoUser): boolean {
  return user.role !== 'patient' && user.organisationId === handoff.receivingOrgId;
}

export function getUnverifiedDiscrepancyCount(handoff: HandoffRecord): number {
  return (
    handoff.analysis?.discrepancies.filter(
      (d) => d.reviewStatus !== 'Verified by clinician'
    ).length ?? 0
  );
}

/**
 * Validates whether the current user may acknowledge receipt of the handoff.
 */
export function canAcknowledgeHandoff(
  handoff: HandoffRecord,
  user: DemoUser
): ValidationResult {
  if (user.role === 'patient') {
    return {
      allowed: false,
      reason: 'Patients cannot acknowledge inter-organisation handoffs.',
    };
  }
  if (handoff.status === 'Draft') {
    return {
      allowed: false,
      reason: 'A handoff cannot be acknowledged before it has been approved and sent.',
    };
  }
  if (user.organisationId === handoff.sendingOrgId) {
    return {
      allowed: false,
      reason: 'The sending organisation cannot acknowledge its own handoff.',
    };
  }
  if (user.organisationId !== handoff.receivingOrgId) {
    return {
      allowed: false,
      reason: 'Only the receiving organisation can acknowledge receipt.',
    };
  }
  if (handoff.acknowledgedAt) {
    return {
      allowed: false,
      reason: 'Receipt has already been acknowledged.',
    };
  }
  if (handoff.status !== 'Sent') {
    return {
      allowed: false,
      reason: `Handoff must be in "Sent" status to acknowledge (currently "${handoff.status}").`,
    };
  }
  return { allowed: true };
}

/**
 * Validates whether the current user may request clarification / move to Awaiting information.
 */
export function canRequestClarification(
  handoff: HandoffRecord,
  user: DemoUser
): ValidationResult {
  if (user.role === 'patient') {
    return { allowed: false, reason: 'Patients cannot submit clinician clarification requests.' };
  }
  if (handoff.status === 'Draft') {
    return {
      allowed: false,
      reason: 'Send the handoff before requesting clarification.',
    };
  }
  if (handoff.status === 'Completed') {
    return {
      allowed: false,
      reason: 'Clarification cannot be requested on a completed handoff.',
    };
  }
  if (user.organisationId !== handoff.receivingOrgId) {
    return {
      allowed: false,
      reason: 'Only the receiving organisation can request clarification on received records.',
    };
  }
  if (handoff.status === 'Sent') {
    return {
      allowed: false,
      reason: 'Acknowledge receipt of the handoff before requesting clarification.',
    };
  }
  return { allowed: true };
}

/**
 * Validates a specific status transition for the given user.
 */
export function canTransitionStatus(
  handoff: HandoffRecord,
  nextStatus: HandoffStatus,
  user: DemoUser,
  options?: { humanApprovalConfirmed?: boolean }
): ValidationResult {
  if (nextStatus === handoff.status) {
    return { allowed: false, reason: `Handoff is already in "${handoff.status}" status.` };
  }

  if (user.role === 'patient') {
    return { allowed: false, reason: 'Patients have read-only access to workflow status.' };
  }

  const allowedTargets = ALLOWED_STATUS_TRANSITIONS[handoff.status] ?? [];
  if (!allowedTargets.includes(nextStatus)) {
    return {
      allowed: false,
      reason: `Invalid transition: "${handoff.status}" cannot move directly to "${nextStatus}". Allowed next: ${
        allowedTargets.length > 0 ? allowedTargets.join(', ') : 'none (completed)'
      }.`,
    };
  }

  // Draft -> Sent: sending org only, human approval + referral consent required
  if (handoff.status === 'Draft' && nextStatus === 'Sent') {
    if (!isSendingOrgUser(handoff, user)) {
      return {
        allowed: false,
        reason: 'Only the sending organisation can approve and send a draft handoff.',
      };
    }
    const approved = options?.humanApprovalConfirmed ?? handoff.humanApprovalConfirmed;
    if (!approved) {
      return {
        allowed: false,
        reason: 'Human clinician approval is required before sending a draft handoff.',
      };
    }
    if (!handoff.consent.shareReferralSummary) {
      return {
        allowed: false,
        reason: 'Patient consent to share the referral summary is required before sending.',
      };
    }
    return { allowed: true };
  }

  // Sent -> Acknowledged: receiving org only
  if (handoff.status === 'Sent' && nextStatus === 'Acknowledged') {
    return canAcknowledgeHandoff(handoff, user);
  }

  // Post-acknowledgement transitions: receiving org only
  if (!isReceivingOrgUser(handoff, user)) {
    return {
      allowed: false,
      reason: `Only the receiving organisation (${handoff.receivingOrgName}) can move status from "${handoff.status}" to "${nextStatus}".`,
    };
  }

  // Under review -> Completed: all discrepancies must have human verification logged
  if (nextStatus === 'Completed') {
    const unverifiedCount = getUnverifiedDiscrepancyCount(handoff);
    if (unverifiedCount > 0) {
      return {
        allowed: false,
        reason: `Cannot mark Completed while ${unverifiedCount} discrepanc${
          unverifiedCount === 1 ? 'y requires' : 'ies require'
        } human verification.`,
      };
    }
  }

  return { allowed: true };
}

/**
 * Returns valid selectable next statuses for the UI dropdown based on workflow rules and user role.
 */
export function getSelectableStatuses(
  handoff: HandoffRecord,
  user: DemoUser
): HandoffStatus[] {
  const candidates = ALLOWED_STATUS_TRANSITIONS[handoff.status] ?? [];
  return candidates.filter((next) => {
    // Allow Draft -> Sent in UI so the approval confirmation prompt can run
    if (handoff.status === 'Draft' && next === 'Sent') {
      return isSendingOrgUser(handoff, user);
    }
    return canTransitionStatus(handoff, next, user).allowed;
  });
}
