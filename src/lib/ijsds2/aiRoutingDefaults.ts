import type { AiRoutingConfig, AiWorkflowTask } from "@/types/ijsds2";

/**
 * Default OpenAI Paid Commercial API routing baseline (PRD v2.4.2-PROD).
 *
 * Uses a single direct commercial paid API key (`OPENAI_API_KEY`) on the backend:
 *  - `text-embedding-3-small` (1536 dims) for pgvector citation & reviewer matching
 *  - `gpt-6.1-terra` (replaced gpt-5-mini, retired 11 Dec 2026) for fast structured extraction, classification, and layout planning
 *  - `gpt-6.2-sol` (replaced gpt-5) for intricate scholarly reasoning, final copyedit diffs, and Vision QA
 * Every stage keeps deterministic services in control of state, citations, COI, and rendering.
 */
export const DEFAULT_AI_ROUTING_CONFIG: AiRoutingConfig = {
  perManuscriptCapUsd: 0.75,
  shadowModeStages: ["stage4"],
  requireCommercialPaidTier: true,
  routes: {
    stage2a_screening: {
      provider: "openai",
      model: "gpt-6.1-terra",
      fallbackProvider: "openai",
      fallbackModel: "gpt-6.2-sol",
      promptVersion: "v1.0.0",
      useBatchApi: false,
      enabled: true,
      maxCostUsd: 0.05,
    },
    stage2e_embeddings: {
      provider: "openai",
      model: "text-embedding-3-small",
      fallbackProvider: null,
      fallbackModel: null,
      promptVersion: "v1.0.0",
      useBatchApi: false,
      enabled: true,
      maxCostUsd: 0.01,
    },
    stage2f_synthesis: {
      provider: "openai",
      model: "gpt-6.2-sol",
      fallbackProvider: "openai",
      fallbackModel: "gpt-6.1-terra",
      promptVersion: "v1.0.0",
      useBatchApi: true,
      enabled: true,
      maxCostUsd: 0.15,
    },
    stage3a_profile: {
      provider: "openai",
      model: "gpt-6.1-terra",
      fallbackProvider: "openai",
      fallbackModel: "gpt-6.2-sol",
      promptVersion: "v1.0.0",
      useBatchApi: false,
      enabled: true,
      maxCostUsd: 0.03,
    },
    stage4a_analysis: {
      provider: "openai",
      model: "gpt-6.2-sol",
      fallbackProvider: null,
      fallbackModel: null,
      promptVersion: "v1.0.0",
      useBatchApi: false,
      enabled: false, // Gated on Editorial Board AI-policy update
      maxCostUsd: 0.15,
    },
    stage4c_synthesis: {
      provider: "openai",
      model: "gpt-6.2-sol",
      fallbackProvider: null,
      fallbackModel: null,
      promptVersion: "v1.0.0",
      useBatchApi: false,
      enabled: false, // Gated on Editorial Board AI-policy update
      maxCostUsd: 0.12,
    },
    stage4e_revision_verify: {
      provider: "openai",
      model: "gpt-6.2-sol",
      fallbackProvider: null,
      fallbackModel: null,
      promptVersion: "v1.0.0",
      useBatchApi: false,
      enabled: false, // Gated on Editorial Board AI-policy update
      maxCostUsd: 0.12,
    },
    stage6a_copyedit: {
      provider: "openai",
      model: "gpt-6.2-sol",
      fallbackProvider: null,
      fallbackModel: null,
      promptVersion: "v1.0.0",
      useBatchApi: false,
      enabled: true,
      maxCostUsd: 0.20,
    },
    stage6b_template_select: {
      provider: "openai",
      model: "gpt-6.1-terra",
      fallbackProvider: "openai",
      fallbackModel: "gpt-6.2-sol",
      promptVersion: "v1.0.0",
      useBatchApi: false,
      enabled: true,
      maxCostUsd: 0.02,
    },
    stage6c_layout_plan: {
      provider: "openai",
      model: "gpt-6.1-terra",
      fallbackProvider: "openai",
      fallbackModel: "gpt-6.2-sol",
      promptVersion: "v1.0.0",
      useBatchApi: false,
      enabled: true,
      maxCostUsd: 0.05,
    },
    stage6e_visual_qa: {
      provider: "openai",
      model: "gpt-6.2-sol",
      fallbackProvider: "openai",
      fallbackModel: "gpt-6.1-terra",
      promptVersion: "v1.0.0",
      useBatchApi: false,
      enabled: true,
      maxCostUsd: 0.15,
    },
  },
};

export const AI_TASK_LABELS: Record<AiWorkflowTask, { label: string; stage: string; role: string }> = {
  stage2a_screening: {
    label: "2A • Structural & Ethics Screening",
    stage: "Stage 2",
    role: "Full-manuscript checklist extraction (1M context)",
  },
  stage2e_embeddings: {
    label: "2E / 3B • Citation & Reviewer Embeddings",
    stage: "Stage 2–3",
    role: "1536-dim pgvector semantic similarity",
  },
  stage2f_synthesis: {
    label: "2F • Audit Evidence Synthesis",
    stage: "Stage 2",
    role: "Intricate reasoning & non-punitive evidence summary",
  },
  stage3a_profile: {
    label: "3A • Anonymized Expertise Profile",
    stage: "Stage 3",
    role: "Discipline, methods & regional context extraction",
  },
  stage4a_analysis: {
    label: "4A • Reviewer Analytical Map (Shadow/Gated)",
    stage: "Stage 4",
    role: "Rubric-based evidence anchors (never a human substitute)",
  },
  stage4c_synthesis: {
    label: "4C • Multi-Reviewer Synthesis (Shadow/Gated)",
    stage: "Stage 4",
    role: "Deduplicate signed reports while preserving disagreements",
  },
  stage4e_revision_verify: {
    label: "4E • Revision Response Mapping (Shadow/Gated)",
    stage: "Stage 4",
    role: "Map point-by-point responses to diff anchors (advisory)",
  },
  stage6a_copyedit: {
    label: "6A • Final Manuscript Copyedit Proposals",
    stage: "Stage 6",
    role: "Tracked APA 7, grammar, DOI & numeric consistency diffs",
  },
  stage6b_template_select: {
    label: "6B • Historical Template Classification",
    stage: "Stage 6",
    role: "Select approved ACTIVE IJSDS template variant",
  },
  stage6c_layout_plan: {
    label: "6C • Constrained Layout Plan JSON",
    stage: "Stage 6",
    role: "Allowlisted slot & float hints for deterministic renderer",
  },
  stage6e_visual_qa: {
    label: "6E • Rasterized Page Visual QA",
    stage: "Stage 6",
    role: "Multimodal golden-page check (escalates flagged pages)",
  },
};
