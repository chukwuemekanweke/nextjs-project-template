"use client";

import type {
  AdminPaymentDetailQuery,
  AdminPaymentsListQuery,
} from "@template/api-client/admin-payments";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  adminPaymentDetailQueryOptions,
  adminPaymentProvidersQueryOptions,
  adminPaymentsListQueryOptions,
} from "./admin-payments.queries";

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
