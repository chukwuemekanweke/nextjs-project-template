"use client";

import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import { exportQueryOptions } from "./exports.queries";

export const useExport = (exportId: string) =>
  useQuery(exportQueryOptions(useApiClient().exports, exportId));
