"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useState } from "react";
import { locations, money } from "../data/demo";
import { localDate, matchCall, sampleFunding } from "../lib/workspace";
import { useWorkspace } from "./workspace-provider";
import { FundingCard } from "./funding-card";
import { ActionPlan } from "./action-plan";
import { FestivalStrategy } from "./festival-strategy";
import { Application } from "./application";
const LocationMap = dynamic(
  () => import("./location-map").then((m) => m.LocationMap),
  {
    ssr: false,
    loading: () => <div className="map-skeleton">Loading the map…</div>,
  },
);
export function ProjectHero() {
  const { project } = useWorkspace();
  const facts = [
    project.format,
    project.country,
    project.duration ? project.duration + " min" : "Running time to enter",
    project.stage,
    project.budget ? "Budget " + money(project.budget) : "Budget to enter",
  ].filter(Boolean);
  return (
    <section className="project-hero">
      <h1>{project.title}</h1>
      <ul className="hero-meta">
        {facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
      <Link href="/projets" className="text-link">
        Edit the profile
      </Link>
    </section>
  );
}
export function Dashboard() {
  const { catalog, project, documents, work } = useWorkspace();
  const funds = [...catalog.funding].sort(
    (a, b) =>
      Number(matchCall(b, project).eligible) -
        Number(matchCall(a, project).eligible) ||
      a.deadline.localeCompare(b.deadline),
  );
  const soon = new Date();
  soon.setDate(soon.getDate() + 30);
  const today = localDate();
  const cutoff = localDate(soon);
  const due = funds.filter(
    (item) => item.deadline >= today && item.deadline <= cutoff,
  );
  const outstanding = Object.values(documents).filter(
    (status) => status !== "Ready",
  ).length;
  const [application, setApplication] = useState(false),
    [selected, setSelected] = useState("tunis");
  return (
    <>
      <ProjectHero />
      <div className="dashboard-grid">
        <div className="dashboard-center">
          <section className="panel opportunities-panel">
            <div className="kpi-grid">
              <Link href="/financements" className="kpi">
                <strong>{funds.length}</strong>
                <span>funding calls saved</span>
              </Link>
              <Link href="/financements?eligible=1" className="kpi">
                <strong>
                  {
                    funds.filter((item) => matchCall(item, project).eligible)
                      .length
                  }
                </strong>
                <span>criteria met</span>
              </Link>
              <Link href="/financements?sort=deadline" className="kpi">
                <strong>{due.length}</strong>
                <span>deadlines within 30 days</span>
              </Link>
              <Link href="/festivals" className="kpi">
                <strong>{work.festivalIds.length}</strong>
                <span>festivals selected</span>
              </Link>
            </div>
            <div className="section-heading">
              <h2>
                {funds.length ? "Funding opportunities" : "Funding examples"}
              </h2>
              <Link href="/financements" className="text-link">
                View all
              </Link>
            </div>
            <div className="funding-list">
              {(funds.length ? funds : sampleFunding)
                .slice(0, 2)
                .map((item) => (
                  <FundingCard key={item.id} item={item} />
                ))}
            </div>
            {!funds.length && (
              <small className="data-disclaimer">
                The examples show how the catalogue works. Add your own calls
                from Funding.
              </small>
            )}
          </section>
          <div className="dashboard-bottom">
            <section className="panel next-action">
              <h2>Next step</h2>
              <div className="action-body">
                <div>
                  <h3>
                    {outstanding
                      ? "Complete the application file"
                      : "Review the application file"}
                  </h3>
                  <p>
                    {outstanding
                      ? `${outstanding} ${outstanding === 1 ? "document" : "documents"} left to complete or check.`
                      : "Every document is marked as ready. Read the rules of the call before you submit."}
                  </p>
                </div>
                <button
                  className="button primary application-cta"
                  onClick={() => setApplication(true)}
                >
                  Prepare my application
                </button>
              </div>
            </section>
            <section className="panel locations-preview">
              <div className="panel-heading">
                <h2>Filming locations</h2>
                <Link href="/carte" className="text-link">
                  Open the map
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
                      aria-label={"Select the photo of " + location.name}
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
          <ActionPlan />
          <FestivalStrategy />
        </aside>
      </div>
      {application && <Application onClose={() => setApplication(false)} />}
    </>
  );
}
