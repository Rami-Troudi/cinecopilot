"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="page-content">
      <h2>Your workspace could not be loaded.</h2>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
