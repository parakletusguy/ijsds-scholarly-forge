import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ShieldCheck,
  AlertTriangle,
  XCircle,
  CheckCircle,
  ExternalLink,
  BookOpen,
  Cpu,
  FileCheck,
  Sparkles,
} from "lucide-react";
import type { AuthorAuditReport } from "@/types/ijsds2";
import { setRecommendationSelected } from "@/lib/ijsds2/api";
import { toast } from "@/hooks/use-toast";

interface AuthorIntegrityReportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  report: AuthorAuditReport | null;
  onProceedToGate2?: () => void;
  onUploadRevision?: () => void;
}

export const AuthorIntegrityReportModal: React.FC<AuthorIntegrityReportModalProps> = ({
  open,
  onOpenChange,
  report,
  onProceedToGate2,
  onUploadRevision,
}) => {
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  if (!report) return null;

  const summary =
    report.decision === "AUDIT_PASSED_PENDING_APC"
      ? "Your manuscript cleared Stage 2. You can now pay Gate 2 (₦25,500 APC) to advance to peer review."
      : report.decision === "AUDIT_REVISION_REQUESTED"
      ? "Stage 2 completed with revisions required. Address the items below and re-upload your manuscript — this does not incur another evaluation fee."
      : report.decision === "AUDIT_REJECTED"
      ? "Stage 2 found issues that prevent this manuscript from proceeding to peer review. A new submission requires a new Gate 1 evaluation fee."
      : "This audit has no final decision yet.";

  const toggleRecommendation = async (id: string, current: boolean) => {
    try {
      await setRecommendationSelected(id, !current);
      setSelected((prev) => ({ ...prev, [id]: !current }));
    } catch (e: unknown) {
      toast({
        title: "Couldn't save your choice",
        description: e instanceof Error ? e.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const isPassed = report.decision === "AUDIT_PASSED_PENDING_APC";
  const isRevision = report.decision === "AUDIT_REVISION_REQUESTED";
  const isRejected = report.decision === "AUDIT_REJECTED";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between gap-4">
            <div>
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <ShieldCheck className="h-6 w-6 text-primary" />
                Stage 2 Research Integrity & Citation Report
              </DialogTitle>
              <DialogDescription>
                Revision #{report.revisionNo} • Evaluated on{" "}
                {report.generatedAt
                  ? new Date(report.generatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
                  : "—"}
              </DialogDescription>
            </div>
            {isPassed && (
              <Badge className="bg-emerald-600 text-white hover:bg-emerald-700 text-xs px-3 py-1">
                <CheckCircle className="h-3.5 w-3.5 mr-1" />
                Audit Cleared
              </Badge>
            )}
            {isRevision && (
              <Badge className="bg-amber-600 text-white hover:bg-amber-700 text-xs px-3 py-1">
                <AlertTriangle className="h-3.5 w-3.5 mr-1" />
                Revision Required
              </Badge>
            )}
            {isRejected && (
              <Badge className="bg-destructive text-white text-xs px-3 py-1">
                <XCircle className="h-3.5 w-3.5 mr-1" />
                Audit Rejected
              </Badge>
            )}
          </div>
        </DialogHeader>

        {/* Summary Banner */}
        <div
          className={`p-4 rounded-lg border text-sm leading-relaxed ${
            isPassed
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-200"
              : isRevision
              ? "bg-amber-500/10 border-amber-500/30 text-amber-950 dark:text-amber-200"
              : "bg-destructive/10 border-destructive/30 text-destructive dark:text-red-300"
          }`}
        >
          <p className="font-medium">{summary}</p>
        </div>

        {/* Actionable Requirements (if any) */}
        {report.requiredActions.length > 0 && (
          <div className="space-y-2 p-4 bg-muted/40 rounded-lg border">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <FileCheck className="h-4 w-4" /> Actionable Revision Items
            </h4>
            <ul className="list-disc list-inside space-y-1 text-sm text-foreground">
              {report.requiredActions.map((action, idx) => (
                <li key={idx}>{action}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Stage 2F Editorial Synthesis & Stage 2A Scope/Anonymization Screening */}
        {(report.aiSynthesis || report.aiScreening) && (
          <div className="border rounded-lg p-4 space-y-3 bg-[#fdf9f5]/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-primary" /> Editorial Screening &amp; Guidance Summary
              </h4>
              {report.aiScreening && (
                <Badge variant="outline" className="text-xs">
                  {report.aiScreening.inScope ? "Within IJSDS Scope" : "Scope Check Needed"} ·{" "}
                  {report.aiScreening.articleType.replace(/_/g, " ")}
                </Badge>
              )}
            </div>
            {report.aiSynthesis?.executiveSummary && (
              <p className="text-xs text-stone-700 leading-relaxed">{report.aiSynthesis.executiveSummary}</p>
            )}
            {report.aiScreening && report.aiScreening.anonymizationIssues.length > 0 && (
              <div className="p-2.5 rounded border border-amber-300 bg-amber-50 text-xs text-amber-900 space-y-1">
                <p className="font-semibold">Blind-review anonymization flags:</p>
                <ul className="list-disc list-inside space-y-0.5">
                  {report.aiScreening.anonymizationIssues.map((a, i) => (
                    <li key={i}>
                      <span className="font-mono">&ldquo;{a.quotedSpan}&rdquo;</span> — {a.issue}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {report.aiSynthesis && report.aiSynthesis.authorGuidance.length > 0 && (
              <ul className="space-y-1.5 text-xs text-stone-700">
                {report.aiSynthesis.authorGuidance.map((g, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Badge variant="secondary" className="text-[10px] uppercase shrink-0">
                      {g.priority}
                    </Badge>
                    <span>
                      <strong className="text-stone-900">{g.category}:</strong> {g.guidance}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {report.aiSynthesis?.editorNotes && (
              <div className="pt-2 border-t border-stone-200 text-xs text-stone-600">
                <strong className="text-stone-800">Editor-only note:</strong> {report.aiSynthesis.editorNotes}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Plagiarism Section */}
          <div className="border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold flex items-center gap-1.5">
                <BookOpen className="h-4 w-4 text-primary" /> Plagiarism & Similarity
              </h4>
              <Badge variant="outline" className="font-mono text-xs">
                Similarity risk: {report.plagiarism.risk ?? "n/a"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Provider: {report.plagiarism.provider ?? "n/a"} ({report.plagiarism.exclusions})
            </p>
            {report.plagiarism.matches.length > 0 ? (
              <div className="space-y-2 pt-1">
                {report.plagiarism.matches.map((m, idx) => (
                  <div key={idx} className="bg-muted/50 p-2.5 rounded text-xs border space-y-1">
                    <div className="flex justify-between font-medium">
                      <span>{m.source_title}</span>
                      <span className="text-primary">{m.similarity_pct}%</span>
                    </div>
                    <p className="italic text-muted-foreground">{m.matched_snippet}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground italic">No substantial overlapping source passages detected.</p>
            )}
          </div>

          {/* AI-Authorship Section */}
          {report.aiAuthorship.mode === "declaration" ? (
            <div className="border rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold flex items-center gap-1.5">
                  <Cpu className="h-4 w-4 text-primary" /> AI-Use Disclosure
                </h4>
                <Badge
                  variant="outline"
                  className={`text-xs ${report.aiAuthorship.hasDisclosure ? "border-emerald-500 text-emerald-700 dark:text-emerald-300" : "border-amber-500 text-amber-700 dark:text-amber-300"}`}
                >
                  {report.aiAuthorship.hasDisclosure ? "Statement found" : "Statement missing"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground leading-normal">{report.aiAuthorship.disclaimer}</p>
              {!report.aiAuthorship.hasDisclosure && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  Add a short statement saying whether generative AI tools were used in preparing the manuscript and how, or that none were used.
                </p>
              )}
            </div>
          ) : (
          <div className="border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold flex items-center gap-1.5">
                <Cpu className="h-4 w-4 text-primary" /> AI Authorship Risk Signal
              </h4>
              <Badge variant="outline" className="font-mono text-xs">
                Risk Band: {report.aiAuthorship.riskBand ?? "n/a"}
                {typeof report.aiAuthorship.score === "number" ? ` (${(report.aiAuthorship.score * 100).toFixed(0)}%)` : ""}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground leading-normal">
              {report.aiAuthorship.provider ? `${report.aiAuthorship.provider} ${report.aiAuthorship.modelVersion ?? ""} — ` : ""}
              {report.aiAuthorship.disclaimer}
            </p>
            {report.aiAuthorship.flaggedSegments.length > 0 ? (
              <div className="space-y-2 pt-1">
                {report.aiAuthorship.flaggedSegments.map((s, idx) => (
                  <div key={idx} className="bg-muted/50 p-2.5 rounded text-xs border space-y-1">
                    <div className="flex justify-between font-medium text-amber-700 dark:text-amber-400">
                      <span>Segment #{s.segment_index}: {s.label}</span>
                      <span>Confidence: {(s.confidence * 100).toFixed(0)}%</span>
                    </div>
                    <p className="italic text-muted-foreground">{s.text_snippet}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground italic">No formulaic or repetitive machine cadence flagged.</p>
            )}
          </div>
          )}
        </div>

        {report.orphanedMarkers.length > 0 && (
          <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs">
            <span className="font-semibold">In-text citations with no bibliography entry:</span>{" "}
            <span className="font-mono">{report.orphanedMarkers.join(", ")}</span>
          </div>
        )}

        {/* Citation Validation Ledger */}
        <div className="border rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold flex items-center gap-1.5">
              <FileCheck className="h-4 w-4 text-primary" /> Citation Validation Ledger
            </h4>
            <span className="text-xs text-muted-foreground">
              {report.citationLedger.length} References Analyzed
            </span>
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {report.citationLedger.map((c, idx) => (
              <div key={c.id} className="bg-muted/30 p-2.5 rounded border text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">[{c.bibliographyIndex ?? idx + 1}] Reference</span>
                  <Badge
                    variant="outline"
                    className={`text-[10px] shrink-0 ${
                      c.resolutionStatus === "VALIDATED"
                        ? "border-emerald-500 text-emerald-700 dark:text-emerald-300"
                        : c.resolutionStatus === "PARTIAL_MATCH"
                        ? "border-amber-500 text-amber-700 dark:text-amber-300"
                        : "border-destructive text-destructive"
                    }`}
                  >
                    {c.resolutionStatus}
                  </Badge>
                </div>
                <p className="text-muted-foreground line-clamp-1">{c.rawReference}</p>
                {c.resolvedDoi && (
                  <a
                    href={`https://doi.org/${c.resolvedDoi}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                  >
                    DOI: {c.resolvedDoi} <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
                {c.warnings.length > 0 && (
                  <div className="text-[11px] text-amber-700 dark:text-amber-400 font-mono">
                    ⚠️ {c.warnings.join(" • ")}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Related Literature Recommendations */}
        {report.relatedRecommendations.length > 0 && (
          <div className="border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-primary" /> Recommended Related Works (Citation Graph)
              </h4>
              <span className="text-[11px] text-muted-foreground">{report.disclaimer}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {report.relatedRecommendations.map((rec) => (
                <div key={rec.id} className="p-2.5 rounded border bg-card text-xs space-y-1">
                  <div className="flex justify-between items-start gap-2">
                    <p className="font-medium text-foreground">{rec.title}</p>
                    <Badge variant="secondary" className="text-[10px] shrink-0">
                      {(rec.relevanceScore * 100).toFixed(0)}% Match
                    </Badge>
                  </div>
                  {rec.year && <p className="text-[11px] text-muted-foreground">Published: {rec.year}</p>}
                  {rec.reason && <p className="text-[11px] italic text-muted-foreground">{rec.reason}</p>}
                  {(rec.doi || rec.externalWorkId) && (
                    <a
                      href={rec.doi ? `https://doi.org/${rec.doi}` : rec.externalWorkId!}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                    >
                      {rec.doi ? `DOI: ${rec.doi}` : "View on OpenAlex"} <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleRecommendation(rec.id, selected[rec.id] ?? !!rec.selected)}
                      className="text-[11px] underline text-muted-foreground hover:text-foreground"
                    >
                      {(selected[rec.id] ?? !!rec.selected) ? "Marked as useful ✓" : "Mark as useful"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer actions */}
        <div className="flex items-center justify-between pt-3 border-t">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Close Report
          </Button>

          {isPassed && onProceedToGate2 && (
            <Button onClick={onProceedToGate2} className="bg-primary text-white font-semibold">
              Proceed to Gate 2 Payment (₦25,500 APC)
            </Button>
          )}

          {isRevision && onUploadRevision && (
            <Button onClick={onUploadRevision} className="bg-amber-600 hover:bg-amber-700 text-white font-semibold">
              Re-upload Revised Manuscript (Free)
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
