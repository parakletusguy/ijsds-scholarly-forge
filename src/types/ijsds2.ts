// IJSDS 2.0 (PRD v2.4.0-PROD) — client-side types for the /api/ijsds2 endpoints.
// All IJSDS 2.0 business logic (payments, audits, reviewer matching, batch release) runs on
// the backend; the browser only displays state and calls the API.

export type ManuscriptState =
  | 'DRAFT_PENDING_FEE1'
  | 'SUBMITTED'
  | 'IN_AUDIT'
  | 'AUDIT_REJECTED'
  | 'AUDIT_REVISION_REQUESTED'
  | 'AUDIT_PASSED_PENDING_APC'
  | 'APC_PAID'
  | 'REVIEWER_MATCHED'
  | 'IN_PEER_REVIEW'
  | 'AUTHOR_REVISION_REQUESTED'
  | 'ACCEPTED'
  | 'IN_PRODUCTION'
  | 'READY_FOR_RELEASE'
  | 'PUBLISHED';

export type AuditOutcome =
  | 'AUDIT_PASSED_PENDING_APC'
  | 'AUDIT_REVISION_REQUESTED'
  | 'AUDIT_REJECTED';

export type AuditRunStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'MANUAL_REVIEW';

export type CitationResolutionStatus =
  | 'VALIDATED'
  | 'PARTIAL_MATCH'
  | 'UNRESOLVED'
  | 'METADATA_MISMATCH';

// Display copy only. The fees are enforced server-side (ijsds2.constants.js); the amounts
// actually charged at checkout also include the Paystack processing-fee gross-up.
export const IJSDS2_FINANCIALS = {
  GATE_1_EVALUATION_FEE_NAIRA: 5000,
  GATE_2_APC_NAIRA: 25500,
  TOTAL_APC_NAIRA: 30500,
  REFERRAL_COMMISSION_NAIRA: 1000,
} as const;

export interface ManuscriptStatus {
  id: string;
  current_state: ManuscriptState;
  audit_scheduled_for: string | null;
  audit_completed_at: string | null;
  audit_revision_count: number;
  target_publication_year: number | null;
  target_publication_month: number | null;
  published_at: string | null;
  doi: string | null;
  /** False while the fee/audit gates are switched off on the server. */
  payment_gates_enforced?: boolean;
  audits: Array<{
    id: string;
    revision_no: number;
    status: AuditRunStatus;
    decision: ManuscriptState | null;
    completed_at: string | null;
  }>;
}

export interface Stage2AiScreening {
  inScope: boolean;
  scopeRationale: string;
  articleType: string;
  anonymizationIssues: Array<{ quotedSpan: string; issue: string }>;
  disclosures: {
    ethicsStatus: string;
    conflictStatus: string;
    fundingStatus: string;
    aiUseStatus: string;
  };
  structuralFindings: Array<{
    section: string;
    status: string;
    note: string;
    quotedEvidence: string;
  }>;
}

export interface Stage2AiSynthesis {
  executiveSummary: string;
  authorGuidance: Array<{
    priority: 'high' | 'medium' | 'low';
    category: string;
    guidance: string;
  }>;
  editorNotes?: string | null;
}

export interface AuthorAuditReport {
  auditId: string;
  manuscriptId: string;
  revisionNo: number;
  status: AuditRunStatus;
  decision: AuditOutcome | null;
  reasonCodes: string[];
  requiredActions: string[];
  aiScreening?: Stage2AiScreening | null;
  aiSynthesis?: Stage2AiSynthesis | null;
  plagiarism: {
    risk: string | null;
    provider: string | null;
    matches: Array<{ source_title: string; source_url?: string; similarity_pct: number; matched_snippet: string }>;
    exclusions: string;
  };
  aiAuthorship: {
    riskBand: string | null;
    provider: string | null;
    modelVersion: string | null;
    mode?: 'declaration' | 'detector' | null; // 'declaration' = no detector; an AI-use disclosure is required instead
    hasDisclosure?: boolean | null;
    score?: number | null; // only when a detector ran and the journal exposes raw scores (or for staff)
    flaggedSegments: Array<{ segment_index: number; text_snippet: string; confidence: number; label: string }>;
    disclaimer: string;
  };
  citationLedger: Array<{
    id: string;
    bibliographyIndex: number | null;
    rawReference: string;
    resolutionStatus: CitationResolutionStatus;
    resolvedDoi: string | null;
    openalexId: string | null;
    warnings: string[];
    relevanceScore: number | null;
  }>;
  orphanedMarkers: string[];
  relatedRecommendations: Array<{
    id: string;
    title: string;
    year: number | null;
    doi: string | null;
    externalWorkId: string | null;
    source: string;
    relevanceScore: number;
    reason: string | null;
    selected: boolean | null;
  }>;
  disclaimer: string;
  generatedAt: string | null;
  internal?: {
    requiresHumanReview: boolean;
    componentErrors: Record<string, string>;
    incompleteComponents: string[];
    configRevisionId: string | null;
    resolvedBy: string | null;
    resolvedReason: string | null;
  };
}

