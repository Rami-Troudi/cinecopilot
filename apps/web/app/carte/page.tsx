import { Suspense } from "react";
import { MapPage } from "../../components/workspace-pages";
export default function Page() {
  return (
    <Suspense fallback={<div className="page-content">Chargement…</div>}>
      <MapPage />
    </Suspense>
  );
}
