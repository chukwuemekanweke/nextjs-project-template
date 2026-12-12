"use client";

import { isApiError } from "@template/api-client";
import {
  SubmitButton,
  TextField,
  ValidatedForm,
  applyBackendValidation,
  useValidatedForm,
} from "@template/forms";
import { useId, useMemo, useState, type ReactNode } from "react";
import { Controller, useFieldArray, type FieldPath } from "react-hook-form";
import { AdminPageHeader } from "@/components/integration-status";
import {
  Alert,
  Button,
  CloseIcon,
  Drawer,
  FieldError,
  FieldHint,
  FormField,
  IconButton,
  Input,
  PencilIcon,
  PlusIcon,
  Select,
  Switch,
  Textarea,
  TrashIcon,
  type TableColumn,
} from "@template/ui-core";
import {
  AdminForbidden,
  AdminListCard,
  AdminStepUpDialog,
  describeAdminActionFailure,
  isStepUpFailure,
  type StepUpSubmission,
} from "@/components/admin-patterns";
import {
  UNAVAILABLE_ACTION_DESCRIPTION,
  optionsUnavailableText,
  readyOptions,
  type AdminListState,
  type AdminOptionsState,
} from "../admin-billing-shared/billing-model";
import {
  BillingListTable,
  BillingStatusBadge,
  NotAvailable,
  UnavailableActionHint,
} from "../admin-billing-shared/billing-sections";
import {
  PLAN_CODE_MAX_LENGTH,
  PLAN_DESCRIPTION_MAX_LENGTH,
  PLAN_FEATURES_MAX,
  PLAN_FEATURE_MAX_LENGTH,
  PLAN_INTERVALS,
  PLAN_NAME_MAX_LENGTH,
  PLAN_REASON_MAX_LENGTH,
  PRICE_FIELD,
  describePlanStatus,
  offeredIntervals,
  planActivationCopy,
  planBackendAliases,
  planFormDefaults,
  planFormSchema,
  planIntentFromValues,
  planPriceLines,
  type AdminPlan,
  type PlanActivationIntent,
  type PlanEditorMode,
  type PlanFormContext,
  type PlanFormValues,
  type PlanIntent,
} from "./plans-model";

/*
 * Plans table and editor drawer (reference `AdminPlans*`). Saving and
 * (de)activation are privileged: each asks for a fresh authenticator code
 * and an audit reason (`AdminStepUpDialog`), then calls the caller's
 * handler, which performs the request once. Failures are shown in place —
 * a rejected code keeps the confirmation open, field problems return to the
 * form — and nothing is reported as saved until the backend confirms it.
 */

export const PLANS_PAGE_TITLE = "Plans";

type EditorTarget =
  Readonly<{ mode: "create" }> | Readonly<{ mode: "edit"; plan: AdminPlan }>;

export type SavePlanHandler = (
  intent: PlanIntent,
  stepUp: StepUpSubmission,
) => Promise<void>;
export type SetPlanActivationHandler = (
  intent: PlanActivationIntent,
  stepUp: StepUpSubmission,
) => Promise<void>;

const REASON = {
  hint: "Recorded in the plan's audit history.",
  label: "Reason",
  maxLength: PLAN_REASON_MAX_LENGTH,
  required: true,
} as const;

