export const exportKeys = {
  all: ["exports"] as const,
  detail: (exportId: string) => [...exportKeys.all, exportId] as const,
};
