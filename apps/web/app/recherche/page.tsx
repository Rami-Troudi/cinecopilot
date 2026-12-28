import { Suspense } from "react";
import { SearchPage } from "../../components/workspace-pages";
export default function Page() {
  return (
    <Suspense fallback={<div className="page-content">Loading…</div>}>
      <SearchPage />
    </Suspense>
  );
}