export function PlansScreen({
  createUnavailableReason,
  currencyDecimalPlaces,
  currencyOptions,
  notice,
  onRetry,
  onSavePlan,
  onSetActivation,
  state,
}: Readonly<{
  /** Why a new plan can't be created here, when it can't. */
  createUnavailableReason?: string;
  /**
   * Authoritative decimal places by currency id (currency directory); a
   * missing id falls back to `Intl`'s ISO 4217 precision.
   */
  currencyDecimalPlaces?: ReadonlyMap<string, number | null>;
  /** Currencies a new plan may use (value: currency id, label: code). */
  currencyOptions?: AdminOptionsState;
  /** Feedback from the caller, for example a confirmed save. */
  notice?: ReactNode;
  onRetry?: () => void;
  /** Resolves once the backend confirmed the save; rejects with its error. */
  onSavePlan?: SavePlanHandler;
  onSetActivation?: SetPlanActivationHandler;
  state: AdminListState<AdminPlan>;
}>) {
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  const [activation, setActivation] = useState<PlanActivationIntent | null>(
    null,
  );
  const [activationPending, setActivationPending] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);
  const [editorBusy, setEditorBusy] = useState(false);
  const createHintId = useId();

  if (state.state === "forbidden") {
    return (
      <AdminForbidden
        permission={state.permission}
        requestDetails={state.requestDetails}
        resourceLabel="Plans"
      />
    );
  }

  const editorTitle =
    editor?.mode === "edit" ? `Edit ${editor.plan.name}` : "New plan";
  const createReason =
    createUnavailableReason ??
    (onSavePlan ? undefined : UNAVAILABLE_ACTION_DESCRIPTION);

  async function confirmActivation(stepUp: StepUpSubmission) {
    if (!activation || !onSetActivation || activationPending) return;
    setActivationPending(true);
    setActivationError(null);
    try {
      await onSetActivation(activation, stepUp);
      setActivation(null);
    } catch (error) {
      setActivationError(describeAdminActionFailure(error).message);
    } finally {
      setActivationPending(false);
    }
  }

  const activationCopy = activation ? planActivationCopy(activation) : null;

  return (
    <section className="grid gap-5 md:gap-6">
      <AdminPageHeader
        actions={
          <div className="grid justify-items-end gap-1">
            <Button
              aria-describedby={createReason ? createHintId : undefined}
              disabled={Boolean(createReason)}
              leadingIcon={<PlusIcon />}
              onClick={() => setEditor({ mode: "create" })}
            >
              New plan
            </Button>
            {createReason ? (
              <UnavailableActionHint id={createHintId}>
                {createReason}
              </UnavailableActionHint>
            ) : null}
          </div>
        }
        description="The plans customers can buy and admins can allocate."
        title={PLANS_PAGE_TITLE}
      />
      {notice}
      <AdminListCard hideTitle title="All plans">
        <BillingListTable
          caption="Plans"
          columns={planColumns({
            onEdit: onSavePlan
              ? (plan) => setEditor({ mode: "edit", plan })
              : undefined,
            onToggleActivation: onSetActivation
              ? (plan) => {
                  setActivationError(null);
                  setActivation({ isActive: !plan.isActive, plan });
                }
              : undefined,
          })}
          emptyDescription="Create a plan to offer it to customers."
          emptyTitle="No plans yet"
          keyField={(plan) => plan.id}
          loadingLabel="Loading plans"
          onRetry={onRetry}
          paged={false}
          state={state}
        />
      </AdminListCard>
      <Drawer
        className="w-full md:w-[460px]"
        onOpenChange={(open) => {
          if (!open && !editorBusy) setEditor(null);
        }}
        open={editor !== null}
        side="right"
        title={editorTitle}
      >
        {editor ? (
          <PlanEditor
            currencyDecimalPlaces={currencyDecimalPlaces}
            currencyOptions={currencyOptions}
            key={editor.mode === "edit" ? editor.plan.id : "new"}
            onBusyChange={setEditorBusy}
            onCancel={() => setEditor(null)}
            onSubmit={
              onSavePlan
                ? async (intent, stepUp) => {
                    await onSavePlan(intent, stepUp);
                    setEditor(null);
                  }
                : undefined
            }
            plan={editor.mode === "edit" ? editor.plan : undefined}
            title={editorTitle}
          />
        ) : null}
      </Drawer>
      {activation && activationCopy ? (
        <AdminStepUpDialog
          action={{
            description: activationCopy.description,
            title: activationCopy.title,
          }}
          confirmLabel={activationCopy.confirmLabel}
          confirmTone={activationCopy.tone}
          description="Changing which plans are on sale needs a fresh check."
          error={activationError}
          onCancel={() => {
            if (!activationPending) setActivation(null);
          }}
          onSubmit={(stepUp) => void confirmActivation(stepUp)}
          open
          pending={activationPending}
          reason={REASON}
        />
      ) : null}
    </section>
  );
}