export interface BatchCycle {
  targetYear: number;
  targetMonth: number;
  cutoffAt: string;
  releaseAt: string;
  isCutoffPassed: boolean;
  daysUntilRelease: number;
}

export interface BatchStatus extends BatchCycle {
  readyCount: number;
  inProgressCount: number;
}

export interface MonthlyBatchReleaseResult {
  executedAt: string;
  targetYear: number;
  targetMonth: number;
  publishedCount: number;
  rolledOverCount: number;
  publishedManuscriptIds: string[];
  skipped: Array<{ manuscriptId: string; reason: string }>;
}

export interface ReviewerMatchComponentScores {
  topic: number;
  methodologicalFit: number;
  contextLanguage: number;
  availability: number;
  load: number;
}

export type ReviewerConflictStatus = 'CLEAR' | 'SUSPECTED' | 'UNRESOLVED' | 'CONFIRMED';

export interface ReviewerMatchCandidate {
  reviewerId: string;
  userId: string;
  fullName: string | null;
  email: string | null;
  affiliation: string | null;
  similarity: number;
  expertiseKeywords: string[];
  activeLoad: number;
  /** PRD v2.4.2-PROD Stage 3D explainable score components (35/30/15/10/10 default weights). */
  componentScores?: ReviewerMatchComponentScores | null;
  /** PRD v2.4.2-PROD Stage 3C conflict-screen status; SUSPECTED/UNRESOLVED/CONFIRMED cannot be auto-assigned. */
  conflictStatus?: ReviewerConflictStatus;
  matchingRationale?: string | null;
}

export interface ReviewerReferralProfile {
  referral_code: string;
  wallet_balance_naira: number;
  active_load: number;
  is_available: boolean;
  expertise_keywords: string[];
}

// ── PRD v2.4.2-PROD: Multi-Provider Direct-API Cascade & Metering ──────────

export type AiProvider = 'openai' | 'anthropic' | 'google' | 'deterministic';

export type AiWorkflowTask =
  | 'stage2a_screening'
  | 'stage2e_embeddings'
  | 'stage2f_synthesis'
  | 'stage3a_profile'
  | 'stage4a_analysis'
  | 'stage4c_synthesis'
  | 'stage4e_revision_verify'
  | 'stage6a_copyedit'
  | 'stage6b_template_select'
  | 'stage6c_layout_plan'
  | 'stage6e_visual_qa';

export interface AiTaskRouteConfig {
  provider: AiProvider;
  model: string;
  fallbackProvider?: AiProvider | null;
  fallbackModel?: string | null;
  promptVersion: string;
  useBatchApi?: boolean;
  enabled: boolean;
  maxCostUsd: number;
}

export interface AiRoutingConfig {
  routes: Record<AiWorkflowTask, AiTaskRouteConfig>;
  perManuscriptCapUsd: number;
  shadowModeStages: Array<'stage2' | 'stage3' | 'stage4' | 'stage6'>;
  requireCommercialPaidTier: boolean;
}

export interface AiTaskRunRecord {
  id: string;
  versionId: string;
  stage: 'stage2' | 'stage3' | 'stage4' | 'stage6';
  task: AiWorkflowTask;
  attempt: number;
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  provider: AiProvider;
  model: string;
  promptVersion: string;
  policyVersion: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number;
  costUsd: number;
  latencyMs: number;
  createdAt: string;
}

