export type RegistrationInterval = "Day" | "Week" | "Month" | "Year";
export type RegistrationAnalyticsQuery = {
  from?: string;
  to?: string;
  interval?: RegistrationInterval;
  tenantId?: string;
};
export type RegistrationUsersQuery = {
  from?: string;
  to?: string;
  tenantId?: string;
  page?: number;
  pageSize?: number;
};
export type RegistrationTimelineItem = {
  from: string;
  to: string;
  count: number;
};
export type RegistrationAnalyticsResponse = {
  from: string;
  to: string;
  reportingTimezone: string;
  allTimeCount: number;
  registrationCount: number;
  previousRegistrationCount: number;
  percentageChange: number | null;
  timeline: RegistrationTimelineItem[];
};
export type RegisteredUser = {
  stakeholderId: string;
  appUserId: string;
  avatarUrl: string | null;
  fullName: string;
  email: string;
  signUpTimestamp: string;
  lastLoginAtUtc: string | null;
};
export type RegisteredUserPage = {
  items: RegisteredUser[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
};
export const adminRegistrationAnalyticsOperations = {
  analytics: { method: "GET", path: "/api/v1/admin/analytics/registrations" },
  users: { method: "GET", path: "/api/v1/admin/users/registrations" },
} as const;
