export type UserRole = 'referring_clinic' | 'receiving_hospital' | 'patient';

export interface Organisation {
  id: string;
  name: string;
  type: 'clinic' | 'hospital';
  location: string;
  department: string;
  contactEmail: string;
}

export interface DemoUser {
  id: string;
  name: string;
  title: string;
  role: UserRole;
  organisationId?: string;
  patientId?: string;
  avatarInitials: string;
  description: string;
}

export type HandoffStatus =
  | 'Draft'
  | 'Sent'
  | 'Acknowledged'
  | 'Awaiting information'
  | 'Under review'
  | 'Completed';

export const HANDOFF_STATUS_ORDER: HandoffStatus[] = [
  'Draft',
  'Sent',
  'Acknowledged',
  'Awaiting information',
  'Under review',
  'Completed',
];

export type PriorityLevel = 'Standard' | 'Priority' | 'Urgent';

export type DocumentType =
  | 'Referral request'
  | 'Hospital discharge summary'
  | 'Community clinic follow-up'
  | 'Laboratory report'
  | 'Medication list'
  | 'Clinical note'
  | 'Uploaded file';

export interface SourceDocument {
  id: string;
  title: string;
  type: DocumentType;
  organisationName: string;
  date: string; // YYYY-MM-DD
  author?: string;
  content: string;
  fileName?: string;
  fileSize?: string;
  fileMimeType?: string;
  patientVisible: boolean;
}

export type ClaimCategory =
  | 'Medication'
  | 'Allergy'
  | 'Pending Test'
  | 'Follow-up'
  | 'History'
  | 'Condition';

export type VerificationState = 'Confirmed' | 'Unverified' | 'Conflicting' | 'Missing';

export interface ExtractedClaim {
  id: string;
  category: ClaimCategory;
  label: string;
  value: string;
  verificationState: VerificationState;
  sourceDocumentId: string;
  sourceDocumentTitle: string;
  sourceDate: string;
  excerpt: string;
  notes?: string;
}

export interface DiscrepancyPreviousVerification {
  reviewedBy: string;
  reviewedAt: string;
  reviewerNote: string;
  invalidatedAt: string;
  changeReason: string;
}

export interface DiscrepancyItem {
  id: string;
  fingerprint?: string;
  title: string;
  category: 'Medication' | 'Allergy' | 'Pending Test' | 'Follow-up';
  severity: 'high' | 'medium';
  summary: string;
  whyItConflicts: string;
  humanVerificationRequired: true; // Always true — never auto-resolved
  conflictingValues: Array<{
    value: string;
    sourceDocumentId: string;
    sourceDocumentTitle: string;
    sourceDate: string;
    organisationName: string;
  }>;
  reviewStatus:
    | 'Pending verification'
    | 'Clarification requested'
    | 'Verified by clinician'
    | 'Needs re-verification';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewerNote?: string;
  previousVerification?: DiscrepancyPreviousVerification;
}

export interface MissingInfoItem {
  id: string;
  field: string;
  description: string;
  sourceDocumentId?: string;
  sourceDocumentTitle?: string;
  sourceDate?: string;
  impact: string;
  status: 'Open' | 'Requested' | 'Resolved';
  resolvedNote?: string;
}

export interface AnalysisResult {
  mode: 'simulated' | 'live_ai';
  providerLabel: string;
  analyzedAt: string;
  structuredSummary: string;
  disclaimer: string;
  claims: ExtractedClaim[];
  discrepancies: DiscrepancyItem[];
  missingInfo: MissingInfoItem[];
  suggestedTaskCount: number;
  fallbackNotice?: string;
}

export type TaskStatus = 'Open' | 'In progress' | 'Completed';

export interface HandoffTask {
  id: string;
  handoffId: string;
  description: string;
  category: 'Verification' | 'Missing record' | 'Pending test' | 'Follow-up' | 'Documentation';
  responsible: string | null; // null renders strictly as "Unassigned"
  dueDate: string | null; // YYYY-MM-DD or null -> renders strictly as "Not specified"
  status: TaskStatus;
  source: string;
  sourceDocumentId?: string;
  createdAt: string;
  completedAt?: string;
  completedBy?: string;
  completionNote?: string;
  patientVisible: boolean;
}

export interface HandoffComment {
  id: string;
  handoffId: string;
  authorName: string;
  authorRole: string;
  organisationName: string;
  timestamp: string;
  visibility: 'internal' | 'patient_safe';
  type: 'comment' | 'clarification_request' | 'acknowledgement' | 'missing_info_flag';
  content: string;
}

export interface ActivityLogEntry {
  id: string;
  handoffId: string;
  timestamp: string;
  actorName: string;
  actorOrg: string;
  action: string;
  detail?: string;
  kind:
    | 'created'
    | 'status'
    | 'analysis'
    | 'acknowledged'
    | 'comment'
    | 'clarification'
    | 'task'
    | 'verification'
    | 'document'
    | 'consent';
  patientVisible: boolean;
}

export interface ConsentPermissions {
  shareReferralSummary: boolean;
  shareMedicationHistory: boolean;
  shareAllergiesAndRisks: boolean;
  sharePendingTests: boolean;
  allowInterOrgUpdates: boolean;
  consentedBy: string;
  consentedAt: string;
  note?: string;
}

export interface PatientInfo {
  id: string;
  fullName: string;
  dob: string; // YYYY-MM-DD
  age: number;
  contactPhone?: string;
  preferredLanguage?: string;
  fictional: true;
}

export interface HandoffRecord {
  id: string;
  patient: PatientInfo;
  sendingOrgId: string;
  sendingOrgName: string;
  receivingOrgId: string;
  receivingOrgName: string;
  createdDate: string; // YYYY-MM-DD
  updatedAt: string; // ISO
  status: HandoffStatus;
  priority: PriorityLevel;
  reasonForReferral: string;
  medicalHistory: string;
  pendingTestsNotes: string;
  followUpRequirements: string;
  followUpAppointmentDate: string | null; // null if unconfirmed
  humanApprovalConfirmed: boolean;
  approvedBy?: string;
  approvedAt?: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  consent: ConsentPermissions;
  documents: SourceDocument[];
  analysis: AnalysisResult | null;
  tasks: HandoffTask[];
  comments: HandoffComment[];
  activityLog: ActivityLogEntry[];
  patientSummaryNote: string;
}

export type AppPage =
  | 'login'
  | 'dashboard'
  | 'create'
  | 'detail'
  | 'tasks'
  | 'patient';
