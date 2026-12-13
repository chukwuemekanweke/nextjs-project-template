export const referenceDataKeys = {
  all: ["reference-data"] as const,
  countries: () => [...referenceDataKeys.all, "countries"] as const,
  currencies: () => [...referenceDataKeys.all, "currencies"] as const,
  languages: () => [...referenceDataKeys.all, "languages"] as const,
};
