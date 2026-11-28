import { useEffect, useState } from "react";
import { api } from "@/lib/apiClient";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  RefreshCw,
  Mail,
  FileCheck2,
} from "lucide-react";

interface EditorialConformance {
  check: string;
  status: "pass" | "warn" | "fail";
  note: string;
}

interface EditorialFinding {
  findingType: string;
  severity: "blocker" | "serious" | "minor";
  title: string;
  description: string;
  evidenceExcerpt: string;
  recommendedAction: string;
}

interface AiEditorialReviewRecord {
  runId: string;
  submissionId: string;
  provider: string;
  model: string;
  costUsd: number;
  createdAt: string;
  review: {
    verdict: "READY_TO_PUBLISH" | "PUBLISH_AS_IS" | "REVISIONS_RECOMMENDED" | "EDITOR_DECISION_NEEDED";
    summary: string;
    conformance: EditorialConformance[];
    findings: EditorialFinding[];
    missingItems: string[];
    authorEmailDraft: {
      subject: string;
      body: string;
    };
  };
}

const VERDICT_META: Record<string, { label: string; cls: string }> = {
  READY_TO_PUBLISH: {
    label: "Ready to Publish",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  PUBLISH_AS_IS: {
    label: "Publish As-Is (Missing Author Items)",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
  },
  REVISIONS_RECOMMENDED: {
    label: "Revisions Recommended",
    cls: "bg-orange-50 text-orange-800 border-orange-200",
  },
  EDITOR_DECISION_NEEDED: {
    label: "Editor Decision Needed",
    cls: "bg-rose-50 text-rose-800 border-rose-200",
  },
};

export const AiEditorialReviewPanel = ({ submissionId }: { submissionId: string }) => {
  const { toast } = useToast();
  const [record, setRecord] = useState<AiEditorialReviewRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get<{ success: boolean; data: AiEditorialReviewRecord | null }>(
        `/api/ijsds2/submissions/${submissionId}/ai-editorial-review`,
      )
      .then((res) => {
        if (active) setRecord(res.data ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [submissionId]);

  const handleRun = async () => {
    setRunning(true);
    try {
      const res = await api.post<{ success: boolean; data: AiEditorialReviewRecord }>(
        `/api/ijsds2/submissions/${submissionId}/ai-editorial-review`,
        {},
      );
      setRecord(res.data);
      toast({
        title: "AI Editorial Review complete",
        description: `Verdict: ${VERDICT_META[res.data.review.verdict]?.label ?? res.data.review.verdict}`,
      });
    } catch (err) {
      toast({
        title: "Could not run AI Editorial Review",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setRunning(false);
    }
  };

  const copyEmailDraft = async () => {
    if (!record?.review?.authorEmailDraft) return;
    const { subject, body } = record.review.authorEmailDraft;
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
      toast({ title: "Author email draft copied" });
    } catch {
      toast({ title: "Copy failed", variant: "destructive" });
    }
  };

  const verdict = record?.review?.verdict ? VERDICT_META[record.review.verdict] : null;

  return (
    <section className="bg-white border border-stone-200 p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-primary mb-1">
            <Sparkles size={12} /> Editor-Only · Alongside Human Peer Review
          </div>
          <h3 className="font-headline text-lg text-stone-900">
            AI-Assisted Editorial Peer Review
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Evidence-backed review following the IJSDS Editorial Production Guide (methodology, statistics, citations, declarations &amp; draft author email).
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          disabled={running || loading}
          onClick={handleRun}
          className="rounded-none bg-primary hover:bg-[#7a2d11] text-white text-[10px] font-bold uppercase tracking-widest gap-1.5 shrink-0"
        >
          {running ? (
            <>
              <RefreshCw size={12} className="animate-spin" /> Reviewing…
            </>
          ) : (
            <>
              <Sparkles size={12} /> {record ? "Re-run AI Review" : "Run AI Editorial Review"}
            </>
          )}
        </Button>
      </div>

      {loading ? (
        <p className="text-xs text-stone-400">Checking saved AI editorial review…</p>
      ) : !record?.review ? (
        <div className="p-4 bg-stone-50 border border-stone-200 text-xs text-stone-600">
          No AI editorial review has been run for this submission yet. Click{" "}
          <strong>Run AI Editorial Review</strong> to generate a structured conformance report,
          evidence-backed findings, and a draft author email.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Verdict & Summary */}
          <div className="p-4 bg-stone-50 border border-stone-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {verdict && (
                <span className={`text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 border ${verdict.cls}`}>
                  {verdict.label}
                </span>
              )}
              <span className="text-[11px] font-mono text-stone-400">
                {record.provider}/{record.model} · {new Date(record.createdAt).toLocaleDateString()}
              </span>
            </div>
            <p className="text-sm text-stone-800 leading-relaxed">{record.review.summary}</p>
          </div>

          {/* Conformance Checklist */}
          {record.review.conformance?.length > 0 && (
            <div>
              <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400 mb-2.5 flex items-center gap-1.5">
                <FileCheck2 size={12} className="text-primary" /> Editorial Conformance Checks
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {record.review.conformance.map((c, i) => (
                  <div key={i} className="p-3 border border-stone-200 bg-white flex items-start gap-2.5">
                    {c.status === "pass" ? (
                      <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                    ) : c.status === "warn" ? (
                      <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle size={15} className="text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900">{c.check}</p>
                      <p className="text-[11px] text-stone-600 mt-0.5">{c.note}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Evidence-Backed Findings */}
          {record.review.findings?.length > 0 && (
            <div>
              <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400 mb-2.5">
                Evidence-Backed Findings ({record.review.findings.length})
              </h4>
              <div className="space-y-2.5">
                {record.review.findings.map((f, i) => (
                  <div key={i} className="p-3.5 border border-stone-200 bg-white space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px] uppercase">
                        {f.findingType}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[10px] uppercase ${
                          f.severity === "blocker"
                            ? "border-rose-300 text-rose-700 bg-rose-50"
                            : f.severity === "serious"
                              ? "border-amber-300 text-amber-800 bg-amber-50"
                              : "border-stone-200 text-stone-600"
                        }`}
                      >
                        {f.severity}
                      </Badge>
                      <span className="font-semibold text-stone-900">{f.title}</span>
                    </div>
                    <p className="text-stone-700 leading-relaxed">{f.description}</p>
                    {f.evidenceExcerpt && (
                      <p className="text-[11px] italic text-stone-500 border-l-2 border-stone-300 pl-2.5">
                        &ldquo;{f.evidenceExcerpt}&rdquo;
                      </p>
                    )}
                    <p className="text-[11px] text-stone-700">
                      <strong className="text-stone-900">Action:</strong> {f.recommendedAction}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Missing Author-Only Items */}
          {record.review.missingItems?.length > 0 && (
            <div className="p-4 bg-amber-50/70 border border-amber-200">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-800 mb-1.5">
                Going Out With (Author-Only Missing Items)
              </p>
              <ul className="list-disc pl-4 space-y-1 text-xs text-stone-700">
                {record.review.missingItems.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Draft Author Email (Never Auto-Sent) */}
          {record.review.authorEmailDraft && (
            <div className="p-4 bg-stone-50 border border-stone-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500 flex items-center gap-1.5">
                  <Mail size={12} className="text-primary" /> Draft Author Email (Not Sent Automatically)
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={copyEmailDraft}
                  className="h-7 text-[10px] uppercase tracking-widest gap-1 rounded-none"
                >
                  <Copy size={11} /> Copy Draft
                </Button>
              </div>
              <p className="text-xs font-semibold text-stone-900">
                Subject: {record.review.authorEmailDraft.subject}
              </p>
              <pre className="whitespace-pre-wrap font-sans text-xs text-stone-700 bg-white border border-stone-200 p-3 leading-relaxed">
                {record.review.authorEmailDraft.body}
              </pre>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
