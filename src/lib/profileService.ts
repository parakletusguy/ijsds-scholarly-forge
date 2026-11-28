import { api } from './apiClient';
import { Profile, ProfileSetupRequest, SetupAccountKey } from '@/types/profile';

export type { Profile, ProfileSetupRequest, SetupAccountKey };

interface ListResponse { success: true; data: Profile[] }
interface SingleResponse { success: true; data: Profile }
interface SetupRequestListResponse { success: true; data: ProfileSetupRequest[] }
interface SetupRequestSingleResponse { success: true; data: ProfileSetupRequest }

export const getProfiles = async (params?: {
  role?: string;
  is_reviewer?: boolean;
  is_editor?: boolean;
}): Promise<Profile[]> => {
  const qs = params ? '?' + new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, String(v)])
  ).toString() : '';
  const res = await api.get<ListResponse>(`/api/profiles${qs}`);
  return res.data;
};

export const getProfile = async (id: string): Promise<Profile> => {
  const res = await api.get<SingleResponse>(`/api/profiles/${id}`);
  return res.data;
};

export const updateProfile = async (id: string, updates: Partial<{
  /** Admin only: changes the user's role column (a stray `role` field is ignored by the server). */
  assign_role: 'author' | 'reviewer' | 'editor' | 'admin';
  full_name: string;
  affiliation: string;
  bio: string;
  institutional_email: string;
  orcid_id: string;
  google_scholar_url: string;
  researchgate_url: string;
  email_notifications_enabled: boolean;
  deadline_reminder_days: number;
  request_reviewer: boolean;
  request_editor: boolean;
  request_admin: boolean;
  // admin-only fields
  is_editor: boolean;
  is_reviewer: boolean;
  is_admin: boolean;
  role: string;
}>): Promise<Profile> => {
  const res = await api.patch<SingleResponse>(`/api/profiles/${id}`, updates);
  return res.data;
};

export const getMyProfileSetupRequests = async (): Promise<ProfileSetupRequest[]> => {
  const res = await api.get<SetupRequestListResponse>('/api/profiles/setup-requests/mine');
  return res.data;
};

export const createProfileSetupRequest = async (payload: {
  full_name: string;
  contact_email: string;
  phone?: string;
  affiliation?: string;
  accounts_needed: SetupAccountKey[];
  notes?: string;
  payment_reference: string;
}): Promise<ProfileSetupRequest> => {
  const res = await api.post<SetupRequestSingleResponse>('/api/profiles/setup-requests', payload);
  return res.data;
};
