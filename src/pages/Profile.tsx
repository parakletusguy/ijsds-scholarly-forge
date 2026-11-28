import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useAuth } from "@/hooks/useAuth";
import { getProfile, updateProfile, getMyProfileSetupRequests } from "@/lib/profileService";
import { ReviewerApplicationDialog } from "@/components/reviewer/ReviewerApplicationDialog";
import { ProfileSetupAssistanceDialog } from "@/components/profile/ProfileSetupAssistanceDialog";
import { VerificationBadge } from "@/components/profile/VerificationBadge";
import {
  getProfileVerificationStatus,
  isInstitutionalEmail,
  isValidGoogleScholarUrl,
  isValidOrcidFormat,
  isValidResearchGateUrl,
} from "@/lib/profileVerification";
import { getMyReviewerApplications, type ReviewerApplication } from "@/lib/reviewerApplicationService";
import { Profile as ProfileData, type ProfileSetupRequest } from "@/types/profile";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, ContentSection } from "@/components/layout/PageElements";
import {
  User,
  Building2,
  Save,
  GraduationCap,
  Globe,
  Bell,
  BellOff,
  Clock,
  BadgeCheck,
  Pencil,
  X,
  CheckCircle2,
  Layers,
  BookOpen,
  CalendarDays,
  AlertCircle,
  ShieldAlert,
  Mail,
  ExternalLink,
  Sparkles,
} from "lucide-react";

const LABEL = "text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400";
const CARD = "bg-white border border-stone-200";
const CHIP =
  "inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 border";

