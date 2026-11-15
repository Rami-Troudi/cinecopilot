import { Suspense } from "react";
import { NetworkPage } from "../../components/workspace-pages";
export default function Page() {
  return (
    <Suspense fallback={<div className="page-content">Chargement…</div>}>
      <NetworkPage />
    </Suspense>
  );
}
