"use client";

import { DemoDataScope } from "@/components/integration-status";
import {
  newRoleDemoState,
  roleEditDemoState,
  rolesDemoModel,
} from "./roles-demo-data";
import { AdminRoleEditScreen } from "./role-editor";
import { AdminRolesScreen } from "./roles-list";

const DISCLOSURE =
  "Sample roles and permissions — not your real access, read-only";
const roleHref = (roleId: string) => `/roles/${encodeURIComponent(roleId)}`;

/**
 * Published roles and permissions on sample data. There is no role API
 * (DR-073), so the list, matrix and editor are read-only presentations;
 * nothing here grants, evaluates or changes real access.
 */
export function RolesDemo() {
  return (
    <DemoDataScope disclosure={DISCLOSURE}>
      <AdminRolesScreen
        getRoleHref={roleHref}
        model={rolesDemoModel}
        newRoleHref="/roles/new"
      />
    </DemoDataScope>
  );
}

/** A sample role in the read-only editor; unknown ids are not found. */
export function RoleEditDemo({ roleId }: Readonly<{ roleId: string }>) {
  return (
    <DemoDataScope disclosure={DISCLOSURE}>
      <AdminRoleEditScreen
        listHref="/roles"
        model={roleEditDemoState(roleId)}
      />
    </DemoDataScope>
  );
}

/** The read-only editor for a new sample role. */
export function NewRoleDemo() {
  return (
    <DemoDataScope disclosure={DISCLOSURE}>
      <AdminRoleEditScreen listHref="/roles" model={newRoleDemoState} />
    </DemoDataScope>
  );
}