function getInitials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function formatDate(iso?: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export const Profile = () => {
  const { user, refreshAuth } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupRequests, setSetupRequests] = useState<ProfileSetupRequest[]>([]);

  const [form, setForm] = useState({
    full_name: "",
    affiliation: "",
    bio: "",
    institutional_email: "",
    orcid_id: "",
    google_scholar_url: "",
    researchgate_url: "",
    email_notifications_enabled: true,
    deadline_reminder_days: 3,
  });

  useEffect(() => {
    if (user) {
      fetchProfile();
      getMyProfileSetupRequests()
        .then(setSetupRequests)
        .catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    if (loading || !profile) return;
    if (searchParams.get("verify") === "1") {
      setEditing(true);
      setTimeout(() => {
        document.getElementById("verification-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
      setSearchParams({}, { replace: true });
    } else if (searchParams.get("setup") === "1") {
      setSetupOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [loading, profile, searchParams, setSearchParams]);

  const fetchProfile = async () => {
    if (!user) return;
    try {
      const data = await getProfile(user.id);
      setProfile(data);
      setForm({
        full_name: data.full_name ?? "",
        affiliation: data.affiliation ?? "",
        bio: data.bio ?? "",
        institutional_email: data.institutional_email ?? "",
        orcid_id: data.orcid_id ?? "",
        google_scholar_url: data.google_scholar_url ?? "",
        researchgate_url: data.researchgate_url ?? "",
        email_notifications_enabled: data.email_notifications_enabled ?? true,
        deadline_reminder_days: data.deadline_reminder_days ?? 3,
      });
    } catch {
      toast({
        title: "Couldn't load profile",
        description: "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!user || !profile) return;
    if (form.institutional_email.trim() && !isInstitutionalEmail(form.institutional_email)) {
      toast({
        title: "Invalid institutional email",
        description: "Use an official university or institute email (not Gmail, Yahoo, or Outlook).",
        variant: "destructive",
      });
      return;
    }
    if (form.orcid_id.trim() && !isValidOrcidFormat(form.orcid_id)) {
      toast({
        title: "Invalid ORCID iD",
        description: "It should look like 0000-0000-0000-0000.",
        variant: "destructive",
      });
      return;
    }
    if (form.google_scholar_url.trim() && !isValidGoogleScholarUrl(form.google_scholar_url)) {
      toast({
        title: "Invalid Google Scholar link",
        description: "Enter your Google Scholar profile URL (https://scholar.google.com/citations?user=…).",
        variant: "destructive",
      });
      return;
    }
    if (form.researchgate_url.trim() && !isValidResearchGateUrl(form.researchgate_url)) {
      toast({
        title: "Invalid ResearchGate link",
        description: "Enter your ResearchGate profile URL (https://www.researchgate.net/profile/…).",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const updated = await updateProfile(user.id, {
        full_name: form.full_name,
        affiliation: form.affiliation,
        bio: form.bio,
        institutional_email: form.institutional_email.trim(),
        orcid_id: form.orcid_id.trim(),
        google_scholar_url: form.google_scholar_url.trim(),
        researchgate_url: form.researchgate_url.trim(),
        email_notifications_enabled: form.email_notifications_enabled,
        deadline_reminder_days: form.deadline_reminder_days,
      });
      setProfile(updated);
      refreshAuth(updated);
      setEditing(false);
      toast({ title: "Profile updated", description: "Your changes have been saved." });
    } catch (err) {
      toast({
        title: "Couldn't save",
        description: err instanceof Error ? err.message : "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    if (!profile) return;
    setForm({
      full_name: profile.full_name ?? "",
      affiliation: profile.affiliation ?? "",
      bio: profile.bio ?? "",
      institutional_email: profile.institutional_email ?? "",
      orcid_id: profile.orcid_id ?? "",
      google_scholar_url: profile.google_scholar_url ?? "",
      researchgate_url: profile.researchgate_url ?? "",
      email_notifications_enabled: profile.email_notifications_enabled ?? true,
      deadline_reminder_days: profile.deadline_reminder_days ?? 3,
    });
    setEditing(false);
  };

  const [applyOpen, setApplyOpen] = useState(false);
  const [lastApplication, setLastApplication] = useState<ReviewerApplication | null>(null);
  const [applicationsLoaded, setApplicationsLoaded] = useState(false);
  useEffect(() => {
    if (user)
      getMyReviewerApplications()
        .then((a) => setLastApplication(a[0] ?? null))
        .catch(() => {})
        .finally(() => setApplicationsLoaded(true));
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!profile) return null;

  // Show every role the account actually holds (everyone is an author)
  const roleChips = [
    profile.is_admin && { label: "Admin", cls: "bg-red-50 text-red-700 border-red-200" },
    profile.is_editor && { label: "Editor", cls: "bg-primary/5 text-primary border-primary/20" },
    profile.is_reviewer && { label: "Reviewer", cls: "bg-amber-50 text-amber-700 border-amber-200" },
    { label: "Author", cls: "bg-stone-100 text-stone-600 border-stone-200" },
  ].filter(Boolean) as { label: string; cls: string }[];

  const roles = [
    {
      key: "reviewer" as const,
      title: "Peer Reviewer",
      icon: <GraduationCap size={15} className="text-amber-600" />,
      blurb: "Evaluate manuscripts submitted to the journal.",
      active: profile.is_reviewer,
      pending: profile.request_reviewer,
      btn: "border-amber-200 text-amber-700 hover:bg-amber-50",
    },
    {
      key: "editor" as const,
      title: "Editor",
      icon: <Layers size={15} className="text-primary" />,
      blurb: "Manage submissions, assign reviewers, and make decisions.",
      active: profile.is_editor,
      pending: profile.request_editor,
      btn: "border-primary/20 text-primary hover:bg-primary/5",
    },
    {
      key: "admin" as const,
      title: "Administrator",
      icon: <ShieldAlert size={15} className="text-red-600" />,
      blurb: "Full access, including member management and settings.",
      active: profile.is_admin,
      pending: profile.request_admin,
      btn: "border-red-200 text-red-700 hover:bg-red-50",
    },
  ];

  const field = "h-10 rounded-none border-stone-200 focus-visible:ring-0 focus-visible:border-primary";

  return (
    <div className="min-h-screen bg-stone-50 font-body pb-24">
      <Helmet>
        <title>My Account — IJSDS</title>
      </Helmet>

      <PageHeader
        title="My"
        subtitle="Account"
        accent="Profile"
        description="Manage your details, notifications, and the roles you hold on the journal."
      />

      <ContentSection dark>
        <div className="max-w-5xl mx-auto space-y-6">
          {/* ── Identity ─────────────────────────────────────────────── */}
          <div className={`${CARD} p-6 flex flex-col sm:flex-row sm:items-center gap-5`}>
            <div className="w-16 h-16 bg-primary text-white flex items-center justify-center font-headline text-xl shrink-0">
              {getInitials(profile.full_name || "U")}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-headline text-2xl text-stone-900 leading-tight truncate">
                  {profile.full_name || "Unnamed"}
                </h1>
                <VerificationBadge profile={profile} />
              </div>
              <p className="text-sm text-stone-500 truncate mt-0.5">{profile.email}</p>
              <div className="flex flex-wrap items-center gap-1.5 mt-3">
                {roleChips.map((r) => (
                  <span key={r.label} className={`${CHIP} ${r.cls}`}>
                    {r.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex gap-2 shrink-0">
              {!editing ? (
                <button
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-2 h-10 px-5 border border-stone-200 text-[10px] font-bold uppercase tracking-widest text-stone-600 hover:border-primary hover:text-primary transition-colors"
                >
                  <Pencil size={13} /> Edit profile
                </button>
              ) : (
                <>
                  <button
                    onClick={handleCancelEdit}
                    className="inline-flex items-center gap-1.5 h-10 px-4 border border-stone-200 text-[10px] font-bold uppercase tracking-widest text-stone-500 hover:border-stone-300 transition-colors"
                  >
                    <X size={13} /> Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 h-10 px-5 bg-primary hover:bg-[#7a2d11] text-white text-[10px] font-bold uppercase tracking-widest transition-colors disabled:opacity-50"
                  >
                    <Save size={13} /> {saving ? "Saving…" : "Save"}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* ── Main column ────────────────────────────────────────── */}
            <div className="lg:col-span-2 space-y-6">
              {/* Scholarly Verification */}
              {(() => {
                const vStatus = getProfileVerificationStatus(profile);
                const latestSetup = setupRequests[0] ?? null;
                return (
                  <section id="verification-section" className={`${CARD} p-6`}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                      <div>
                        <h2 className="font-headline text-lg text-stone-900 flex items-center gap-2">
                          <BadgeCheck size={18} className={vStatus.isVerified ? "text-emerald-600" : "text-primary"} />
                          Researcher Verification
                        </h2>
                        <p className="text-xs text-stone-500 mt-1">
                          Link all four scholarly profiles below to earn your Verified Researcher badge on IJSDS.
                        </p>
                      </div>
                      <VerificationBadge profile={profile} size="md" />
                    </div>

                    <div className="mb-5">
                      <div className="flex items-center justify-between text-[11px] text-stone-500 mb-1.5">
                        <span>Verification progress</span>
                        <span className="font-semibold text-stone-800">
                          {vStatus.completedCount} of {vStatus.totalCount} linked
                        </span>
                      </div>
                      <div className="h-1.5 bg-stone-100 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-500 ${
                            vStatus.isVerified ? "bg-emerald-600" : "bg-primary"
                          }`}
                          style={{ width: `${(vStatus.completedCount / vStatus.totalCount) * 100}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-4">
                      {/* 1. Institutional Email */}
                      <div className="p-3.5 border border-stone-200 bg-stone-50/50">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <Label htmlFor="institutional-email-input" className={`${LABEL} flex items-center gap-1.5`}>
                            <Mail size={12} className="text-primary" /> Institutional Email
                          </Label>
                          {vStatus.items[0].completed ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-emerald-700">
                              <CheckCircle2 size={12} /> Linked
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-700">Required</span>
                          )}
                        </div>
                        {editing ? (
                          <Input
                            id="institutional-email-input"
                            type="email"
                            value={form.institutional_email}
                            onChange={(e) => setForm((p) => ({ ...p, institutional_email: e.target.value }))}
                            placeholder="name@university.edu.ng"
                            className={`${field} bg-white`}
                          />
                        ) : (
                          <p className="text-sm text-stone-800">
                            {vStatus.items[0].value || <span className="text-stone-400">Not linked yet</span>}
                          </p>
                        )}
                      </div>

                      {/* 2. ORCID iD */}
                      <div className="p-3.5 border border-stone-200 bg-stone-50/50">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <Label htmlFor="orcid-input" className={`${LABEL} flex items-center gap-1.5`}>
                            <Globe size={12} className="text-primary" /> ORCID iD
                          </Label>
                          {vStatus.items[1].completed ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-emerald-700">
                              <CheckCircle2 size={12} /> Linked
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-700">Required</span>
                          )}
                        </div>
                        {editing ? (
                          <Input
                            id="orcid-input"
                            value={form.orcid_id}
                            onChange={(e) => setForm((p) => ({ ...p, orcid_id: e.target.value }))}
                            placeholder="0000-0000-0000-0000"
                            className={`${field} bg-white`}
                          />
                        ) : (
                          <p className="text-sm">
                            {profile.orcid_id ? (
                              <a
                                href={`https://orcid.org/${profile.orcid_id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:underline inline-flex items-center gap-1"
                              >
                                {profile.orcid_id} <ExternalLink size={12} />
                              </a>
                            ) : (
                              <span className="text-stone-400">Not linked yet</span>
                            )}
                          </p>
                        )}
                      </div>

                      {/* 3. Google Scholar */}
                      <div className="p-3.5 border border-stone-200 bg-stone-50/50">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <Label htmlFor="google-scholar-input" className={`${LABEL} flex items-center gap-1.5`}>
                            <GraduationCap size={12} className="text-primary" /> Google Scholar Profile
                          </Label>
                          {vStatus.items[2].completed ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-emerald-700">
                              <CheckCircle2 size={12} /> Linked
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-700">Required</span>
                          )}
                        </div>
                        {editing ? (
                          <Input
                            id="google-scholar-input"
                            type="url"
                            value={form.google_scholar_url}
                            onChange={(e) => setForm((p) => ({ ...p, google_scholar_url: e.target.value }))}
                            placeholder="https://scholar.google.com/citations?user=…"
                            className={`${field} bg-white`}
                          />
                        ) : (
                          <p className="text-sm truncate">
                            {profile.google_scholar_url ? (
                              <a
                                href={profile.google_scholar_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:underline inline-flex items-center gap-1"
                              >
                                {profile.google_scholar_url} <ExternalLink size={12} />
                              </a>
                            ) : (
                              <span className="text-stone-400">Not linked yet</span>
                            )}
                          </p>
                        )}
                      </div>

                      {/* 4. ResearchGate */}
                      <div className="p-3.5 border border-stone-200 bg-stone-50/50">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <Label htmlFor="researchgate-input" className={`${LABEL} flex items-center gap-1.5`}>
                            <BookOpen size={12} className="text-primary" /> ResearchGate Profile
                          </Label>
                          {vStatus.items[3].completed ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-emerald-700">
                              <CheckCircle2 size={12} /> Linked
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold uppercase tracking-widest text-amber-700">Required</span>
                          )}
                        </div>
                        {editing ? (
                          <Input
                            id="researchgate-input"
                            type="url"
                            value={form.researchgate_url}
                            onChange={(e) => setForm((p) => ({ ...p, researchgate_url: e.target.value }))}
                            placeholder="https://www.researchgate.net/profile/…"
                            className={`${field} bg-white`}
                          />
                        ) : (
                          <p className="text-sm truncate">
                            {profile.researchgate_url ? (
                              <a
                                href={profile.researchgate_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:underline inline-flex items-center gap-1"
                              >
                                {profile.researchgate_url} <ExternalLink size={12} />
                              </a>
                            ) : (
                              <span className="text-stone-400">Not linked yet</span>
                            )}
                          </p>
                        )}
                      </div>
                    </div>

                    {!editing && !vStatus.isVerified && (
                      <div className="mt-4 flex justify-end">
                        <button
                          onClick={() => setEditing(true)}
                          className="inline-flex items-center gap-2 h-9 px-4 bg-primary hover:bg-[#7a2d11] text-white text-[10px] font-bold uppercase tracking-widest transition-colors"
                        >
                          <Pencil size={12} /> Link Profiles Now
                        </button>
                      </div>
                    )}

                    {/* Paid ₦5,000 Guided Setup Assistance Note */}
                    {!vStatus.isVerified && (
                      <div className="mt-5 p-4 bg-primary/5 border border-primary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <Sparkles size={17} className="text-primary shrink-0 mt-0.5" />
                          <div>
                            <p className="text-sm font-semibold text-stone-900">
                              Need help setting up your accounts?
                            </p>
                            <p className="text-xs text-stone-600 leading-relaxed mt-0.5">
                              Don&apos;t have an Institutional Email, ORCID, Google Scholar, or ResearchGate
                              profile yet? Submit a guided setup request for a one-time{" "}
                              <strong className="text-stone-900">₦5,000</strong> fee and our team will
                              help you set up and link them.
                            </p>
                            {latestSetup && (
                              <p className="text-[11px] font-semibold text-emerald-700 mt-1.5">
                                Active request on file ({latestSetup.status}) · Ref: {latestSetup.payment_reference}
                              </p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSetupOpen(true)}
                          className="inline-flex items-center justify-center gap-2 h-10 px-4 border border-primary bg-white hover:bg-primary hover:text-white text-primary text-[10px] font-bold uppercase tracking-widest transition-colors shrink-0"
                        >
                          Request Setup (₦5,000)
                        </button>
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Personal information */}
              <section className={`${CARD} p-6`}>
                <h2 className="font-headline text-lg text-stone-900 mb-6 flex items-center gap-2">
                  <User size={17} className="text-primary" /> Personal Information
                </h2>

                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div>
                      <Label className={`${LABEL} mb-2 block`}>Full name</Label>
                      {editing ? (
                        <Input
                          value={form.full_name}
                          onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
                          placeholder="Your full name"
                          className={field}
                        />
                      ) : (
                        <p className="text-sm text-stone-800 py-2">
                          {profile.full_name || <span className="text-stone-400">Not set</span>}
                        </p>
                      )}
                    </div>

                    <div>
                      <Label className={`${LABEL} mb-2 block`}>Email address</Label>
                      <div className="flex items-center gap-2 py-2">
                        <p className="text-sm text-stone-800 truncate">{profile.email}</p>
                        <span className="text-[10px] font-bold uppercase tracking-widest text-stone-500 bg-stone-100 px-2 py-0.5 shrink-0">
                          Verified
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <Label className={`${LABEL} mb-2 block`}>Institution / affiliation</Label>
                    {editing ? (
                      <div className="relative">
                        <Building2 size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                        <Input
                          value={form.affiliation}
                          onChange={(e) => setForm((p) => ({ ...p, affiliation: e.target.value }))}
                          placeholder="e.g. University of Ilorin"
                          className={`${field} pl-9`}
                        />
                      </div>
                    ) : (
                      <p className="text-sm text-stone-800 py-2">
                        {profile.affiliation || <span className="text-stone-400">Not set</span>}
                      </p>
                    )}
                  </div>

                  <div>
                    <Label className={`${LABEL} mb-2 block`}>ORCID iD</Label>
                    {editing ? (
                      <div className="relative">
                        <Globe size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                        <Input
                          id="orcid-input"
                          value={form.orcid_id}
                          onChange={(e) => setForm((p) => ({ ...p, orcid_id: e.target.value }))}
                          placeholder="0000-0000-0000-0000"
                          className={`${field} pl-9`}
                        />
                      </div>
                    ) : (
                      <p className="text-sm py-2">
                        {profile.orcid_id ? (
                          <a
                            href={`https://orcid.org/${profile.orcid_id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline"
                          >
                            {profile.orcid_id}
                          </a>
                        ) : (
                          <span className="text-stone-400">Not set</span>
                        )}
                      </p>
                    )}
                  </div>

                  <div>
                    <Label className={`${LABEL} mb-2 block`}>Biography</Label>
                    {editing ? (
                      <Textarea
                        value={form.bio}
                        onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
                        placeholder="A short description of your research interests and background…"
                        rows={4}
                        className="resize-none text-sm rounded-none border-stone-200 focus-visible:ring-0 focus-visible:border-primary"
                      />
                    ) : (
                      <p className="text-sm text-stone-700 py-2 leading-relaxed">
                        {profile.bio || <span className="text-stone-400">No bio yet.</span>}
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* Notifications */}
              <section className={`${CARD} p-6`}>
                <h2 className="font-headline text-lg text-stone-900 mb-6 flex items-center gap-2">
                  <Bell size={17} className="text-primary" /> Notifications
                </h2>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-4 p-4 bg-stone-50 border border-stone-100">
                    <div className="flex items-center gap-3 min-w-0">
                      {form.email_notifications_enabled ? (
                        <Bell size={17} className="text-primary shrink-0" />
                      ) : (
                        <BellOff size={17} className="text-stone-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-stone-800">Email notifications</p>
                        <p className="text-xs text-stone-500">Updates on your submissions and reviews</p>
                      </div>
                    </div>
                    {editing ? (
                      <button
                        role="switch"
                        aria-checked={form.email_notifications_enabled}
                        aria-label="Email notifications"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            email_notifications_enabled: !p.email_notifications_enabled,
                          }))
                        }
                        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                          form.email_notifications_enabled ? "bg-primary" : "bg-stone-300"
                        }`}
                      >
                        <span
                          className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                            form.email_notifications_enabled ? "left-6" : "left-1"
                          }`}
                        />
                      </button>
                    ) : (
                      <span
                        className={`${CHIP} shrink-0 ${
                          profile.email_notifications_enabled
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-stone-100 text-stone-500 border-stone-200"
                        }`}
                      >
                        {profile.email_notifications_enabled ? "On" : "Off"}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-4 p-4 bg-stone-50 border border-stone-100">
                    <div className="flex items-center gap-3 min-w-0">
                      <Clock size={17} className="text-stone-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-stone-800">Deadline reminder</p>
                        <p className="text-xs text-stone-500">How early to remind you before a deadline</p>
                      </div>
                    </div>
                    {editing ? (
                      <select
                        aria-label="Deadline reminder"
                        value={form.deadline_reminder_days}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, deadline_reminder_days: Number(e.target.value) }))
                        }
                        className="text-sm border border-stone-200 px-3 h-9 bg-white focus:outline-none focus:border-primary shrink-0"
                      >
                        {[1, 2, 3, 5, 7, 14].map((d) => (
                          <option key={d} value={d}>
                            {d} day{d !== 1 ? "s" : ""}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-sm font-semibold text-stone-700 shrink-0">
                        {profile.deadline_reminder_days ?? 3} days
                      </span>
                    )}
                  </div>
                </div>
              </section>
            </div>

            {/* ── Sidebar ────────────────────────────────────────────── */}
            <div className="space-y-6">
              <section className={`${CARD} p-6`}>
                <h2 className="font-headline text-base text-stone-900 mb-5 flex items-center gap-2">
                  <CalendarDays size={15} className="text-primary" /> Account details
                </h2>
                <dl className="space-y-4">
                  <div>
                    <dt className={LABEL}>Member since</dt>
                    <dd className="text-sm text-stone-700 mt-1">{formatDate(profile.created_at)}</dd>
                  </div>
                  <div>
                    <dt className={LABEL}>Last updated</dt>
                    <dd className="text-sm text-stone-700 mt-1">{formatDate(profile.updated_at)}</dd>
                  </div>
                </dl>
              </section>

              <section className={`${CARD} p-6`}>
                <h2 className="font-headline text-base text-stone-900 mb-5 flex items-center gap-2">
                  <BookOpen size={15} className="text-primary" /> Roles &amp; access
                </h2>

                <div className="space-y-3">
                  {roles
                    // Editor and admin access is assigned, not requested: those show only once held
                    // (or while an older request is still waiting for a decision).
                    .filter((r) => r.key === "reviewer" || r.active || r.pending)
                    .map((r) => (
                    <div key={r.key} className="border border-stone-200 p-4">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {r.icon}
                          <span className="text-sm font-semibold text-stone-800 truncate">{r.title}</span>
                        </div>
                        {r.active ? (
                          <span className={`${CHIP} bg-emerald-50 text-emerald-700 border-emerald-200 shrink-0`}>
                            <CheckCircle2 size={10} /> Active
                          </span>
                        ) : r.pending ? (
                          <span className={`${CHIP} bg-amber-50 text-amber-700 border-amber-200 shrink-0`}>
                            <AlertCircle size={10} /> Pending
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-stone-500 leading-relaxed">{r.blurb}</p>
                      {r.key === "reviewer" && r.pending && applicationsLoaded && lastApplication?.status !== "PENDING" ? (
                        // A one-click request from before the application form: no details on file yet.
                        <>
                          <p className="mt-2 text-[11px] text-amber-700">
                            Your earlier request needs your verification details (institutional email, ORCID, ResearchGate and Google Scholar) before it can be reviewed.
                          </p>
                          <button
                            onClick={() => setApplyOpen(true)}
                            className={`mt-3 w-full h-9 border text-[10px] font-bold uppercase tracking-widest transition-colors ${r.btn}`}
                          >
                            Complete your application
                          </button>
                        </>
                      ) : r.key === "reviewer" && r.pending ? (
                        <p className="mt-2 text-[11px] text-amber-700">Your application is under review. We'll email you when there's a decision.</p>
                      ) : null}
                      {r.key === "reviewer" && !r.active && !r.pending && lastApplication?.status === "DECLINED" && (
                        <p className="mt-2 text-[11px] text-stone-500">
                          Your last application was declined{lastApplication.decision_reason ? `: ${lastApplication.decision_reason}` : "."}
                        </p>
                      )}
                      {r.key === "reviewer" && !r.active && !r.pending && (
                        <button
                          onClick={() => setApplyOpen(true)}
                          className={`mt-3 w-full h-9 border text-[10px] font-bold uppercase tracking-widest transition-colors ${r.btn}`}
                        >
                          Apply
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {!profile.orcid_id && (
                <section className="bg-primary/5 border border-primary/20 p-5">
                  <div className="flex items-start gap-3">
                    <BadgeCheck size={18} className="text-primary shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-stone-800 mb-1">Add your ORCID iD</p>
                      <p className="text-xs text-stone-600 leading-relaxed mb-3">
                        It identifies you as a researcher and links your published work to you.
                      </p>
                      <button
                        onClick={() => {
                          setEditing(true);
                          setTimeout(() => document.getElementById("orcid-input")?.focus(), 100);
                        }}
                        className="text-[10px] font-bold uppercase tracking-widest text-primary hover:underline"
                      >
                        Add ORCID iD →
                      </button>
                    </div>
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </ContentSection>
      <ReviewerApplicationDialog
        open={applyOpen}
        onOpenChange={setApplyOpen}
        defaults={{ full_name: profile.full_name, orcid_id: profile.orcid_id }}
        onSubmitted={async () => {
          if (!user) return;
          const refreshed = await getProfile(user.id);
          setProfile(refreshed);
          refreshAuth(refreshed);
          getMyReviewerApplications().then((a) => setLastApplication(a[0] ?? null)).catch(() => {});
        }}
      />
      <ProfileSetupAssistanceDialog
        open={setupOpen}
        onOpenChange={setSetupOpen}
        profile={profile}
        onSubmitted={() => {
          getMyProfileSetupRequests().then(setSetupRequests).catch(() => {});
        }}
      />
    </div>
  );
};

export default Profile;
