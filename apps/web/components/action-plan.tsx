"use client";

import Link from "next/link";
import { ArrowRight, ListChecks } from "lucide-react";
import { useWorkspace } from "./workspace-provider";
import { dateLabel } from "../data/demo";
import { matchCall } from "../lib/workspace";

export function ActionPlan({ expanded = false }: { expanded?: boolean }) {
  const { project, documents, catalog, work } = useWorkspace();
  const missing = Object.entries(documents)
    .filter(([, status]) => status !== "Ready")
    .map(([name]) => name);
  const nextCall = [...catalog.funding, ...catalog.festivals]
    .filter(
      (call) =>
        matchCall(call, project).eligible &&
        (!work.tracking[call.id] || work.tracking[call.id] === "To prepare"),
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
          <ListChecks size={24} /> Action plan
        </h2>
      </div>
      <ul className="project-actions">
        {!project.synopsis.trim() && (
          <li>
            <Link href="/projets">
              Complete the film profile <ArrowRight size={15} />
            </Link>
          </li>
        )}
        <li>
          <Link href="/projets">
            Check the application file <ArrowRight size={15} />
          </Link>
          <p>
            {missing.length
              ? missing.join(" · ")
              : "Every document is marked as ready."}
          </p>
        </li>
        <li>
          <Link href={nextHref}>
            {nextCall ? nextCall.name : "Open the catalogue"}{" "}
            <ArrowRight size={15} />
          </Link>
          <p>
            {nextCall
              ? `Deadline ${dateLabel(nextCall.deadline)}`
              : "Add the calls that interest your project, with their rules."}
          </p>
        </li>
        {expanded && (
          <li>
            <Link href="/carte">
              Plan the scouting <ArrowRight size={15} />
            </Link>
            <p>
              {work.locationIds.length}{" "}
              {work.locationIds.length === 1 ? "location" : "locations"} in the project selection.
            </p>
          </li>
        )}
      </ul>
      {!expanded && (
        <Link className="text-link" href="/copilote">
          View the action plan <ArrowRight size={15} />
        </Link>
      )}
    </section>
  );
}
