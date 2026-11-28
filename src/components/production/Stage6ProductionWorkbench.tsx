import { useCallback, useEffect, useMemo, useState } from "react";
import type { Article } from "@/lib/articleService";
import {
  decideCopyeditProposal,
  getLatestCopyeditRun,
  getLatestProductionRun,
  getPublicationTemplates,
  lockApprovedCopyedit,
  startProductionRun,
  submitProductionApproval,
  triggerCopyeditRun,
} from "@/lib/ijsds2/api";
import { productionSubstateLabel } from "@/lib/ijsds2/labels";
import { evaluatePublicationReadiness } from "@/lib/ijsds2/publicationReadiness";
import type {
  CopyeditProposalStatus,
  CopyeditRunSummary,
  ProductionRun,
  PublicationTemplate,
} from "@/types/ijsds2";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileCheck2,
  FileCode2,
  FileText,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";

export type ProductionTabKey = "stage6" | "editing" | "authors" | "issues" | "doi" | "doaj";

interface Stage6ProductionWorkbenchProps {
  article: Article;
  onUpdate: () => void;
  onNavigateTab?: (tab: ProductionTabKey) => void;
}

const shortHash = (hash: string | null | undefined): string =>
  hash ? `${hash.slice(0, 10)}…${hash.slice(-6)}` : "—";

/**
 * Stage 6 AI-Powered Final Edit, Publication Scaffolding, Deterministic Typesetting
 * and Dual QA (D02 content preservation + D03 visual QA) Workbench (PRD v2.4.2-PROD).
 *
 * Deterministic readiness checks and citation/masthead scaffolding always run locally
 * from verified records; backend AI/typesetting endpoints degrade gracefully if not
 * yet deployed on the server.
 */
