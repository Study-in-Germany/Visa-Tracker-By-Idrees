"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import PageHeader from "@/components/ui/PageHeader";
import Icon from "@/components/ui/Icon";
import CampaignTable from "@/components/admin/email/CampaignTable";
import HeaderFilters, { FilterGroup } from "@/components/admin/email/HeaderFilters";
import { STATUS_META } from "@/components/admin/email/shared";
import { useApi } from "@/hooks/useApi";

type F = { status: string };
const EMPTY: F = { status: "" };

function Inner() {
  const q = useSearchParams().get("q") ?? "";
  const settings = useApi<{ limits: { timezone: string } }>("/api/admin/email/settings");
  const [f, setF] = useState<F>({ status: useSearchParams().get("status") ?? "" });
  return (
    <>
      <PageHeader title="Campaigns" actions={<Link href="/admin/email/compose" className="btn-primary"><Icon name="plus" size={14} /> Create Broadcast</Link>} />
      <HeaderFilters value={f} empty={EMPTY} activeCount={f.status ? 1 : 0} onApply={setF}>
        {(d, set) => <FilterGroup label="Status" value={d.status} onChange={(status) => set({ status })} options={[{ v: "", l: "All" }, ...Object.entries(STATUS_META).map(([v, m]) => ({ v, l: m.label }))]} />}
      </HeaderFilters>
      <CampaignTable q={q} status={f.status} timezone={settings.data?.limits.timezone} />
    </>
  );
}

export default function CampaignsPage() {
  return <Suspense fallback={null}><Inner /></Suspense>;
}