export function planColumns({
  onEdit,
  onToggleActivation,
}: Readonly<{
  onEdit?: (plan: AdminPlan) => void;
  onToggleActivation?: (plan: AdminPlan) => void;
}> = {}): TableColumn<AdminPlan>[] {
  return [
    {
      cell: (plan) => (
        <div>
          <span className="text-fg font-semibold">{plan.name}</span>
          <div className="text-caption text-fg-subtle font-mono">
            {plan.code}
          </div>
        </div>
      ),
      header: "Plan",
    },
    {
      cell: (plan) => {
        const [first, ...rest] = planPriceLines(plan);
        if (!first) return <NotAvailable label="No prices" />;
        return (
          <div>
            <span className="text-fg">{first}</span>
            {rest.map((line) => (
              <div className="text-caption text-fg-subtle" key={line}>
                {line}
              </div>
            ))}
          </div>
        );
      },
      header: "Price",
    },
    { cell: (plan) => plan.currencyCode, header: "Currency" },
    {
      cell: (plan) => (
        <BillingStatusBadge status={describePlanStatus(plan.isActive)} />
      ),
      header: "Status",
    },
    {
      align: "right",
      cell: (plan) =>
        plan.subscriberCount === null ? (
          <NotAvailable />
        ) : (
          new Intl.NumberFormat("en-US").format(plan.subscriberCount)
        ),
      header: "Subscribers",
    },
    {
      align: "right",
      cell: (plan) => (
        <div className="flex flex-wrap justify-end gap-2">
          {onToggleActivation ? (
            <Button
              onClick={() => onToggleActivation(plan)}
              size="sm"
              variant={plan.isActive ? "ghost" : "secondary"}
            >
              {plan.isActive ? "Deactivate" : "Activate"}
              <span className="sr-only"> {plan.name}</span>
            </Button>
          ) : null}
          <Button
            disabled={!onEdit}
            leadingIcon={<PencilIcon />}
            onClick={() => onEdit?.(plan)}
            size="sm"
            variant="secondary"
          >
            Edit<span className="sr-only"> {plan.name}</span>
          </Button>
        </div>
      ),
      header: "Actions",
      hideHeader: true,
      mobileLabel: "",
    },
  ];
}

const FIELD_NAMES: readonly FieldPath<PlanFormValues>[] = [
  "code",
  "currencyId",
  "description",
  "features",
  "monthlyPrice",
  "name",
  "yearlyPrice",
];

/**
 * Drawer content: heading, the editor form, its footer and the save
 * confirmation. Exported so tests can render it without the drawer.
 */