export const Stage6ProductionWorkbench = ({
  article,
  onUpdate,
  onNavigateTab,
}: Stage6ProductionWorkbenchProps) => {
  const { toast } = useToast();

  const [templates, setTemplates] = useState<PublicationTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [copyeditRun, setCopyeditRun] = useState<CopyeditRunSummary | null>(null);
  const [productionRun, setProductionRun] = useState<ProductionRun | null>(null);
  const [backendAvailable, setBackendAvailable] = useState<boolean>(true);
  const [loadingStage6, setLoadingStage6] = useState<boolean>(true);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [approvalRole, setApprovalRole] = useState<"designer" | "editor" | "author">("editor");
  const [approvalReason, setApprovalReason] = useState<string>("");

  const readiness = useMemo(() => evaluatePublicationReadiness(article), [article]);

  const loadStage6State = useCallback(async () => {
    setLoadingStage6(true);
    try {
      const [tpls, copyedit, run] = await Promise.all([
        getPublicationTemplates("ACTIVE"),
        getLatestCopyeditRun(article.id),
        getLatestProductionRun(article.id),
      ]);
      setTemplates(tpls);
      setSelectedTemplateId((prev) =>
        prev && tpls.some((t) => t.id === prev) ? prev : tpls[0]?.id ?? "",
      );
      setCopyeditRun(copyedit);
      setProductionRun(run);
      setBackendAvailable(true);
    } catch {
      // Backend Stage 6 endpoints may not be deployed yet — keep deterministic scaffolding usable.
      setBackendAvailable(false);
    } finally {
      setLoadingStage6(false);
    }
  }, [article.id]);

  useEffect(() => {
    setCopyeditRun(null);
    setProductionRun(null);
    setApprovalReason("");
    loadStage6State();
  }, [loadStage6State]);

  // Auto-poll while a queued Stage 6A copyedit job is running in the background
  useEffect(() => {
    if (copyeditRun?.status !== "RUNNING") return;
    const timer = setInterval(async () => {
      try {
        const latest = await getLatestCopyeditRun(article.id);
        if (latest) {
          setCopyeditRun(latest);
          if (latest.status === "COMPLETED") {
            toast({
              title: "AI copyedit pass complete",
              description: `${latest.proposals.length} anchored proposal(s) ready for review.`,
            });
          } else if (latest.status === "FAILED") {
            toast({
              title: "AI copyedit failed",
              description: "The background copyedit job failed. You can retry.",
              variant: "destructive",
            });
          }
        }
      } catch {
        // ignore transient poll errors
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [copyeditRun?.status, article.id, toast]);

  const copyCitation = async () => {
    try {
      await navigator.clipboard.writeText(readiness.scaffolding.apa7Citation);
      toast({ title: "APA 7th citation copied" });
    } catch {
      toast({ title: "Copy failed", description: "Copy manually from the citation box.", variant: "destructive" });
    }
  };

  const handleRunCopyedit = async () => {
    setBusyAction("copyedit");
    try {
      const res = await triggerCopyeditRun(article.id);
      setCopyeditRun(res);
      toast({
        title: "Copyedit proposals ready",
        description: `${res.proposals.length} reviewable editorial suggestion(s) generated via ${res.provider} (${res.model}).`,
      });
    } catch (err) {
      toast({
        title: "Could not run AI copyedit",
        description: err instanceof Error ? err.message : "Stage 6 copyedit endpoint unavailable.",
        variant: "destructive",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleProposalDecision = async (
    proposalId: string,
    status: Exclude<CopyeditProposalStatus, "pending">,
  ) => {
    setBusyAction(`proposal:${proposalId}`);
    try {
      await decideCopyeditProposal(article.id, proposalId, status);
      setCopyeditRun((prev) =>
        prev
          ? {
              ...prev,
              proposals: prev.proposals.map((p) => (p.id === proposalId ? { ...p, status } : p)),
            }
          : prev,
      );
    } catch (err) {
      toast({
        title: "Could not update proposal",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleAcceptAllPending = async () => {
    if (!copyeditRun || copyeditRun.status === "LOCKED") return;
    const pending = copyeditRun.proposals.filter((p) => p.status === "pending");
    if (pending.length === 0) return;
    setBusyAction("accept-all");
    try {
      await Promise.all(
        pending.map((p) => decideCopyeditProposal(article.id, p.id, "accepted")),
      );
      setCopyeditRun((prev) =>
        prev
          ? {
              ...prev,
              proposals: prev.proposals.map((p) =>
                p.status === "pending" ? { ...p, status: "accepted" } : p,
              ),
            }
          : prev,
      );
      toast({
        title: `Accepted ${pending.length} proposal(s)`,
        description: "All pending copyedit suggestions have been accepted. You can now lock the copyedit.",
      });
    } catch (err) {
      toast({
        title: "Could not accept all proposals",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleLockCopyedit = async () => {
    setBusyAction("lock");
    try {
      const res = await lockApprovedCopyedit(article.id);
      toast({
        title: "Approved copyedit locked",
        description: `Sealed hash ${shortHash(res.approvedCopyeditHash)}. Ready for deterministic typesetting.`,
      });
      await loadStage6State();
    } catch (err) {
      toast({
        title: "Could not lock copyedit",
        description: err instanceof Error ? err.message : "Resolve blocking proposals first.",
        variant: "destructive",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartTypesetting = async () => {
    setBusyAction("render");
    try {
      const run = await startProductionRun(article.id, selectedTemplateId || undefined);
      setProductionRun(run);
      toast({
        title: "Stage 6 typesetting queued",
        description: `Run #${run.runNo}: ${productionSubstateLabel(run.substate)}`,
      });
    } catch (err) {
      toast({
        title: "Could not start typesetting",
        description: err instanceof Error ? err.message : "Check template and locked copyedit status.",
        variant: "destructive",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleApproval = async (decision: "APPROVED" | "REJECTED") => {
    if (!productionRun) return;
    const proofArtefact =
      productionRun.artefacts.find((a) => a.type === "FINAL_PDF") ??
      productionRun.artefacts.find((a) => a.type === "PROOF_PDF");
    if (!proofArtefact) {
      toast({
        title: "No proof PDF artefact",
        description: "Run deterministic typesetting before recording approval.",
        variant: "destructive",
      });
      return;
    }
    setBusyAction(`approve:${decision}`);
    try {
      await submitProductionApproval(productionRun.id, {
        role: approvalRole,
        decision,
        reason: approvalReason.trim(),
        artefactSha256: proofArtefact.sha256,
      });
      toast({
        title: decision === "APPROVED" ? "Proof sign-off recorded" : "Proof returned for repair",
        description: `Recorded against hash ${shortHash(proofArtefact.sha256)}.`,
      });
      setApprovalReason("");
      await loadStage6State();
      onUpdate();
    } catch (err) {
      toast({
        title: "Could not record approval",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const pendingBlockers =
    copyeditRun?.proposals.filter((p) => p.severity === "blocker" && p.status === "pending").length ?? 0;

  return (
    <div className="space-y-6">
      {!backendAvailable && !loadingStage6 && (
        <div
          role="status"
          className="border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1"
        >
          <p className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            Stage 6 backend orchestration endpoints are not active on this server yet
          </p>
          <p className="text-amber-800 leading-relaxed">
            Deterministic publication-readiness checks and verified scaffolding below are live right now.
            Once the backend exposes <code className="font-mono">/api/ijsds2/production/*</code> and{" "}
            <code className="font-mono">/api/ijsds2/templates</code>, AI copyediting proposals, Typst/HTML-PDF
            rendering, D02/D03 QA, and cryptographic proof sign-off activate automatically.
          </p>
        </div>
      )}

      {/* ── 1. Deterministic Publication Readiness & Verified Scaffolding ──────────── */}
      <Card className="border-stone-200 bg-[#fdf9f5]/40">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="font-headline text-xl flex items-center gap-2 text-stone-900">
                <ShieldCheck className="h-5 w-5 text-primary" />
                1. Publication Readiness &amp; Verified Scaffolding
              </CardTitle>
              <CardDescription className="mt-1">
                Every journal element added to make this paper publication-ready is assembled deterministically
                from verified records—never fabricated by AI.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className={
                  readiness.readyForRelease
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-amber-300 bg-amber-50 text-amber-800"
                }
              >
                {readiness.readyForRelease
                  ? "All publication metadata complete"
                  : `${readiness.blockerCount} blocker(s) · ${readiness.warningCount} warning(s)`}
              </Badge>
              <Button
                variant="outline"
                size="sm"
                onClick={loadStage6State}
                disabled={loadingStage6}
                className="h-8 gap-1.5 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingStage6 ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Checklist */}
          <div className="divide-y divide-stone-200 border border-stone-200 bg-white">
            {readiness.items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  {item.severity === "pass" && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                  )}
                  {item.severity === "warning" && (
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  {item.severity === "blocker" && (
                    <XCircle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-900">{item.label}</p>
                    <p className="text-stone-600 mt-0.5 leading-relaxed">{item.detail}</p>
                  </div>
                </div>
                {item.severity !== "pass" && item.fixTab && onNavigateTab && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onNavigateTab(item.fixTab!)}
                    className="h-7 text-[11px] shrink-0"
                  >
                    Fix in tab
                  </Button>
                )}
              </div>
            ))}
          </div>

          {/* Verified Journal Masthead & APA 7th Citation Block */}
          <div className="border border-stone-200 bg-white p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2">
              <span className="font-bold uppercase tracking-wider text-[10px] text-primary">
                Auto-Assembled Publication Header &amp; Legal Block (Injected into PDF &amp; JATS)
              </span>
              <span className="font-mono text-[11px] text-stone-500">
                ISSN {readiness.scaffolding.issnPrint} · eISSN {readiness.scaffolding.issnOnline}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-stone-700">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold">
                  Issue &amp; Pagination
                </p>
                <p className="font-medium mt-0.5">
                  {readiness.scaffolding.volume && readiness.scaffolding.issue
                    ? `Vol. ${readiness.scaffolding.volume}, Issue ${readiness.scaffolding.issue}${
                        readiness.scaffolding.pageRange ? `, pp. ${readiness.scaffolding.pageRange}` : ""
                      }`
                    : "Unassigned"}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold">
                  Crossref DOI
                </p>
                <p className="font-mono mt-0.5 break-all">
                  {readiness.scaffolding.doiUrl ?? "Pending registration"}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold">
                  Open Access &amp; Rights
                </p>
                <p className="mt-0.5">CC BY 4.0 · Authors retain copyright</p>
              </div>
            </div>

            <div className="bg-stone-50 border border-stone-200 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                  Canonical APA 7th Citation
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={copyCitation}
                  className="h-6 px-2 text-[11px] gap-1"
                >
                  <Copy className="h-3 w-3" /> Copy
                </Button>
              </div>
              <p className="text-stone-800 leading-relaxed select-all">
                {readiness.scaffolding.apa7Citation}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── 2. AI Final-Edit Copyediting Proposals (6A) ──────────────────────────── */}
      <Card className="border-stone-200">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="font-headline text-xl flex items-center gap-2 text-stone-900">
                <Sparkles className="h-5 w-5 text-primary" />
                2. AI Final-Edit Copyediting Workbench (6A)
              </CardTitle>
              <CardDescription className="mt-1">
                Generates tracked diffs for grammar, APA 7th formatting, verified DOI enrichment, and
                table-to-text numeric checks. Never silently rewrites scholarly claims.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!backendAvailable || !readiness.readyForTypesetting || busyAction !== null}
                onClick={handleRunCopyedit}
                className="gap-1.5 text-xs"
              >
                <Play className="h-3.5 w-3.5" />
                {busyAction === "copyedit" ? "Analyzing manuscript…" : "Run AI Copyedit Pass"}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={
                  !backendAvailable ||
                  !copyeditRun ||
                  copyeditRun.status === "LOCKED" ||
                  pendingBlockers > 0 ||
                  busyAction !== null
                }
                onClick={handleLockCopyedit}
                className="gap-1.5 text-xs"
              >
                <Lock className="h-3.5 w-3.5" />
                {copyeditRun?.status === "LOCKED" ? "Copyedit Locked" : "Lock Approved Copyedit"}
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {copyeditRun ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-stone-50 border border-stone-200 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {copyeditRun.provider} / {copyeditRun.model}
                  </Badge>
                  <span className="text-stone-500">Prompt {copyeditRun.promptVersion}</span>
                  {copyeditRun.approvedCopyeditHash && (
                    <span className="font-mono text-emerald-700">
                      Locked hash: {shortHash(copyeditRun.approvedCopyeditHash)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-stone-600">
                    {copyeditRun.proposals.filter((p) => p.status === "accepted").length} accepted ·{" "}
                    {copyeditRun.proposals.filter((p) => p.status === "pending").length} pending
                  </span>
                  {copyeditRun.status !== "LOCKED" &&
                    copyeditRun.proposals.some((p) => p.status === "pending") && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyAction !== null}
                        onClick={handleAcceptAllPending}
                        className="h-7 px-2.5 text-[11px] gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {busyAction === "accept-all"
                          ? "Accepting…"
                          : `Accept All (${copyeditRun.proposals.filter((p) => p.status === "pending").length})`}
                      </Button>
                    )}
                </div>
              </div>

              {copyeditRun.status === "RUNNING" ? (
                <div className="flex items-center gap-3 p-4 bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <RefreshCw className="h-4 w-4 animate-spin text-amber-700 shrink-0" />
                  <div>
                    <p className="font-semibold">AI copyedit job is running in the background…</p>
                    <p className="text-amber-700 mt-0.5">
                      This panel refreshes automatically every 4 seconds once proposals are ready.
                    </p>
                  </div>
                </div>
              ) : copyeditRun.status === "FAILED" ? (
                <p className="text-xs text-rose-700 py-4 text-center">
                  The last copyedit job failed. Click &ldquo;Run AI Copyedit Pass&rdquo; to retry.
                </p>
              ) : copyeditRun.proposals.length === 0 ? (
                <p className="text-xs text-stone-500 py-4 text-center">
                  No copyediting changes proposed for this manuscript version.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {copyeditRun.proposals.map((p) => (
                    <div
                      key={p.id}
                      className="border border-stone-200 bg-white p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary" className="text-[10px] uppercase">
                            {p.category.replace(/_/g, " ")}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={
                              p.severity === "blocker"
                                ? "border-rose-300 text-rose-800 bg-rose-50 text-[10px]"
                                : "text-[10px]"
                            }
                          >
                            {p.severity}
                          </Badge>
                          <span className="font-mono text-[11px] text-stone-500">
                            {p.section} · #{p.blockId}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {p.status === "pending" ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyAction !== null || copyeditRun.status === "LOCKED"}
                                onClick={() => handleProposalDecision(p.id, "accepted")}
                                className="h-7 px-2 text-[11px] text-emerald-700 border-emerald-200 hover:bg-emerald-50 gap-1"
                              >
                                <Check className="h-3 w-3" /> Accept
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyAction !== null || copyeditRun.status === "LOCKED"}
                                onClick={() => handleProposalDecision(p.id, "rejected")}
                                className="h-7 px-2 text-[11px] text-stone-600 gap-1"
                              >
                                <X className="h-3 w-3" /> Reject
                              </Button>
                            </>
                          ) : (
                            <Badge
                              variant="outline"
                              className={
                                p.status === "accepted"
                                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 text-[10px]"
                                  : "text-stone-500 text-[10px]"
                              }
                            >
                              {p.status}
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <div className="bg-rose-50/60 border border-rose-100 p-2">
                          <p className="text-[10px] font-semibold uppercase text-rose-700 mb-1">
                            Original
                          </p>
                          <p className="text-stone-800 line-through decoration-rose-400/70">
                            {p.originalQuote}
                          </p>
                        </div>
                        <div className="bg-emerald-50/60 border border-emerald-100 p-2">
                          <p className="text-[10px] font-semibold uppercase text-emerald-700 mb-1">
                            Proposed
                          </p>
                          <p className="text-stone-900">{p.proposedText}</p>
                        </div>
                      </div>

                      <p className="text-stone-600">
                        <span className="font-semibold text-stone-700">Rationale:</span> {p.rationale}
                        {p.verifiedSourceDoi && (
                          <span className="ml-2 font-mono text-primary">
                            Verified DOI: {p.verifiedSourceDoi}
                          </span>
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-xs text-stone-500 py-3">
              No AI copyedit run recorded yet for this article. Run an AI copyedit pass to generate
              tracked grammar, APA 7th, DOI enrichment, and consistency proposals.
            </p>
          )}
        </CardContent>
      </Card>

      {/* ── 3. Deterministic Typesetting & Dual QA (6B–6E) ───────────────────────── */}
      <Card className="border-stone-200">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="font-headline text-xl flex items-center gap-2 text-stone-900">
                <FileCheck2 className="h-5 w-5 text-primary" />
                3. Deterministic Typesetting &amp; Dual QA (6B–6E)
              </CardTitle>
              <CardDescription className="mt-1">
                Renders searchable Publication PDF + JATS XML from an approved IJSDS archive template,
                then runs deterministic D02 content-preservation diff and D03 multimodal visual QA.
              </CardDescription>
            </div>
            {productionRun && (
              <Badge variant="outline" className="font-mono text-[11px]">
                Run #{productionRun.runNo} · {productionSubstateLabel(productionRun.substate)}
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[220px]">
              <label className="text-[11px] font-semibold text-stone-600 block mb-1">
                Approved IJSDS Template Variant
              </label>
              <Select
                value={selectedTemplateId}
                onValueChange={setSelectedTemplateId}
                disabled={!backendAvailable || templates.length === 0}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue
                    placeholder={
                      templates.length === 0
                        ? "No ACTIVE archive templates registered yet"
                        : "Select approved template"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.id} className="text-xs">
                      {t.variant} · v{t.version} ({t.rendererVersion})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              size="sm"
              disabled={
                !backendAvailable ||
                !readiness.readyForTypesetting ||
                copyeditRun?.status !== "LOCKED" ||
                busyAction !== null
              }
              onClick={handleStartTypesetting}
              className="h-9 gap-1.5 text-xs"
            >
              <Play className="h-3.5 w-3.5" />
              {busyAction === "render" ? "Rendering proof…" : "Generate Proof PDF & JATS"}
            </Button>
          </div>

          {productionRun && (
            <div className="space-y-4 pt-2 border-t border-stone-100">
              {/* Artefacts */}
              {productionRun.artefacts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {productionRun.artefacts.map((art) => (
                    <div
                      key={art.id}
                      className="flex items-center justify-between gap-2 border border-stone-200 bg-stone-50 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900 flex items-center gap-1.5">
                          {art.type === "JATS_XML" ? (
                            <FileCode2 className="h-4 w-4 text-primary shrink-0" />
                          ) : (
                            <FileText className="h-4 w-4 text-primary shrink-0" />
                          )}
                          {art.type.replace("_", " ")}
                          {art.pageCount ? ` (${art.pageCount} pp.)` : ""}
                        </p>
                        <p className="font-mono text-[10px] text-stone-500 mt-0.5">
                          SHA-256: {shortHash(art.sha256)}
                        </p>
                      </div>
                      {art.signedUrl && (
                        <Button asChild size="sm" variant="outline" className="h-7 text-[11px] gap-1">
                          <a href={art.signedUrl} target="_blank" rel="noopener noreferrer">
                            <Eye className="h-3 w-3" /> Open
                          </a>
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* D02 + D03 QA Report */}
              {productionRun.qaReport && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="border border-stone-200 p-3.5 space-y-2 bg-white">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-stone-900">
                        D02 • Content Preservation (Deterministic)
                      </span>
                      <Badge
                        variant="outline"
                        className={
                          productionRun.qaReport.contentPreservation.passed
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800 text-[10px]"
                            : "border-rose-300 bg-rose-50 text-rose-800 text-[10px]"
                        }
                      >
                        {productionRun.qaReport.contentPreservation.passed ? "PASSED" : "BLOCKED"}
                      </Badge>
                    </div>
                    <p className="text-stone-600">
                      Canonical text match:{" "}
                      <span className="font-mono font-semibold">
                        {(productionRun.qaReport.contentPreservation.extractedTextMatchRatio * 100).toFixed(2)}%
                      </span>
                    </p>
                    {productionRun.qaReport.contentPreservation.missingNumbers.length > 0 && (
                      <p className="text-rose-700">
                        Missing numbers:{" "}
                        {productionRun.qaReport.contentPreservation.missingNumbers.join(", ")}
                      </p>
                    )}
                    {productionRun.qaReport.contentPreservation.missingReferences.length > 0 && (
                      <p className="text-rose-700">
                        Missing references:{" "}
                        {productionRun.qaReport.contentPreservation.missingReferences.length}
                      </p>
                    )}
                  </div>

                  <div className="border border-stone-200 p-3.5 space-y-2 bg-white">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-stone-900">
                        D03 • Multimodal Visual QA
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {productionRun.qaReport.visualFindings.length} finding(s)
                      </Badge>
                    </div>
                    {productionRun.qaReport.visualFindings.length === 0 ? (
                      <p className="text-emerald-700">
                        No overflow, clipping, collision, or header/folio defects flagged across rasterized pages.
                      </p>
                    ) : (
                      <ul className="space-y-1 text-stone-700">
                        {productionRun.qaReport.visualFindings.map((f, idx) => (
                          <li key={idx}>
                            <span className="font-mono font-semibold">p.{f.page}</span>{" "}
                            <span className={f.severity === "blocker" ? "text-rose-700 font-semibold" : "text-amber-700"}>
                              [{f.category.replace(/_/g, " ")}]
                            </span>{" "}
                            {f.description}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* 4. Signed Proof Approval (6F) */}
              <div className="border-t border-stone-200 pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    4. Cryptographic Proof Sign-Off (6F)
                  </h4>
                  <span className="text-[11px] text-stone-500">
                    Any metadata, pagination, or template edit invalidates prior approvals.
                  </span>
                </div>

                {productionRun.approvals.length > 0 && (
                  <div className="space-y-1.5">
                    {productionRun.approvals.map((a) => (
                      <div
                        key={a.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-stone-50 border border-stone-200 px-3 py-2 text-xs"
                      >
                        <span>
                          <strong className="uppercase">{a.role}</strong> ({a.actorName ?? a.actorId}):{" "}
                          {a.decision} — {a.reason}
                        </span>
                        <span className="font-mono text-[10px] text-stone-500">
                          {shortHash(a.artefactSha256)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <Select
                    value={approvalRole}
                    onValueChange={(v) => setApprovalRole(v as "designer" | "editor" | "author")}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="designer" className="text-xs">Designer sign-off</SelectItem>
                      <SelectItem value="editor" className="text-xs">Editor authorization</SelectItem>
                      <SelectItem value="author" className="text-xs">Author proof check</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="sm:col-span-3">
                    <Textarea
                      rows={2}
                      value={approvalReason}
                      onChange={(e) => setApprovalReason(e.target.value)}
                      placeholder="Optional sign-off note or repair reason (defaults to 'Approved for publication')"
                      className="text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      !backendAvailable ||
                      !productionRun.qaReport?.contentPreservation.passed ||
                      busyAction !== null
                    }
                    onClick={() => handleApproval("APPROVED")}
                    className="gap-1.5 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve &amp; Seal Proof
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!backendAvailable || busyAction !== null}
                    onClick={() => handleApproval("REJECTED")}
                    className="gap-1.5 text-xs text-rose-700 border-rose-200 hover:bg-rose-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject Proof for Repair
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
