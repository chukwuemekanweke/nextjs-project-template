"use client";
import type {
  AdminKycListQuery,
  AdminKycSummaryQuery,
} from "@template/api-client/admin-kyc";
import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  adminKycDetailQueryOptions,
  adminKycListQueryOptions,
  adminKycSummaryQueryOptions,
} from "./admin-kyc.queries";
export const useAdminKycList = (query: AdminKycListQuery) =>
  useQuery(adminKycListQueryOptions(useApiClient().adminKyc, query));
export const useAdminKycSummary = (query: AdminKycSummaryQuery) =>
  useQuery(adminKycSummaryQueryOptions(useApiClient().adminKyc, query));
export const useAdminKycDetail = (id: string) =>
  useQuery(adminKycDetailQueryOptions(useApiClient().adminKyc, id));
