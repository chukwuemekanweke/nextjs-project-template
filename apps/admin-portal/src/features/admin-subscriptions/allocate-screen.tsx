"use client";

import {
  ValidatedForm,
  applyBackendValidation,
  useValidatedForm,
} from "@template/forms";
import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";
import { AdminPageHeader } from "@/components/integration-status";
import {
  AdminForbidden,
  AdminStepUpDialog,
  type StepUpSubmission,
} from "@/components/admin-patterns";
import {
  Alert,
  ArrowLeftIcon,
  Avatar,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CheckIcon,
  ConfirmDialog,
  FieldError,
  FieldHint,
  FormField,
  Input,
  KeyValueList,
  SearchInput,
  SegmentedControl,
  Select,
  Switch,
  Textarea,
} from "@template/ui-core";
import {
  ALLOCATION_BACKEND_ALIASES,
  ALLOCATION_FORM_FIELDS,
  ALLOCATION_REASON_MAX_LENGTH,
  EMPTY_ALLOCATION_DRAFT,
  allocationFormSchema,
  NOT_CHOSEN,
  allocationSummary,
  changeOwnerType,
  changePlan,
  changeTenant,
  decideAllocation,
  describeAllocationFailure,
  intervalLabel,
  utcToday,
  type AllocationDraft,
  type AllocationErrors,
  type AllocationIntent,
  type AllocationPlan,
  type AllocationSummaryRow,
  type AllocationTenant,
  type AllocationUser,
} from "./allocation-model";

/*
 * Allocate a subscription (reference `AdminAllocate*`, CAF-FE-016). The
 * administrator picks the owner (a tenant, or a user in a tenant), an
 * active plan and interval, optional UTC dates and an audit reason;
 * reviews the exact request; then confirms with a fresh authenticator
 * code. The draft is a `useValidatedForm` form validated by the model's
 * rules. `onAllocate` performs the request and throws on failure: the draft
 * is kept, backend field errors land on their fields, and verification
 * failures keep the code dialog open. The screen never reports success itself; the
 * caller navigates to the backend's subscription.
 */

export const ALLOCATE_PAGE_TITLE = "Allocate a subscription";
export const ALLOCATE_PERMISSION = "subscriptions.allocate";

/** A backend read feeding one of the pickers. */
export type AllocationLookup<T> =
  | Readonly<{ state: "loading" }>
  | Readonly<{ state: "error"; message: string; onRetry?: () => void }>
  | Readonly<{ state: "forbidden" }>
  | Readonly<{
      state: "ready";
      items: readonly T[];
      /** Loads the next page, when the source has one. */
      onLoadMore?: () => void;
      loadingMore?: boolean;
      /** The source has more matches than shown; refine the search. */
      truncated?: boolean;
    }>;

