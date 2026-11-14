'use client';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="route-error" role="alert">
      <span className="eyebrow">Erreur de chargement</span>
      <h2>Le backend local ne répond pas correctement.</h2>
      <p>Vérifiez que CineCopilot API fonctionne sur le port 3001, puis réessayez.</p>
      <button className="primary" onClick={reset}>Réessayer</button>
    </div>
  );
}
