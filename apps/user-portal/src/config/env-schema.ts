import { z } from "zod";

export const userPortalEnvironmentExtensionSchema = z.object({
  NEXT_PUBLIC_GOOGLE_CLIENT_ID: z.string().trim().min(1),
  NEXT_PUBLIC_KYC_TRUSTED_PROVIDER_HOSTS: z
    .string()
    .transform((value) =>
      value
        .split(",")
        .map((host) => host.trim().toLowerCase())
        .filter(Boolean),
    )
    .pipe(
      z
        .array(
          z
            .string()
            .regex(
              /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/,
              "Expected a hostname without a scheme, path, port, or wildcard",
            ),
        )
        .min(1),
    ),
  NEXT_PUBLIC_USER_PORTAL_DESCRIPTION: z.string().trim().min(1),
});
