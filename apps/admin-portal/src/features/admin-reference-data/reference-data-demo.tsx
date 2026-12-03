"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DemoDataScope } from "@/components/integration-status";
import {
  demoListPage,
  matchesDemoQuery,
  parseDemoPage,
} from "../admin-demo-shared/demo-list";
import { referenceDataDemoRows } from "./reference-data-demo-data";
import {
  REFERENCE_DATA_CATEGORIES,
  type ReferenceDataCategory,
} from "./reference-data-model";
import { ReferenceDataScreen } from "./reference-data-screen";

function parseCategory(value: string | null): ReferenceDataCategory {
  return (
    REFERENCE_DATA_CATEGORIES.find((category) => category === value) ??
    "countries"
  );
}

/**
 * Published reference data on a sample catalogue. Tab, search and page live
 * in the URL (`?tab=&q=&page=`); everything is read-only.
 */
export function ReferenceDataDemo() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const category = parseCategory(params.get("tab"));
  const query = (params.get("q") ?? "").slice(0, 100);
  const page = parseDemoPage(params.get("page"));

  function navigate(next: {
    category: ReferenceDataCategory;
    query: string;
    page?: number;
  }) {
    const search = new URLSearchParams();
    if (next.category !== "countries") search.set("tab", next.category);
    if (next.query.trim()) search.set("q", next.query);
    if (next.page && next.page > 1) search.set("page", String(next.page));
    const value = search.toString();
    router.replace(value ? `${pathname}?${value}` : pathname, {
      scroll: false,
    });
  }

  const rows = referenceDataDemoRows[category].filter((row) =>
    matchesDemoQuery(query, row.code, row.name, row.currency),
  );

  return (
    <DemoDataScope>
      <ReferenceDataScreen
        category={category}
        filters={{ query }}
        model={demoListPage(rows, page)}
        onCategoryChange={(next) => navigate({ category: next, query: "" })}
        onFiltersChange={(next) => navigate({ category, query: next.query })}
        onPageChange={(next) => navigate({ category, page: next, query })}
      />
    </DemoDataScope>
  );
}
