"use client";
import Link from "next/link";
import { useState } from "react";
import { Clapperboard, ArrowRight, Trophy, Check } from "lucide-react";
import { steps } from "../data/demo";
export function FestivalStrategy({ detailed = false }: { detailed?: boolean }) {
  const [step, setStep] = useState(1),
    [touched, setTouched] = useState(detailed);
  return (
    <section className="panel festival-strategy">
      <div className="panel-heading">
        <h2>
          <Clapperboard size={26} />
          Stratégie festivals
        </h2>
        {!detailed && (
          <Link className="text-link" href="/festivals">
            Voir la stratégie détaillée <ArrowRight size={15} />
          </Link>
        )}
      </div>
      <div className="festival-timeline">
        {steps.map((item, index) => (
          <button
            key={item.title}
            className={
              index === step ? "selected" : index < step ? "completed" : ""
            }
            onClick={() => {
              setStep(index);
              setTouched(true);
            }}
            aria-pressed={step === index}
          >
            <span className="timeline-dot">
              {index < step ? (
                <Check size={12} />
              ) : index === step ? (
                <i />
              ) : null}
            </span>
            <strong>{item.title}</strong>
            <small>{item.date}</small>
          </button>
        ))}
      </div>
      {touched && (
        <div className="timeline-detail" aria-live="polite">
          <strong>{steps[step].title}</strong>
          <p>{steps[step].detail}</p>
        </div>
      )}
      <div className="recommendation">
        <h3>
          <Trophy size={20} />
          Recommandation principale
        </h3>
        <p>
          Prioriser les festivals documentaires méditerranéens pour maximiser la
          visibilité et les opportunités de coproduction.
        </p>
      </div>
      {detailed && (
        <p className="notice">
          Calendrier indicatif de démonstration. Vérifiez les règlements, dates
          et conflits de première avant toute soumission.
        </p>
      )}
    </section>
  );
}
