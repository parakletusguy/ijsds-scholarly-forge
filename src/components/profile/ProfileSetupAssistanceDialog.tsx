import { useEffect, useState } from "react";
import { usePaystackPayment } from "react-paystack";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { createProfileSetupRequest } from "@/lib/profileService";
import {
  SETUP_ASSISTANCE_FEE_KOBO,
  SETUP_ASSISTANCE_FEE_NAIRA,
  getProfileVerificationStatus,
} from "@/lib/profileVerification";
import type { Profile, SetupAccountKey } from "@/types/profile";
import { CheckCircle2, CreditCard, Sparkles } from "lucide-react";

const ACCOUNT_OPTIONS: { key: SetupAccountKey; label: string; desc: string }[] = [
  {
    key: "institutional_email",
    label: "Institutional Email",
    desc: "Guidance on obtaining or linking an official university/institute address",
  },
  {
    key: "orcid",
    label: "ORCID iD",
    desc: "Create, configure, and link your persistent ORCID researcher identifier",
  },
  {
    key: "google_scholar",
    label: "Google Scholar Profile",
    desc: "Set up your public Google Scholar profile and index your publications",
  },
  {
    key: "researchgate",
    label: "ResearchGate Profile",
    desc: "Create and link your verified ResearchGate researcher profile",
  },
];

const PAYSTACK_PUBLIC_KEY = import.meta.env.VITE_PAYSTACK_PUBLIC_KEY as string;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: Profile;
  onSubmitted: () => void;
}