export function AllocateScreen({
  backHref,
  initialDraft = EMPTY_ALLOCATION_DRAFT,
  notice,
  onAllocate,
  onReloadChoices,
  onTenantSearch,
  onUserSearch,
  plans,
  tenants,
  today = utcToday(),
  users,
}: Readonly<{
  backHref?: string;
  initialDraft?: AllocationDraft;
  notice?: ReactNode;
  /** Sends the confirmed request with the code; rejects on failure. */
  onAllocate?: (intent: AllocationIntent, stepUpCode: string) => Promise<void>;
  /** Re-reads plans after the backend reports a missing or inactive one. */
  onReloadChoices?: () => void;
  onTenantSearch?: (query: string) => void;
  /** Searches users in `tenantId`; `null` when no user lookup is needed. */
  onUserSearch?: (tenantId: string | null, query: string) => void;
  plans: AllocationLookup<AllocationPlan>;
  tenants: AllocationLookup<AllocationTenant>;
  /** `YYYY-MM-DD` UTC; injectable for tests. */
  today?: string;
  users?: AllocationLookup<AllocationUser>;
}>) {
  const id = useId();
  const planList = plans.state === "ready" ? plans.items : [];
  const form = useValidatedForm<AllocationDraft>(
    allocationFormSchema(planList, today),
    { defaultValues: initialDraft },
  );
  const draft = form.watch();
  const { errors: formErrors } = form.formState;
  const errors: AllocationErrors = Object.fromEntries(
    ALLOCATION_FORM_FIELDS.flatMap((name) => {
      const error = formErrors[name]?.message;
      return error ? [[name, error]] : [];
    }),
  );
  const [reviewing, setReviewing] = useState<AllocationIntent | null>(null);
  const [verifying, setVerifying] = useState<AllocationIntent | null>(null);
  const [pending, setPending] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [tenantQuery, setTenantQuery] = useState("");
  const [userQuery, setUserQuery] = useState("");
  const submitting = useRef(false);
  const formId = `${id}-form`;
  const hintId = `${id}-review-hint`;
  const field = (name: string) => `${id}-${name}`;
  const message = (name: string) => `${id}-${name}-message`;

  if (tenants.state === "forbidden") {
    return (
      <AdminForbidden
        backHref={backHref ?? "/subscriptions"}
        backLabel="Back to subscriptions"
        permission={ALLOCATE_PERMISSION}
        resourceLabel="Subscription allocation"
      />
    );
  }

  const plan = planList.find((candidate) => candidate.id === draft.planId);
  const stalePlan =
    plans.state === "ready" && Boolean(draft.planId) && !plan
      ? "This plan is no longer available. Choose an active plan."
      : undefined;
  const summary = allocationSummary(draft, planList);
  const planReason = lookupReason(plans, "Plans", "subscriptions.read");
  const canSubmit = Boolean(onAllocate) && plans.state === "ready";

  /** Applies a new draft; dependent fields were cleared by the model. */
  function update(next: AllocationDraft) {
    const validate = form.formState.isSubmitted;
    for (const key of Object.keys(next) as (keyof AllocationDraft)[]) {
      if (next[key] === draft[key]) continue;
      form.setValue(key, next[key], {
        shouldDirty: true,
        shouldValidate: validate,
      });
      if (!validate) form.clearErrors(key);
    }
    setFailure(null);
  }

  function chooseOwnerType(ownerType: AllocationDraft["ownerType"]) {
    const next = changeOwnerType(draft, ownerType);
    if (next.ownerType === draft.ownerType) return;
    update(next);
    form.clearErrors("user");
    setUserQuery("");
    onUserSearch?.(
      ownerType === "Stakeholder" && next.tenant ? next.tenant.id : null,
      "",
    );
  }

  function chooseTenant(tenant: AllocationTenant) {
    const next = changeTenant(draft, tenant);
    update(next);
    form.clearErrors(["tenant", "user"]);
    if (tenant.id !== draft.tenant?.id) {
      setUserQuery("");
      if (next.ownerType === "Stakeholder") onUserSearch?.(tenant.id, "");
    }
  }

  function review(values: AllocationDraft) {
    if (!canSubmit) return;
    const decision = decideAllocation(values, planList, pending, today);
    if (decision.kind !== "confirm") return;
    setFailure(null);
    setReviewing(decision.intent);
  }

  async function submit(intent: AllocationIntent, stepUp: StepUpSubmission) {
    if (!onAllocate || submitting.current) return;
    submitting.current = true;
    setPending(true);
    setVerifyError(null);
    try {
      await onAllocate(intent, stepUp.code);
      setVerifying(null);
    } catch (error) {
      const result = describeAllocationFailure(error);
      if (result.reloadChoices) onReloadChoices?.();
      if (result.verifyAgain) {
        setVerifyError(result.message);
      } else {
        setVerifying(null);
        const unmapped = result.invalidFields
          ? applyBackendValidation<AllocationDraft>(
              error,
              form.setError,
              ALLOCATION_FORM_FIELDS,
              ALLOCATION_BACKEND_ALIASES,
            )
          : [];
        setFailure(
          unmapped.length > 0
            ? `${result.message} ${unmapped.join(" ")}`
            : result.message,
        );
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  const describedBy = (name: keyof AllocationErrors, hint?: unknown) =>
    errors[name] || hint ? message(name) : undefined;
  const busy = pending || Boolean(verifying);

  return (
    <section className="grid gap-5 md:gap-6">
      {backHref ? (
        <Link
          className="text-small text-brand-ink inline-flex w-fit items-center gap-1.5 font-medium hover:underline"
          href={backHref}
        >
          <ArrowLeftIcon size="xs" />
          Subscriptions
        </Link>
      ) : null}
      <AdminPageHeader
        description="Grant a plan without a payment. Allocations are complimentary, never renew and never count as revenue."
        title={ALLOCATE_PAGE_TITLE}
      />
      {notice}
      <div className="grid items-start gap-5 md:gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle as="h2">Allocation</CardTitle>
          </CardHeader>
          <CardContent>
            <ValidatedForm
              className="grid gap-5"
              form={form}
              id={formId}
              onSubmit={review}
            >
              <div className="grid gap-1.5">
                <p
                  className="text-label text-fg font-medium"
                  id={field("owner-type")}
                >
                  Allocate to
                </p>
                <SegmentedControl
                  aria-label="Allocate to"
                  disabled={busy}
                  onValueChange={chooseOwnerType}
                  options={[
                    { label: "Tenant", value: "Tenant" },
                    { label: "User", value: "Stakeholder" },
                  ]}
                  value={draft.ownerType}
                />
              </div>
              <div className="grid gap-3" data-tenant-lookup="">
                <FormField
                  descriptionId={describedBy("tenant", true)}
                  error={errors.tenant}
                  hint={
                    draft.tenant
                      ? `Selected: ${draft.tenant.name}`
                      : "Search tenants by name."
                  }
                  inputId={field("tenant-search")}
                  label="Tenant"
                  required
                >
                  <SearchInput
                    aria-describedby={describedBy("tenant", true)}
                    aria-invalid={errors.tenant ? true : undefined}
                    className="md:max-w-none"
                    disabled={busy}
                    id={field("tenant-search")}
                    onChange={(event) => {
                      setTenantQuery(event.target.value);
                      onTenantSearch?.(event.target.value.trim());
                    }}
                    placeholder="Search tenants"
                    value={tenantQuery}
                  />
                </FormField>
                <LookupResults
                  disabled={busy}
                  emptyText="No tenants match this search."
                  forbiddenText="Your role can't look up tenants."
                  label="Matching tenants"
                  lookup={tenants}
                  name={field("tenant")}
                  noun="Tenants"
                  onSelect={(tenant) => chooseTenant(tenant)}
                  option={(tenant) => ({
                    primary: tenant.name,
                    value: tenant.id,
                  })}
                  selected={draft.tenant?.id ?? ""}
                />
              </div>
              {draft.ownerType === "Stakeholder" ? (
                <div className="grid gap-3" data-owner-lookup="">
                  <FormField
                    descriptionId={message("user")}
                    error={errors.user}
                    hint={
                      !draft.tenant
                        ? "Choose a tenant first."
                        : draft.user
                          ? `Selected: ${draft.user.name}`
                          : "Search by name or email within the tenant."
                    }
                    inputId={field("user-search")}
                    label="User in this tenant"
                    required
                  >
                    <SearchInput
                      aria-describedby={message("user")}
                      aria-invalid={errors.user ? true : undefined}
                      className="md:max-w-none"
                      disabled={
                        busy || !draft.tenant || users?.state === "forbidden"
                      }
                      id={field("user-search")}
                      onChange={(event) => {
                        setUserQuery(event.target.value);
                        onUserSearch?.(
                          draft.tenant?.id ?? null,
                          event.target.value.trim(),
                        );
                      }}
                      placeholder="Search by name or email"
                      value={userQuery}
                    />
                  </FormField>
                  {draft.tenant && users ? (
                    <LookupResults
                      disabled={busy}
                      emptyText="No users in this tenant match this search."
                      forbiddenText="Looking up users needs the users.read permission. You can still allocate to the tenant."
                      label="Matching users"
                      lookup={users}
                      name={field("user")}
                      noun="Users"
                      onSelect={(user) => {
                        update({ ...draft, user });
                        form.clearErrors("user");
                      }}
                      option={(user) => ({
                        primary: user.name,
                        secondary: user.email,
                        value: user.stakeholderId,
                      })}
                      selected={draft.user?.stakeholderId ?? ""}
                    />
                  ) : null}
                </div>
              ) : null}
              <FormField
                descriptionId={describedBy("planId", true)}
                error={errors.planId ?? stalePlan}
                hint={planReason ?? "Active plans only."}
                inputId={field("plan")}
                label="Plan"
                required
              >
                <Select
                  aria-describedby={describedBy("planId", true)}
                  aria-invalid={errors.planId || stalePlan ? true : undefined}
                  disabled={busy || Boolean(planReason)}
                  id={field("plan")}
                  onChange={(event) =>
                    update(changePlan(draft, event.target.value, planList))
                  }
                  value={draft.planId}
                >
                  <option value="">Choose a plan</option>
                  {planList.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              {plans.state === "error" && plans.onRetry ? (
                <Button
                  className="w-fit"
                  onClick={plans.onRetry}
                  size="sm"
                  variant="secondary"
                >
                  Retry loading plans
                </Button>
              ) : null}
              <FormField
                descriptionId={describedBy("billingInterval", true)}
                error={errors.billingInterval}
                hint={
                  plan
                    ? "Intervals this plan offers. Sets the default length."
                    : "Choose a plan first."
                }
                inputId={field("interval")}
                label="Billing interval"
                required
              >
                <Select
                  aria-describedby={describedBy("billingInterval", true)}
                  aria-invalid={errors.billingInterval ? true : undefined}
                  disabled={busy || !plan}
                  id={field("interval")}
                  onChange={(event) =>
                    update({ ...draft, billingInterval: event.target.value })
                  }
                  value={draft.billingInterval}
                >
                  <option value="">Choose an interval</option>
                  {(plan?.intervals ?? []).map((interval) => (
                    <option key={interval} value={interval}>
                      {intervalLabel(interval)}
                    </option>
                  ))}
                </Select>
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  descriptionId={describedBy("startDate", true)}
                  error={errors.startDate}
                  hint="UTC day. Leave empty to start immediately."
                  inputId={field("start")}
                  label="Start date"
                >
                  <Input
                    aria-describedby={describedBy("startDate", true)}
                    aria-invalid={errors.startDate ? true : undefined}
                    disabled={busy}
                    id={field("start")}
                    onChange={(event) =>
                      update({ ...draft, startDate: event.target.value })
                    }
                    type="date"
                    value={draft.startDate}
                  />
                </FormField>
                <FormField
                  descriptionId={describedBy("endDate", true)}
                  error={errors.endDate}
                  hint="UTC day. Leave empty for one billing interval."
                  inputId={field("end")}
                  label="End date"
                >
                  <Input
                    aria-describedby={describedBy("endDate", true)}
                    aria-invalid={errors.endDate ? true : undefined}
                    disabled={busy}
                    id={field("end")}
                    onChange={(event) =>
                      update({ ...draft, endDate: event.target.value })
                    }
                    type="date"
                    value={draft.endDate}
                  />
                </FormField>
              </div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <label
                    className="text-fg font-semibold"
                    htmlFor={field("renew")}
                  >
                    Renew automatically
                  </label>
                  <p className="text-small text-fg-muted" id={message("renew")}>
                    Always off. Complimentary allocations end on their end date
                    and never renew; extend with a new allocation.
                  </p>
                </div>
                <Switch
                  aria-describedby={message("renew")}
                  checked={false}
                  disabled
                  id={field("renew")}
                />
              </div>
              <FormField
                descriptionId={describedBy("reason", true)}
                error={errors.reason}
                hint={`Recorded in audit history. Up to ${ALLOCATION_REASON_MAX_LENGTH} characters.`}
                inputId={field("reason")}
                label="Reason"
                required
              >
                <Textarea
                  aria-describedby={describedBy("reason", true)}
                  aria-invalid={errors.reason ? true : undefined}
                  aria-required
                  disabled={busy}
                  id={field("reason")}
                  maxLength={ALLOCATION_REASON_MAX_LENGTH}
                  onChange={(event) =>
                    update({ ...draft, reason: event.target.value })
                  }
                  rows={3}
                  value={draft.reason}
                />
              </FormField>
            </ValidatedForm>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle as="h2">Summary</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <AllocationSummaryList rows={summary} />
            <p className="text-small text-fg-muted">
              No payment is collected and no invoice or receipt is issued. The
              backend sets the final entitlement dates and status.
            </p>
            {failure ? (
              <Alert data-allocation-failure="" variant="error">
                {failure}
              </Alert>
            ) : null}
            <Button
              aria-describedby={canSubmit ? undefined : hintId}
              data-intent="allocate"
              disabled={!canSubmit || busy}
              form={formId}
              fullWidth
              loading={pending}
              type="submit"
            >
              Review allocation
            </Button>
            {canSubmit ? null : (
              <FieldHint id={hintId}>
                {onAllocate
                  ? "Plans must load before you can review the allocation."
                  : "Allocation is not available."}
              </FieldHint>
            )}
          </CardContent>
        </Card>
      </div>
      {reviewing ? (
        <ConfirmDialog
          confirmLabel="Continue"
          description="This is a complimentary administrative allocation. No payment is collected and it never renews."
          onCancel={() => setReviewing(null)}
          onConfirm={() => {
            setVerifyError(null);
            setVerifying(reviewing);
            setReviewing(null);
          }}
          open
          title="Review allocation"
          tone="primary"
        >
          <AllocationConfirmContent rows={reviewing.summary} />
        </ConfirmDialog>
      ) : null}
      {verifying ? (
        <AdminStepUpDialog
          action={{
            description:
              "Complimentary administrative allocation · no payment is collected.",
            title: verifying.title,
          }}
          confirmLabel="Allocate subscription"
          confirmTone="primary"
          description="Allocating a subscription needs a fresh check."
          error={verifyError}
          onCancel={() => {
            if (!pending) setVerifying(null);
          }}
          onSubmit={(stepUp) => void submit(verifying, stepUp)}
          open
          pending={pending}
        />
      ) : null}
    </section>
  );
}

function lookupReason<T>(
  lookup: AllocationLookup<T>,
  noun: string,
  permission: string,
): string | undefined {
  switch (lookup.state) {
    case "loading":
      return `Loading ${noun.toLowerCase()}…`;
    case "error":
      return lookup.message;
    case "forbidden":
      return `${noun} need the ${permission} permission.`;
    case "ready":
      return lookup.items.length === 0
        ? `No active ${noun.toLowerCase()} to choose from.`
        : undefined;
  }
}

export function AllocationSummaryList({
  rows,
}: Readonly<{ rows: readonly AllocationSummaryRow[] }>) {
  return (
    <KeyValueList
      items={rows.map((row) => ({
        label: row.label,
        value:
          row.value === NOT_CHOSEN ? (
            <span className="text-fg-subtle font-normal">{row.value}</span>
          ) : (
            <span className="break-words">{row.value}</span>
          ),
      }))}
    />
  );
}

/** Body of the review dialog; exported for tests (portalled dialog). */
export function AllocationConfirmContent({
  rows,
}: Readonly<{ rows: readonly AllocationSummaryRow[] }>) {
  return (
    <div className="grid gap-4" data-allocation-confirm="">
      <AllocationSummaryList rows={rows} />
      <p className="text-small text-fg-muted">
        Next, confirm with a code from your authenticator app.
      </p>
    </div>
  );
}

type LookupOption = Readonly<{
  value: string;
  primary: string;
  secondary?: string;
}>;

/** Selectable result rows (reference person picker) for a lookup. */
export function LookupResults<T>({
  disabled,
  emptyText,
  forbiddenText,
  label,
  lookup,
  name,
  noun,
  onSelect,
  option,
  selected,
}: Readonly<{
  disabled: boolean;
  emptyText: string;
  forbiddenText: string;
  label: string;
  lookup: AllocationLookup<T>;
  name: string;
  noun: string;
  onSelect: (item: T) => void;
  option: (item: T) => LookupOption;
  selected: string;
}>) {
  if (lookup.state === "loading") {
    return <FieldHint>{`Loading ${noun.toLowerCase()}…`}</FieldHint>;
  }
  if (lookup.state === "forbidden") {
    return <Alert variant="warning">{forbiddenText}</Alert>;
  }
  if (lookup.state === "error") {
    return (
      <div className="flex flex-wrap items-center gap-2" role="alert">
        <FieldError>{lookup.message}</FieldError>
        {lookup.onRetry ? (
          <Button onClick={lookup.onRetry} size="sm" variant="secondary">
            Retry
          </Button>
        ) : null}
      </div>
    );
  }
  if (lookup.items.length === 0) {
    return <FieldHint>{emptyText}</FieldHint>;
  }
  return (
    // Reference picker: selectable rows; native radios keep arrow-key
    // navigation and the group's accessible name.
    <fieldset className="grid gap-2">
      <legend className="sr-only">{label}</legend>
      <div className="border-border grid max-h-72 gap-1 overflow-y-auto rounded-lg border p-1.5">
        {lookup.items.map((item) => {
          const row = option(item);
          const checked = selected === row.value;
          return (
            <label
              className="has-[:focus-visible]:outline-focus has-[:checked]:bg-brand-soft hover:bg-surface-2 relative flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
              key={row.value}
            >
              <input
                checked={checked}
                className="sr-only"
                disabled={disabled}
                name={name}
                onChange={() => onSelect(item)}
                type="radio"
                value={row.value}
              />
              <Avatar decorative name={row.primary} size="sm" />
              <span className="grid min-w-0 flex-1">
                <span className="text-small text-fg font-semibold break-words">
                  {row.primary}
                </span>
                {row.secondary ? (
                  <span className="text-caption text-fg-subtle truncate">
                    {row.secondary}
                  </span>
                ) : null}
              </span>
              {checked ? (
                <CheckIcon className="text-brand shrink-0" size="sm" />
              ) : null}
            </label>
          );
        })}
      </div>
      {lookup.truncated ? (
        <FieldHint>Showing the first matches. Refine the search.</FieldHint>
      ) : null}
      {lookup.onLoadMore ? (
        <Button
          className="w-fit"
          disabled={disabled}
          loading={lookup.loadingMore}
          onClick={lookup.onLoadMore}
          size="sm"
          variant="secondary"
        >
          {`Load more ${noun.toLowerCase()}`}
        </Button>
      ) : null}
    </fieldset>
  );
}
