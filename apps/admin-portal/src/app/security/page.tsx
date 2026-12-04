import type { Metadata } from "next";
import {
  SECURITY_PAGE_TITLE,
  SecurityLive,
} from "@/features/admin-security/security-live";

export const metadata: Metadata = { title: SECURITY_PAGE_TITLE };

// Integration status: live (CAF-FE-019, administrator authenticator enrollment).
export default function SecurityPage() {
  return <SecurityLive />;
}
