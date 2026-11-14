"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useState } from "react";
import {
  Play,
  Clock3,
  Layers,
  Coins,
  ExternalLink,
  Pencil,
  CheckCircle2,
  CalendarDays,
  Clapperboard,
  ArrowRight,
  Target,
  FileText,
  Send,
  MapPin,
} from "lucide-react";
import { funding, locations, money } from "../data/demo";
import { useDemo } from "./demo-provider";
import { FundingCard } from "./funding-card";
import { CopilotPanel } from "./copilot-panel";
import { FestivalStrategy } from "./festival-strategy";
import { Application } from "./application";
import { Modal } from "./ui/modal";
const LocationMap = dynamic(
  () => import("./location-map").then((m) => m.LocationMap),
  {
    ssr: false,
    loading: () => <div className="map-skeleton">Chargement de la carte…</div>,
  },
);
export function ProjectHero() {
  const { project } = useDemo();
  const [preview, setPreview] = useState(false);
  return (
    <>
      <section className="project-hero">
        <button
          className="project-image"
          aria-label="Voir la présentation du projet"
          onClick={() => setPreview(true)}
        >
          <img
            src="/assets/hero.jpg"
            alt="Architecture tunisienne, photographie d’ambiance du projet"
          />
          <span className="play-button">
            <Play fill="currentColor" size={23} />
          </span>
        </button>
        <div className="hero-copy">
          <h2>{project.title}</h2>
          <p>
            {project.format} <span>·</span> {project.country}
            <span className="tunisia-flag" aria-label="Drapeau tunisien">
              <i />
            </span>
          </p>
          <div className="hero-meta">
            <span>
              <Clock3 />
              {project.duration} min
            </span>
            <span>
              <Layers />
              <b className="stage-badge">{project.stage}</b>
            </span>
            <span>
              <Coins />
              Budget : {money(project.budget)}
            </span>
            <Link href="/projets" className="button project-link">
              Voir le projet <ExternalLink size={16} />
            </Link>
          </div>
        </div>
        <div className="hero-background" aria-hidden="true" />
      </section>
      {preview && (
        <Modal title={project.title} onClose={() => setPreview(false)}>
          <img
            className="project-cover"
            src="/assets/hero.jpg"
            alt="Architecture de Tunisie"
          />
          <p>{project.synopsis}</p>
          <p className="notice">
            Présentation de démonstration. Aucune bande-annonce n’est encore
            associée au projet.
          </p>
          <Link className="button primary" href="/projets">
            Ouvrir la fiche du projet
          </Link>
        </Modal>
      )}
    </>
  );
}
export function Dashboard() {
  const [application, setApplication] = useState(false),
    [selected, setSelected] = useState("tunis");
  return (
    <>
      <ProjectHero />
      <div className="dashboard-grid">
        <div className="dashboard-center">
          <section className="panel opportunities-panel">
            <div className="opportunity-heading">
              <div>
                <h2>Votre projet, vos opportunités</h2>
                <p>
                  Financements, festivals, lieux et partenaires adaptés à votre
                  projet.
                </p>
              </div>
              <Link href="/projets" className="text-link">
                <Pencil size={18} />
                Mettre à jour le projet
              </Link>
            </div>
            <div className="kpi-grid">
              <Link href="/financements" className="kpi cobalt">
                <Coins />
                <div>
                  <strong>12</strong>
                  <span>
                    Opportunités
                    <br />
                    pertinentes
                  </span>
                </div>
              </Link>
              <Link href="/financements?eligible=1" className="kpi blue-grey">
                <CheckCircle2 />
                <div>
                  <strong>8</strong>
                  <span>Éligibles</span>
                </div>
              </Link>
              <Link href="/financements?sort=deadline" className="kpi">
                <CalendarDays />
                <div>
                  <strong>5</strong>
                  <span>
                    Échéances
                    <br />à &lt; 30 jours
                  </span>
                </div>
              </Link>
              <Link href="/financements?sort=score" className="kpi">
                <Clapperboard />
                <div>
                  <strong>92 %</strong>
                  <span>
                    Compatibilité
                    <br />
                    moyenne
                  </span>
                </div>
              </Link>
            </div>
            <div className="section-heading">
              <h3>
                Opportunités de financement <span>(recommandées)</span>
              </h3>
              <Link href="/financements" className="text-link">
                Voir toutes les opportunités <ArrowRight size={16} />
              </Link>
            </div>
            <div className="funding-list">
              {funding.slice(0, 2).map((item) => (
                <FundingCard key={item.id} item={item} />
              ))}
            </div>
            <small className="data-disclaimer">
              Indicateurs et opportunités illustratifs · données non vérifiées
            </small>
          </section>
          <div className="dashboard-bottom">
            <section className="panel next-action">
              <h2>
                <Target />
                Prochaine meilleure action
              </h2>
              <div className="action-body">
                <FileText className="action-document" size={34} />
                <div>
                  <h3>Compléter le dossier de candidature</h3>
                  <p>
                    Il manque le budget détaillé et la note d’intention du
                    réalisateur pour finaliser votre candidature au CNCI
                    (échéance : 15 déc. 2026).
                  </p>
                </div>
                <button
                  className="button primary application-cta"
                  onClick={() => setApplication(true)}
                >
                  <Send size={26} />
                  Préparer ma candidature <ArrowRight size={20} />
                </button>
              </div>
            </section>
            <section className="panel locations-preview">
              <div className="panel-heading">
                <h2>
                  <MapPin />
                  Lieux de tournage <small>(aperçu)</small>
                </h2>
                <Link href="/carte" className="text-link">
                  Ouvrir la carte <ArrowRight size={15} />
                </Link>
              </div>
              <div className="preview-map-grid">
                <LocationMap selected={selected} onSelect={setSelected} />
                <div className="location-photos">
                  {locations.slice(1).map((location) => (
                    <button
                      key={location.id}
                      className={selected === location.id ? "selected" : ""}
                      onClick={() => setSelected(location.id)}
                      aria-label={"Sélectionner la photo de " + location.name}
                      title={location.name}
                    >
                      <img src={location.image} alt={location.name} />
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </div>
        <aside className="dashboard-right">
          <CopilotPanel />
          <FestivalStrategy />
        </aside>
      </div>
      {application && <Application onClose={() => setApplication(false)} />}
    </>
  );
}
