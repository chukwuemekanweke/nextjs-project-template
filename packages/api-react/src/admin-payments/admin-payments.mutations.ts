import { ADMIN_STEP_UP_CODE_HEADER } from "@template/api-client";
import type {
  AdminPaymentsClient,
  SetAdminPaymentProviderActivationRequest,
} from "@template/api-client/admin-payments";
import { mutationOptions, type QueryClient } from "@tanstack/react-query";
import { adminPaymentsKeys } from "./admin-payments.keys";

export const setAdminPaymentProviderActivationMutationOptions = (
  client: AdminPaymentsClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    gcTime: 0,
    mutationKey: [...adminPaymentsKeys.providers(), "set-activation"],
    mutationFn: (variables: {
      providerId: string;
      request: SetAdminPaymentProviderActivationRequest;
      stepUpCode: string;
    }) =>
      client.setProviderActivation(
        { providerId: variables.providerId },
        variables.request,
        { headers: { [ADMIN_STEP_UP_CODE_HEADER]: variables.stepUpCode } },
      ),
    onSuccess: () =>
      queryClient?.invalidateQueries({
        queryKey: adminPaymentsKeys.providers(),
      }),
    retry: false,
  });
