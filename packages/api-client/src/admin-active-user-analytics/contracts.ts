export type ActiveUserAnalyticsQuery = {
  from?: string;
  to?: string;
  tenantId?: string;
};

export type ActiveUsersQuery = {
  date: string;
  tenantId?: string;
  page?: number;
  pageSize?: number;
};

export type ActiveUserTimelineItem = { date: string; count: number };

export type ActiveUserAnalyticsResponse = {
  from: string;
  to: string;
  reportingTimezone: string;
  dailyActiveUsers: number;
  weeklyActiveUsers: number;
  monthlyActiveUsers: number;
  dailyToMonthlyPercentage: number;
  timeline: ActiveUserTimelineItem[];
};

export type ActiveUserListItem = {
  stakeholderId: string;
  appUserId: string;
  avatarUrl: string | null;
  fullName: string;
  email: string;
  firstActivityAtUtc: string;
  lastActivityAtUtc: string;
  activityCount: number;
  lastLoginAtUtc: string | null;
};

export type ActiveUserListPage = {
  items: ActiveUserListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
};

export const adminActiveUserAnalyticsOperations = {
  analytics: { method: "GET", path: "/api/v1/admin/analytics/active-users" },
  users: { method: "GET", path: "/api/v1/admin/users/active" },
} as const;
