export interface Profile {
  id: string;
  full_name: string;
  email: string;
  institutional_email?: string | null;
  role: string;
  is_editor: boolean;
  is_reviewer: boolean;
  is_admin: boolean;
  affiliation?: string | null;
  orcid_id?: string | null;
  google_scholar_url?: string | null;
  researchgate_url?: string | null;
  is_verified?: boolean;
  bio?: string | null;
  email_notifications_enabled?: boolean;
  deadline_reminder_days?: number;
  request_reviewer?: boolean;
  request_editor?: boolean;
  request_admin?: boolean;
  created_at?: string;
  updated_at?: string;
}

export type SetupAccountKey =
  | "institutional_email"
  | "orcid"
  | "google_scholar"
  | "researchgate";

export interface ProfileSetupRequest {
  id: string;
  profile_id: string;
  full_name: string;
  contact_email: string;
  phone?: string | null;
  affiliation?: string | null;
  accounts_needed: SetupAccountKey[];
  notes?: string | null;
  payment_reference: string;
  amount_naira: number | string;
  status: "PAID" | "IN_PROGRESS" | "COMPLETED";
  created_at: string;
  updated_at: string;
}
