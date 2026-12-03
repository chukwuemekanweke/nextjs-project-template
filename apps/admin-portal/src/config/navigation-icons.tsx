import {
  ActivityIcon,
  BarChartIcon,
  CreditCardIcon,
  GlobeIcon,
  GridIcon,
  HistoryIcon,
  IdCardIcon,
  KeyIcon,
  LayersIcon,
  PlugIcon,
  ReceiptIcon,
  RepeatIcon,
  ServerIcon,
  TagIcon,
  TrendingUpIcon,
  UsersIcon,
} from "@template/ui-core";
import type { ReactNode } from "react";

/**
 * Feature icons of the reference admin sidebar, by route. Every navigation
 * item has its own glyph (tests check that none repeats and that every
 * item has one).
 */
export const adminNavigationIcons: Readonly<Record<string, ReactNode>> = {
  "/": <GridIcon />,
  "/analytics/registrations": <TrendingUpIcon />,
  "/analytics/active-users": <ActivityIcon />,
  "/analytics/payments": <BarChartIcon />,
  "/analytics/subscriptions": <LayersIcon />,
  "/users": <UsersIcon />,
  "/roles": <KeyIcon />,
  "/kyc": <IdCardIcon />,
  "/payments": <CreditCardIcon />,
  "/invoices": <ReceiptIcon />,
  "/subscriptions": <RepeatIcon />,
  "/plans": <TagIcon />,
  "/providers": <PlugIcon />,
  "/reference-data": <GlobeIcon />,
  "/audit": <HistoryIcon />,
  "/system-health": <ServerIcon />,
};
