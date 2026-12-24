import {
  exportsOperations,
  type ExportsClient,
} from "@template/api-client/exports";
import { getQueryOptions } from "../query-client/get-query-options";
import { isUuid } from "../utils/uuid";
import { exportKeys } from "./exports.keys";

export const exportQueryOptions = (client: ExportsClient, exportId: string) =>
  getQueryOptions(exportsOperations.get, {
    enabled: isUuid(exportId),
    queryKey: exportKeys.detail(exportId),
    queryFn: ({ signal }) => client.get({ exportId }, { signal }),
    refetchInterval: (query) => {
      if (query.state.error) return false;
      const status = query.state.data?.status;
      return status === "Pending" || status === "Processing" ? 5000 : false;
    },
    refetchIntervalInBackground: false,
  });
