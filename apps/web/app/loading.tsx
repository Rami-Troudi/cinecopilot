export default function Loading() {
  return (
    <div className="route-loading" role="status" aria-live="polite">
      <span className="loading-pulse" />
      Chargement du workspace…
    </div>
  );
}
