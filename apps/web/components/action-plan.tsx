"use client";

import Link from "next/link";
import { ArrowRight, ListChecks } from "lucide-react";
import { useWorkspace } from "./workspace-provider";
import { dateLabel } from "../data/demo";
import { matchCall } from "../lib/workspace";

export function ActionPlan({ expanded = false }: { expanded?: boolean }) {
  const { project, documents, catalog, work } = useWorkspace();
  const missing = Object.entries(documents)
    .filter(([, status]) => status !== "Présent")
    .map(([name]) => name);
  const nextCall = [...catalog.funding, ...catalog.festivals]
    .filter(
      (call) =>
        matchCall(call, project).eligible &&
        (!work.tracking[call.id] || work.tracking[call.id] === "À préparer"),
    )
    .sort((a, b) => a.deadline.localeCompare(b.deadline))[0];

  const nextHref = nextCall
    ? (catalog.festivals.some((item) => item.id === nextCall.id)
        ? "/festivals"
        : "/financements") +
      "?q=" +
      encodeURIComponent(nextCall.name)
    : "/financements";

  return (
    <section
      className={`panel copilot-panel actions-panel ${expanded ? "expanded" : ""}`}
    >
      <div className="panel-heading">
        <h2>
          <ListChecks size={24} /> Plan d’action
        </h2>
      </div>
      <ul className="project-actions">
        {!project.synopsis.trim() && (
          <li>
            <Link href="/projets">
              Compléter la fiche du film <ArrowRight size={15} />
            </Link>
          </li>
        )}
        <li>
          <Link href="/projets">
            Vérifier le dossier <ArrowRight size={15} />
          </Link>
          <p>
            {missing.length
              ? missing.join(" · ")
              : "Toutes les pièces sont marquées présentes."}
          </p>
        </li>
        <li>
          <Link href={nextHref}>
            {nextCall ? nextCall.name : "Consulter le catalogue"}{" "}
            <ArrowRight size={15} />
          </Link>
          <p>
            {nextCall
              ? `Échéance le ${dateLabel(nextCall.deadline)}`
              : "Ajoutez les appels qui intéressent votre projet et leurs règlements."}
          </p>
        </li>
        {expanded && (
          <li>
            <Link href="/carte">
              Planifier les repérages <ArrowRight size={15} />
            </Link>
            <p>
              {work.locationIds.length} lieu(x) dans la sélection du projet.
            </p>
          </li>
        )}
      </ul>
      {!expanded && (
        <Link className="text-link" href="/copilote">
          Voir le plan d’action <ArrowRight size={15} />
        </Link>
      )}
    </section>
  );
}
