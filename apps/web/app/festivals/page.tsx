import { Suspense } from "react";
import { FestivalsPage } from "../../components/workspace-pages";
export default function Page() {
  return (
    <Suspense fallback={<div className="page-content">Loading…</div>}>
      <FestivalsPage />
    </Suspense>
  );
}