// ── PRD v2.4.2-PROD: Stage 6 Publication Design, Final Edit & QA ───────────

export type ProductionSubstate =
  | 'TEMPLATE_PENDING'
  | 'DESIGNING'
  | 'RENDERING'
  | 'QA'
  | 'PROOF_PENDING'
  | 'APPROVED'
  | 'FAILED'
  | 'MANUAL_REVIEW';

export type TemplateStatus = 'DRAFT' | 'APPROVED' | 'ACTIVE' | 'RETIRED';

export interface PublicationTemplate {
  id: string;
  version: string;
  variant: string;
  rendererVersion: string;
  status: TemplateStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  goldenPageKeys: string[];
}

export type CopyeditCategory =
  | 'grammar'
  | 'apa7'
  | 'doi_enrichment'
  | 'numeric_consistency'
  | 'terminology'
  | 'structure'
  | 'missing_declaration';

export type CopyeditProposalStatus = 'pending' | 'accepted' | 'rejected';

export interface CopyeditProposal {
  id: string;
  blockId: string;
  section: string;
  category: CopyeditCategory;
  severity: 'blocker' | 'recommended' | 'suggestion';
  originalQuote: string;
  proposedText: string;
  rationale: string;
  verifiedSourceDoi?: string | null;
  confidence: number;
  status: CopyeditProposalStatus;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
}

export interface CopyeditRunSummary {
  runId: string;
  articleId: string;
  manuscriptVersionId?: string | null;
  provider: AiProvider;
  model: string;
  promptVersion: string;
  status: 'PENDING' | 'COMPLETED' | 'LOCKED' | 'FAILED';
  approvedCopyeditHash: string | null;
  lockedBy: string | null;
  lockedAt: string | null;
  proposals: CopyeditProposal[];
  createdAt: string;
}

export interface PublicationArtefact {
  id: string;
  productionRunId: string;
  type: 'PROOF_PDF' | 'FINAL_PDF' | 'JATS_XML' | 'ISSUE_PDF';
  objectKey: string;
  signedUrl?: string | null;
  sha256: string;
  pageCount: number | null;
  qaStatus: 'PENDING' | 'PASSED' | 'FAILED' | 'MANUAL_REVIEW';
  createdAt: string;
}

export interface VisualQaFinding {
  page: number;
  severity: 'blocker' | 'warning';
  category:
    | 'overflow'
    | 'collision'
    | 'blank_page'
    | 'orphan_heading'
    | 'broken_table_or_figure'
    | 'header_footer_mismatch'
    | 'typography_or_glyph';
  description: string;
  locationHint?: string;
}

export interface ContentPreservationCheck {
  passed: boolean;
  approvedCopyeditHash: string;
  extractedTextMatchRatio: number;
  missingNumbers: string[];
  missingReferences: string[];
  missingTablesOrFigures: string[];
  metadataMismatchFields: string[];
}

export interface ProductionQaReport {
  id: string;
  productionRunId: string;
  status: 'PENDING' | 'PASSED' | 'FAILED' | 'MANUAL_REVIEW';
  contentPreservation: ContentPreservationCheck;
  visualFindings: VisualQaFinding[];
  visionProvider?: AiProvider | null;
  visionModel?: string | null;
  checkedAt: string;
}

export interface ProductionApproval {
  id: string;
  productionRunId: string;
  artefactSha256: string;
  role: 'designer' | 'editor' | 'author';
  actorId: string;
  actorName?: string | null;
  decision: 'APPROVED' | 'REJECTED';
  reason: string;
  createdAt: string;
}

export interface ProductionRun {
  id: string;
  articleId: string;
  manuscriptId?: string | null;
  versionId?: string | null;
  runNo: number;
  substate: ProductionSubstate;
  templateId: string | null;
  templateVersion?: string | null;
  rendererVersion: string | null;
  acceptedContentHash: string | null;
  approvedCopyeditHash: string | null;
  artefacts: PublicationArtefact[];
  qaReport: ProductionQaReport | null;
  approvals: ProductionApproval[];
  totalCostUsd?: number;
  createdAt: string;
  updatedAt: string;
}
