import { Link } from "react-router-dom";
import { BadgeCheck, ShieldAlert, ArrowRight, Sparkles } from "lucide-react";
import type { Profile } from "@/types/profile";
import { getProfileVerificationStatus } from "@/lib/profileVerification";

export const VerificationBadge = ({
  profile,
  showUnverified = true,
  size = "sm",
}: {
  profile?: Partial<Profile> | null;
  showUnverified?: boolean;
  size?: "sm" | "md";
}) => {
  const { isVerified, completedCount, totalCount } = getProfileVerificationStatus(profile);

  if (isVerified) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-widest border bg-emerald-50 text-emerald-700 border-emerald-200 ${
          size === "md" ? "text-[11px] px-3 py-1" : "text-[10px] px-2.5 py-1"
        }`}
        title="Verified IJSDS Researcher: Institutional email, ORCID, Google Scholar & ResearchGate linked"
      >
        <BadgeCheck size={size === "md" ? 14 : 12} className="text-emerald-600 shrink-0" />
        Verified Researcher
      </span>
    );
  }

  if (!showUnverified) return null;

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-widest border bg-amber-50 text-amber-800 border-amber-200 ${
        size === "md" ? "text-[11px] px-3 py-1" : "text-[10px] px-2.5 py-1"
      }`}
      title={`${completedCount} of ${totalCount} verification profiles linked`}
    >
      <ShieldAlert size={size === "md" ? 14 : 12} className="text-amber-600 shrink-0" />
      Unverified ({completedCount}/{totalCount})
    </span>
  );
};

export const UnverifiedAccountBanner = ({
  profile,
}: {
  profile?: Partial<Profile> | null;
}) => {
  const status = getProfileVerificationStatus(profile);
  if (status.isVerified) return null;

  const missingLabels = status.items
    .filter((i) => !i.completed)
    .map((i) => i.shortLabel)
    .join(", ");

  return (
    <div className="bg-amber-50/90 border border-amber-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-start gap-3.5 min-w-0">
        <div className="w-9 h-9 bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
          <ShieldAlert size={18} />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <p className="text-sm font-semibold text-stone-900">
              Your account is currently unverified
            </p>
            <span className="text-[10px] font-bold uppercase tracking-widest bg-white border border-amber-200 text-amber-800 px-2 py-0.5">
              {status.completedCount} of {status.totalCount} linked
            </span>
          </div>
          <p className="text-xs text-stone-600 leading-relaxed">
            Link your <span className="font-medium text-stone-800">{missingLabels}</span> on your
            profile to earn your <span className="font-medium text-emerald-800">Verified Researcher</span> badge.
          </p>
          <p className="text-[11px] text-stone-500 mt-1.5 flex items-center gap-1.5">
            <Sparkles size={12} className="text-primary shrink-0" />
            Need help setting up your scholarly accounts?{" "}
            <Link
              to="/profile?setup=1"
              className="text-primary font-semibold hover:underline"
            >
              Request guided setup (₦5,000)
            </Link>
          </p>
        </div>
      </div>

      <Link
        to="/profile?verify=1"
        className="inline-flex items-center justify-center gap-2 h-10 px-5 bg-primary hover:bg-[#7a2d11] text-white text-[10px] font-bold uppercase tracking-[0.2em] transition-colors shrink-0"
      >
        Verify Now <ArrowRight size={13} />
      </Link>
    </div>
  );
};
