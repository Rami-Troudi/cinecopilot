"use client";

import Link from "next/link";
import { ArrowRight, Clapperboard } from "lucide-react";
import { dateLabel, festivals } from "../data/demo";
import { localDate, type Festival } from "../lib/workspace";
import { useWorkspace } from "./workspace-provider";

export function FestivalStrategy({ detailed = false }: { detailed?: boolean }) {
  const { catalog, work } = useWorkspace();
  const records: Festival[] = [...catalog.festivals, ...festivals];
  const selection = records
    .filter((item) => work.festivalIds.includes(item.id))
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  const premieres = selection.filter(
    (item) =>
      item.rules?.worldPremiere &&
      work.tracking[item.id] !== "Rejected" &&
      (item.deadline >= localDate() ||
        ["Submitted", "Accepted"].includes(work.tracking[item.id])),
  );
  return (
    <section className="panel festival-strategy">
      <div className="panel-heading">
        <h2>
          <Clapperboard size={24} /> Festival strategy
        </h2>
        {!detailed && (
          <Link href="/festivals" className="text-link">
            Open the catalogue <ArrowRight size={16} />
          </Link>
        )}
      </div>
      {selection.length ? (
        <ol className="festival-selection">
          {selection.map((item) => (
            <li key={item.id}>
              <Link href={"/festivals?q=" + encodeURIComponent(item.name)}>
                {item.name}
              </Link>
              <small>
                {dateLabel(item.deadline)} ·{" "}
                {work.tracking[item.id] ?? "To prepare"}
                {!item.source && " · Example"}
              </small>
            </li>
          ))}
        </ol>
      ) : (
        <p>
          Add festivals to your selection to order your submissions by deadline.
        </p>
      )}
      {premieres.length > 1 && (
        <div className="notice">
          <div>
            <strong>Possible world premiere conflict</strong>
            <p>{premieres.map((item) => item.name).join(" · ")}</p>
          </div>
        </div>
      )}
    </section>
  );
}
