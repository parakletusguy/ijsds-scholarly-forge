import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/apiClient";

const Submit = lazy(() => import("./Submit").then((m) => ({ default: m.Submit })));

// Kept in sync with SUBMISSIONS_CLOSED_MESSAGE in IJSDSBackend/src/lib/submissionsWindow.js.
const CLOSED_MESSAGE =
  "IJSDS is not accepting new submissions at this time. Authors with a manuscript already under consideration can continue as normal.";

type Status = { open: boolean; message: string | null };

/**
 * /submit: shows the submission form only while the backend says submissions are open
 * (system setting `submissions_open`). If the check fails, it shows the closed notice;
 * the backend refuses new submissions while closed either way.
 */
export const SubmitGate = () => {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<{ success: boolean; data: Status }>("/api/submissions/status")
      .then((res) => !cancelled && setStatus(res.data))
      .catch(() => !cancelled && setStatus({ open: false, message: CLOSED_MESSAGE }));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!status) {
    return <div className="min-h-[50vh] flex items-center justify-center text-stone-500 text-sm">Loading…</div>;
  }

  if (status.open) {
    return (
      <Suspense fallback={<div className="min-h-[50vh]" />}>
        <Submit />
      </Suspense>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-6 py-20">
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary mb-4">Submissions</p>
      <h1 className="font-headline text-4xl text-stone-900 mb-6">Submissions are closed</h1>
      <p className="text-stone-700 leading-relaxed mb-4">{status.message || CLOSED_MESSAGE}</p>
      <p className="text-stone-700 leading-relaxed mb-10">
        You can follow the progress of a manuscript you have already submitted from your dashboard. For any other
        enquiry, write to{" "}
        <a className="text-primary underline" href="mailto:editor.ijsds@gmail.com">
          editor.ijsds@gmail.com
        </a>
        .
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          to="/dashboard"
          className="bg-primary hover:bg-[#8f3514] text-white px-6 py-3.5 text-[10px] font-bold uppercase tracking-[0.2em] transition-colors"
        >
          Go to dashboard
        </Link>
        <Link
          to="/archive"
          className="border border-stone-300 hover:border-primary text-stone-700 px-6 py-3.5 text-[10px] font-bold uppercase tracking-[0.2em] transition-colors"
        >
          Browse published articles
        </Link>
      </div>
    </div>
  );
};

export default SubmitGate;
