import {
  ActivityIcon,
  CreditCardIcon,
  GridIcon,
  IdCardIcon,
  TrendingUpIcon,
  UsersIcon,
} from "@template/ui-core";
import type { ReactNode } from "react";

/**
 * Feature icons of the reference admin sidebar, by route. Every navigation
 * item has its own glyph (tests check that none repeats); add the reference
 * icon with the route (`BarChartIcon` payment analytics, `LayersIcon`
 * subscription analytics, `KeyIcon` roles, `ReceiptIcon` invoices,
 * `RepeatIcon` subscriptions, `TagIcon` plans, `PlugIcon` providers,
 * `GlobeIcon` reference data, `HistoryIcon` audit, `ServerIcon` health).
 */
export const adminNavigationIcons: Readonly<Record<string, ReactNode>> = {
  "/": <GridIcon />,
  "/analytics/registrations": <TrendingUpIcon />,
  "/analytics/active-users": <ActivityIcon />,
  "/users": <UsersIcon />,
  "/kyc": <IdCardIcon />,
  "/payments": <CreditCardIcon />,
};
