import type { Profile, SetupAccountKey } from "@/types/profile";

const FREE_MAIL_RE =
  /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|aol|proton|protonmail|gmx|mail|zoho|yandex)\.[a-z.]+$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ORCID_RE = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;
const GOOGLE_SCHOLAR_RE = /^https?:\/\/scholar\.google\.[a-z.]+\//i;
const RESEARCHGATE_RE = /^https?:\/\/([a-z0-9-]+\.)*researchgate\.net\//i;

export const SETUP_ASSISTANCE_FEE_NAIRA = 5000;
export const SETUP_ASSISTANCE_FEE_KOBO = 500000;

export const isInstitutionalEmail = (email?: string | null): boolean => {
  const val = String(email ?? "").trim();
  return EMAIL_RE.test(val) && !FREE_MAIL_RE.test(val);
};

export const isValidOrcidFormat = (orcid?: string | null): boolean =>
  ORCID_RE.test(String(orcid ?? "").trim());

export const isValidGoogleScholarUrl = (url?: string | null): boolean =>
  GOOGLE_SCHOLAR_RE.test(String(url ?? "").trim());

export const isValidResearchGateUrl = (url?: string | null): boolean =>
  RESEARCHGATE_RE.test(String(url ?? "").trim());

export interface VerificationCriterion {
  key: SetupAccountKey;
  label: string;
  shortLabel: string;
  completed: boolean;
  value?: string | null;
}

export interface ProfileVerificationStatus {
  isVerified: boolean;
  completedCount: number;
  totalCount: number;
  items: VerificationCriterion[];
  missingKeys: SetupAccountKey[];
}

export function getProfileVerificationStatus(
  profile?: Partial<Profile> | null,
): ProfileVerificationStatus {
  const effectiveInstitutionalEmail = isInstitutionalEmail(profile?.institutional_email)
    ? profile?.institutional_email
    : isInstitutionalEmail(profile?.email)
      ? profile?.email
      : null;

  const items: VerificationCriterion[] = [
    {
      key: "institutional_email",
      label: "Institutional Email",
      shortLabel: "Institutional Email",
      completed: Boolean(effectiveInstitutionalEmail),
      value: effectiveInstitutionalEmail,
    },
    {
      key: "orcid",
      label: "ORCID iD",
      shortLabel: "ORCID",
      completed: isValidOrcidFormat(profile?.orcid_id),
      value: profile?.orcid_id ?? null,
    },
    {
      key: "google_scholar",
      label: "Google Scholar Profile",
      shortLabel: "Google Scholar",
      completed: isValidGoogleScholarUrl(profile?.google_scholar_url),
      value: profile?.google_scholar_url ?? null,
    },
    {
      key: "researchgate",
      label: "ResearchGate Profile",
      shortLabel: "ResearchGate",
      completed: isValidResearchGateUrl(profile?.researchgate_url),
      value: profile?.researchgate_url ?? null,
    },
  ];

  const completedCount = items.filter((i) => i.completed).length;
  return {
    isVerified: completedCount === items.length,
    completedCount,
    totalCount: items.length,
    items,
    missingKeys: items.filter((i) => !i.completed).map((i) => i.key),
  };
}
