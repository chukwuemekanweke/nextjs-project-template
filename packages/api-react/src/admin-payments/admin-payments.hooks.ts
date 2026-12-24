"use client";

import type {
  AdminPaymentDetailQuery,
  AdminPaymentsListQuery,
} from "@template/api-client/admin-payments";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  adminPaymentDetailQueryOptions,
  adminPaymentProvidersQueryOptions,
  adminPaymentsListQueryOptions,
} from "./admin-payments.queries";
import { setAdminPaymentProviderActivationMutationOptions } from "./admin-payments.mutations";

export const useAdminPaymentsList = (query: AdminPaymentsListQuery) =>
  useInfiniteQuery(
    adminPaymentsListQueryOptions(useApiClient().adminPayments, query),
  );

export const useAdminPaymentDetail = (
  paymentId: string,
  query: AdminPaymentDetailQuery = {},
) =>
  useQuery(
    adminPaymentDetailQueryOptions(
      useApiClient().adminPayments,
      paymentId,
      query,
    ),
  );

export const useAdminPaymentProviders = () =>
  useQuery(adminPaymentProvidersQueryOptions(useApiClient().adminPayments));

export function useSetAdminPaymentProviderActivation() {
  const client = useApiClient().adminPayments;
  return useMutation(
    setAdminPaymentProviderActivationMutationOptions(client, useQueryClient()),
  );
}
