"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PageHeader from "@/components/ui/PageHeader";
import { ErrorState, Skeleton } from "@/components/ui/States";
import Composer from "@/components/admin/email/Composer";
import { apiFetch, jsonInit } from "@/lib/api";

function ComposeInner() {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get("id");
  const template = params.get("template");
  const creating = useRef(false);
  const [error, setError] = useState<Error | null>(null);

  // /compose with no id creates a blank draft (or one from a template) and continues editing it.
  useEffect(() => {
    if (id || creating.current) return;
    creating.current = true;
    const system = template?.startsWith("sys:") ? template.slice(4) : undefined;
    apiFetch<{ id: string }>("/api/admin/email/campaigns", jsonInit("POST", system ? { templateKey: system } : {}))
      .then((r) => router.replace(`/admin/email/compose?id=${r.id}${template && !system ? `&template=${encodeURIComponent(template)}` : ""}`))
      .catch((e) => setError(e));
  }, [id, template, router]);

  if (error) return <ErrorState error={error} />;
  if (!id) return <div className="space-y-3 p-4"><Skeleton className="h-12 w-full" /><Skeleton className="h-[60vh] w-full" /></div>;
  return <Composer key={id} campaignId={id} initialTemplate={template && !template.startsWith("sys:") ? template : null} />;
}

export default function ComposePage() {
  return (
    <>
      <PageHeader title="Create Broadcast" />
      <div className="-mx-3 -mb-4 sm:-mx-4 lg:-mx-6">
        <Suspense fallback={<Skeleton className="h-[60vh] w-full" />}>
          <ComposeInner />
        </Suspense>
      </div>
    </>
  );
}