export function PlanEditor({
  currencyDecimalPlaces,
  currencyOptions,
  onBusyChange,
  onCancel,
  onSubmit,
  plan,
  title,
}: Readonly<{
  currencyDecimalPlaces?: ReadonlyMap<string, number | null>;
  currencyOptions?: AdminOptionsState;
  onBusyChange?: (busy: boolean) => void;
  onCancel: () => void;
  /** Resolves when the backend confirmed the save; rejects with its error. */
  onSubmit?: SavePlanHandler;
  /** The plan being edited; omitted for a new plan. */
  plan?: AdminPlan;
  title: string;
}>) {
  const id = useId();
  const mode: PlanEditorMode = plan ? "edit" : "create";
  const options = readyOptions(currencyOptions);
  // Currency options and required intervals are fixed when the editor opens.
  const [openContext] = useState<PlanFormContext>(() => {
    const codes = new Map(
      options.map((option) => [option.value, option.label]),
    );
    if (plan) codes.set(plan.currencyId, plan.currencyCode);
    return {
      currencyCodeFor: (currencyId) => codes.get(currencyId),
      mode,
      requiredIntervals: plan ? offeredIntervals(plan) : undefined,
    };
  });
  // The currency directory may load after the editor opens; validation uses
  // the latest authoritative precision (the resolver follows the schema).
  const context = useMemo<PlanFormContext>(
    () => ({
      ...openContext,
      decimalPlacesFor: (currencyId) => currencyDecimalPlaces?.get(currencyId),
    }),
    [currencyDecimalPlaces, openContext],
  );
  const schema = useMemo(() => planFormSchema(context), [context]);
  const form = useValidatedForm<PlanFormValues>(schema, {
    defaultValues: planFormDefaults(
      plan,
      options.length === 1 ? options[0]?.value : "",
      plan ? currencyDecimalPlaces?.get(plan.currencyId) : undefined,
    ),
  });
  const features = useFieldArray({ control: form.control, name: "features" });
  const [intent, setIntent] = useState<PlanIntent | null>(null);
  const [pending, setPending] = useState(false);
  const [stepUpError, setStepUpError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const formId = `${id}-form`;
  const hintId = `${id}-save-hint`;
  const currencyId = form.watch("currencyId");
  const currencyCode = context.currencyCodeFor(currencyId);
  const currencyReason =
    mode === "create"
      ? optionsUnavailableText(currencyOptions, "Currencies")
      : undefined;
  const { errors } = form.formState;

  function setBusy(busy: boolean) {
    setPending(busy);
    onBusyChange?.(busy);
  }

  function review(values: PlanFormValues) {
    setFormError(null);
    const next = planIntentFromValues(values, { ...context, planId: plan?.id });
    if (!next) {
      setFormError("Check the prices and currency, then try again.");
      return;
    }
    setStepUpError(null);
    setIntent(next);
  }

  async function confirm(stepUp: StepUpSubmission) {
    if (!intent || !onSubmit || pending) return;
    setBusy(true);
    setStepUpError(null);
    try {
      await onSubmit(intent, stepUp);
    } catch (error) {
      const failure = describeAdminActionFailure(error);
      if (isStepUpFailure(failure.category)) {
        setStepUpError(failure.message);
        return;
      }
      setIntent(null);
      setFormError(
        reportFailure(error, intent, mode, form.setError) ?? failure.message,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col" data-plan-editor={mode}>
      <div className="border-border flex items-center justify-between gap-3 border-b px-4 py-3.5 md:px-6">
        <h2 className="text-h3 text-fg">{title}</h2>
        <IconButton
          disabled={pending}
          icon={<CloseIcon />}
          label="Close plan editor"
          onClick={onCancel}
          variant="ghost"
        />
      </div>
      <ValidatedForm
        className="grid flex-1 content-start gap-4 overflow-y-auto px-4 py-4 md:px-6"
        form={form}
        id={formId}
        onSubmit={review}
      >
        {formError ? <Alert variant="error">{formError}</Alert> : null}
        <TextField<PlanFormValues>
          disabled={pending}
          label="Name"
          maxLength={PLAN_NAME_MAX_LENGTH}
          name="name"
          required
        />
        <TextField<PlanFormValues>
          className="font-mono"
          disabled={pending}
          hint={
            mode === "edit"
              ? "Codes can't change after creation."
              : "Letters, digits, hyphens and underscores. It can't change later."
          }
          label="Code"
          maxLength={PLAN_CODE_MAX_LENGTH}
          name="code"
          readOnly={mode === "edit"}
          required={mode === "create"}
        />
        <FormField
          descriptionId={`${id}-description-message`}
          error={errors.description?.message}
          inputId={`${id}-description`}
          label="Description"
        >
          <Textarea
            {...form.register("description")}
            aria-describedby={
              errors.description ? `${id}-description-message` : undefined
            }
            aria-invalid={errors.description ? true : undefined}
            disabled={pending}
            id={`${id}-description`}
            maxLength={PLAN_DESCRIPTION_MAX_LENGTH}
            rows={2}
          />
        </FormField>
        <FormField
          descriptionId={`${id}-currency-message`}
          error={errors.currencyId?.message}
          hint={
            mode === "edit" ? "A plan's currency can't change." : currencyReason
          }
          inputId={`${id}-currency`}
          label="Currency"
          required={mode === "create"}
        >
          {mode === "edit" ? (
            <Input
              aria-describedby={`${id}-currency-message`}
              id={`${id}-currency`}
              readOnly
              value={plan?.currencyCode ?? ""}
            />
          ) : (
            <Select
              {...form.register("currencyId")}
              aria-describedby={
                errors.currencyId || currencyReason
                  ? `${id}-currency-message`
                  : undefined
              }
              aria-invalid={errors.currencyId ? true : undefined}
              disabled={pending || Boolean(currencyReason)}
              id={`${id}-currency`}
            >
              <option value="">Choose a currency</option>
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <fieldset className="grid gap-1.5">
          <legend className="text-label text-fg mb-1.5 font-medium">
            Prices
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {PLAN_INTERVALS.map((interval) => (
              <TextField<PlanFormValues>
                disabled={pending}
                inputMode="decimal"
                key={interval}
                label={`${interval} price${currencyCode ? ` (${currencyCode})` : ""}`}
                name={PRICE_FIELD[interval]}
                required={context.requiredIntervals?.includes(interval)}
              />
            ))}
          </div>
          <FieldHint>
            {mode === "edit"
              ? "Billing intervals the plan already offers keep a price; you can add one."
              : "Leave an interval empty to not offer it. Zero is a valid price."}
          </FieldHint>
        </fieldset>
        <fieldset className="grid gap-2">
          <legend className="text-label text-fg mb-1.5 font-medium">
            Features
          </legend>
          {features.fields.map((field, index) => {
            const message = errors.features?.[index]?.value?.message;
            const messageId = `${id}-feature-${index}-message`;
            return (
              <div className="grid gap-1" key={field.id}>
                <div className="flex items-center gap-2">
                  <Input
                    {...form.register(`features.${index}.value`)}
                    aria-describedby={message ? messageId : undefined}
                    aria-invalid={message ? true : undefined}
                    aria-label={`Feature ${index + 1}`}
                    disabled={pending}
                    maxLength={PLAN_FEATURE_MAX_LENGTH}
                  />
                  <IconButton
                    disabled={pending}
                    icon={<TrashIcon />}
                    label={`Remove feature ${index + 1}`}
                    onClick={() => features.remove(index)}
                    variant="ghost"
                  />
                </div>
                {message ? (
                  <FieldError id={messageId}>{message}</FieldError>
                ) : null}
              </div>
            );
          })}
          {errors.features?.message ? (
            <FieldError>{errors.features.message}</FieldError>
          ) : null}
          <Button
            className="w-fit"
            disabled={pending || features.fields.length >= PLAN_FEATURES_MAX}
            leadingIcon={<PlusIcon />}
            onClick={() => features.append({ value: "" })}
            size="sm"
            variant="ghost"
          >
            Add feature
          </Button>
        </fieldset>
        {mode === "create" ? (
          <Controller
            control={form.control}
            name="isActive"
            render={({ field }) => (
              <div className="flex items-center justify-between gap-4">
                <div>
                  <label
                    className="text-fg font-semibold"
                    htmlFor={`${id}-active`}
                  >
                    Active
                  </label>
                  <p
                    className="text-small text-fg-muted"
                    id={`${id}-active-message`}
                  >
                    Inactive plans can&apos;t be bought or allocated.
                  </p>
                </div>
                <Switch
                  aria-describedby={`${id}-active-message`}
                  checked={field.value}
                  disabled={pending}
                  id={`${id}-active`}
                  onCheckedChange={field.onChange}
                />
              </div>
            )}
          />
        ) : (
          <p className="text-small text-fg-muted">
            {`This plan is ${plan?.isActive ? "active" : "inactive"}. Use Activate or Deactivate in the plans list to change it.`}
          </p>
        )}
        <div className="border-border -mx-4 mt-auto grid gap-2 border-t px-4 pt-3.5 md:-mx-6 md:px-6">
          <div className="flex flex-wrap justify-end gap-3 max-sm:*:flex-auto">
            <Button disabled={pending} onClick={onCancel} variant="ghost">
              Cancel
            </Button>
            <SubmitButton
              aria-describedby={onSubmit ? undefined : hintId}
              data-intent={mode === "edit" ? "update" : "create"}
              disabled={!onSubmit}
              pending={pending}
            >
              Save plan
            </SubmitButton>
          </div>
          {onSubmit ? null : (
            <UnavailableActionHint id={hintId}>
              {UNAVAILABLE_ACTION_DESCRIPTION}
            </UnavailableActionHint>
          )}
        </div>
      </ValidatedForm>
      <AdminStepUpDialog
        action={{
          description:
            mode === "create"
              ? "The plan is created with these prices and features."
              : "Customers see the new name, prices and features on their next purchase.",
          title:
            mode === "create" ? "Create plan" : `Save changes to ${plan?.name}`,
        }}
        confirmLabel="Save plan"
        confirmTone="primary"
        description="Changing what customers can buy needs a fresh check."
        error={stepUpError}
        onCancel={() => {
          if (!pending) setIntent(null);
        }}
        onSubmit={(stepUp) => void confirm(stepUp)}
        open={intent !== null}
        pending={pending}
        reason={REASON}
      />
    </div>
  );
}

/**
 * Puts a rejected save's problems on the form: backend validation on its
 * fields, a duplicate code on Code, an unknown currency on Currency.
 * Branches on the problem `code`; the status is the fallback for a missing
 * or unknown code, so a concurrency conflict is never shown as a duplicate.
 * Returns a general message when something could not be placed on a field.
 */
function reportFailure(
  error: unknown,
  intent: PlanIntent,
  mode: PlanEditorMode,
  setError: Parameters<typeof applyBackendValidation<PlanFormValues>>[1],
): string | null {
  if (!isApiError(error)) return null;
  const code = error.code;
  const known = (expected: string, status: number) =>
    code === expected ||
    ((!code || isGenericCode(code)) && error.status === status);
  if (code === "concurrency_conflict") {
    return "This plan was changed by someone else. Close the editor and reload the plans.";
  }
  if (mode === "create" && known("subscription_plan_code_conflict", 409)) {
    setError("code", {
      message: "A plan with this code already exists. Choose another code.",
      type: "server",
    });
    return null;
  }
  if (mode === "create" && known("currency_not_found", 422)) {
    setError("currencyId", {
      message: "This currency isn't available for plans.",
      type: "server",
    });
    return null;
  }
  if (mode === "edit" && known("subscription_plan_not_found", 404)) {
    return "This plan no longer exists. Close the editor and reload the plans.";
  }
  if (Object.keys(error.validationErrors).length === 0) return null;
  const general = applyBackendValidation<PlanFormValues>(
    error,
    setError,
    FIELD_NAMES,
    planBackendAliases(intent) as Record<string, FieldPath<PlanFormValues>>,
  );
  return general.length > 0
    ? `The plan was not saved: ${general.join(" ")}`
    : "The plan was not saved. Correct the highlighted fields.";
}

/** The backend's generic code for a status, carrying no specific cause. */
function isGenericCode(code: string): boolean {
  return ["conflict", "not_found", "unprocessable_entity"].includes(code);
}