export const ProfileSetupAssistanceDialog = ({
  open,
  onOpenChange,
  profile,
  onSubmitted,
}: Props) => {
  const { toast } = useToast();
  const [fullName, setFullName] = useState(profile.full_name || "");
  const [contactEmail, setContactEmail] = useState(profile.email || "");
  const [phone, setPhone] = useState("");
  const [affiliation, setAffiliation] = useState(profile.affiliation || "");
  const [notes, setNotes] = useState("");
  const [accountsNeeded, setAccountsNeeded] = useState<SetupAccountKey[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const status = getProfileVerificationStatus(profile);
    setFullName(profile.full_name || "");
    setContactEmail(profile.email || "");
    setAffiliation(profile.affiliation || "");
    setAccountsNeeded(
      status.missingKeys.length > 0
        ? status.missingKeys
        : ["institutional_email", "orcid", "google_scholar", "researchgate"],
    );
  }, [open, profile]);

  const toggleAccount = (key: SetupAccountKey) => {
    setAccountsNeeded((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const paystackConfig = {
    email: contactEmail.trim() || profile.email,
    amount: SETUP_ASSISTANCE_FEE_KOBO,
    publicKey: PAYSTACK_PUBLIC_KEY,
    subaccount: "ACCT_hsp64u9cv0n5yfh",
    metadata: {
      custom_fields: [
        { display_name: "Service", variable_name: "service_type", value: "profile_setup_assistance" },
        { display_name: "User ID", variable_name: "profile_id", value: profile.id },
        { display_name: "Accounts", variable_name: "accounts_needed", value: accountsNeeded.join(",") },
      ],
    },
  };

  const initializePayment = usePaystackPayment(paystackConfig);

  const handlePayAndSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      toast({ title: "Full name required", description: "Please enter your full name.", variant: "destructive" });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contactEmail.trim())) {
      toast({ title: "Valid email required", description: "Please enter a valid contact email.", variant: "destructive" });
      return;
    }
    if (accountsNeeded.length === 0) {
      toast({
        title: "Select at least one account",
        description: "Choose which scholarly account(s) you need help setting up.",
        variant: "destructive",
      });
      return;
    }
    if (!PAYSTACK_PUBLIC_KEY) {
      toast({
        title: "Payment gateway unavailable",
        description: "Paystack public key is not configured in this environment.",
        variant: "destructive",
      });
      return;
    }

    try {
      initializePayment({
        onSuccess: async (response: { reference: string }) => {
          setSubmitting(true);
          try {
            await createProfileSetupRequest({
              full_name: fullName.trim(),
              contact_email: contactEmail.trim(),
              phone: phone.trim() || undefined,
              affiliation: affiliation.trim() || undefined,
              accounts_needed: accountsNeeded,
              notes: notes.trim() || undefined,
              payment_reference: response.reference,
            });
            toast({
              title: "Setup request submitted",
              description:
                "Your ₦5,000 payment has been verified. Our editorial support team will contact you shortly.",
            });
            onOpenChange(false);
            onSubmitted();
          } catch (err) {
            toast({
              title: "Could not save request",
              description:
                err instanceof Error
                  ? `${err.message} (Payment ref: ${response.reference})`
                  : `Please contact support with payment ref: ${response.reference}`,
              variant: "destructive",
            });
          } finally {
            setSubmitting(false);
          }
        },
        onClose: () => {
          toast({
            title: "Payment cancelled",
            description: "Complete the ₦5,000 payment to submit your account setup request.",
          });
        },
      });
    } catch {
      toast({
        title: "Payment could not start",
        description: "Please disable any ad blocker and try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto rounded-none">
        <DialogHeader>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-primary mb-1">
            <Sparkles size={12} /> Guided Verification Support
          </div>
          <DialogTitle className="font-headline text-xl text-stone-900">
            Scholarly Account Setup Request
          </DialogTitle>
          <DialogDescription className="text-xs text-stone-600 leading-relaxed">
            Need help creating or linking your Institutional Email, ORCID, Google Scholar, or
            ResearchGate accounts? Submit this interest form with a one-time{" "}
            <strong className="text-stone-900">₦{SETUP_ASSISTANCE_FEE_NAIRA.toLocaleString()}</strong>{" "}
            service fee and our support team will assist you directly.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handlePayAndSubmit} className="space-y-4 mt-2">
          <div>
            <Label className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500 mb-2 block">
              Which accounts do you need help with?
            </Label>
            <div className="space-y-2">
              {ACCOUNT_OPTIONS.map((opt) => {
                const checked = accountsNeeded.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleAccount(opt.key)}
                    className={`w-full text-left p-3 border transition-colors flex items-start gap-3 ${
                      checked
                        ? "border-primary bg-primary/5"
                        : "border-stone-200 bg-white hover:border-stone-300"
                    }`}
                  >
                    <CheckCircle2
                      size={16}
                      className={`mt-0.5 shrink-0 ${
                        checked ? "text-primary" : "text-stone-300"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900">{opt.label}</p>
                      <p className="text-[11px] text-stone-500">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500 mb-1.5 block">
                Full name
              </Label>
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Dr. Ada Obi"
                className="h-10 rounded-none border-stone-200"
                required
              />
            </div>
            <div>
              <Label className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500 mb-1.5 block">
                Contact email
              </Label>
              <Input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-10 rounded-none border-stone-200"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500 mb-1.5 block">
                Phone / WhatsApp
              </Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234 800 000 0000"
                className="h-10 rounded-none border-stone-200"
              />
            </div>
            <div>
              <Label className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500 mb-1.5 block">
                Institution
              </Label>
              <Input
                value={affiliation}
                onChange={(e) => setAffiliation(e.target.value)}
                placeholder="e.g. Rivers State University"
                className="h-10 rounded-none border-stone-200"
              />
            </div>
          </div>

          <div>
            <Label className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500 mb-1.5 block">
              Additional notes (optional)
            </Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Share any details or existing links you want us to help connect…"
              rows={2}
              className="resize-none rounded-none border-stone-200 text-sm"
            />
          </div>

          <div className="bg-stone-50 border border-stone-200 p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400">
                One-Time Setup Fee
              </p>
              <p className="text-lg font-headline font-bold text-stone-900">
                ₦{SETUP_ASSISTANCE_FEE_NAIRA.toLocaleString()}
              </p>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 h-10 px-5 bg-primary hover:bg-[#7a2d11] text-white text-[10px] font-bold uppercase tracking-[0.2em] transition-colors disabled:opacity-50"
            >
              <CreditCard size={14} />
              {submitting ? "Submitting…" : "Pay ₦5,000 & Submit"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
