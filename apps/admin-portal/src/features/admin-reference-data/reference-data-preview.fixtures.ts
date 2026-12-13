import type { ReferenceDataModel } from "./reference-data-model";
export const referenceDataPreview: ReferenceDataModel = {
  page: 1,
  pageSize: 20,
  rows: [
    {
      code: "NG",
      dialCode: "+234",
      flagUrl: "https://cdn.example.test/flags/ng.svg",
      id: "fixture-ng",
      name: "Nigeria",
    },
    {
      code: "GH",
      dialCode: "+233",
      id: "fixture-gh",
      name: "Ghana",
    },
  ],
  state: "ready",
  totalItems: 2,
  totalPages: 1,
};
