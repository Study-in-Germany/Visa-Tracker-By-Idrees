"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import PageHeader from "@/components/ui/PageHeader";
import Icon from "@/components/ui/Icon";
import ManageAdministrators from "@/components/admin/security/ManageAdministrators";

function Inner({ isSuper }: { isSuper: boolean }) {
  const search = useSearchParams().get("q") ?? "";
  const [nonce, setNonce] = useState(0);
  return (
    <>
      <PageHeader
        title="Administrators"
        description="Manage administrator accounts and access."
        actions={<button type="button" className="btn-primary" onClick={() => setNonce((n) => n + 1)}><Icon name="plus" size={14} /> Add Administrator</button>}
      />
      <ManageAdministrators isSuper={isSuper} search={search} addNonce={nonce} />
    </>
  );
}

export default function AdministratorsView({ isSuper }: { isSuper: boolean }) {
  return <Suspense fallback={null}><Inner isSuper={isSuper} /></Suspense>;
}
