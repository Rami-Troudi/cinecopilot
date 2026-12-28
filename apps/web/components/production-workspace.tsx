"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, ClipboardList, Ticket, Users } from "lucide-react";
import { locations, professionals } from "../data/demo";
import { replaceRecord, reportTransition } from "../lib/production";
import { useProduction } from "../lib/production-store";
import {
  CalendarSection,
  CrewSection,
  PrintableReport,
  ReportSection,
  TicketSection,
} from "./production-records";
import { useWorkspace } from "./workspace-provider";

const sections = [
  { key: "crew", label: "Team", icon: Users },
  { key: "visits", label: "Calendar", icon: CalendarDays },
  { key: "tickets", label: "Tickets", icon: Ticket },
  { key: "reports", label: "Reports", icon: ClipboardList },
] as const;

export function ProductionWorkspace() {
  const { hydrated, project, importVersion } = useWorkspace();
  return hydrated ? (
    <ProjectProduction key={`${project.id}:${importVersion}`} />
  ) : (
    <p className="page-content" role="status">
      Loading production…
    </p>
  );
}

function ProjectProduction() {
  const { project, catalog, work } = useWorkspace();
  const { data, update } = useProduction(project.id);
  const [section, setSection] =
    useState<(typeof sections)[number]["key"]>("crew");
  const [selectedReport, setSelectedReport] = useState("");
  const [error, setError] = useState("");
  const report =
    section === "reports"
      ? data.reports.find(({ id }) => id === selectedReport)
      : undefined;
  const places = [...catalog.locations, ...locations].sort(
    (a, b) =>
      Number(work.locationIds.includes(b.id)) -
      Number(work.locationIds.includes(a.id)),
  );
  const contacts = [...catalog.contacts, ...professionals].sort(
    (a, b) =>
      Number(work.contactIds.includes(b.id)) -
      Number(work.contactIds.includes(a.id)),
  );

  function safely(change: () => void) {
    try {
      change();
      setError("");
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "The record could not be saved.",
      );
    }
  }

  return (
    <div className="page-content production-page">
      <div className="production-dashboard">
        <header className="production-heading">
          <div>
            <h2>Production</h2>
            <p>{project.title}</p>
          </div>
          <Link className="button" href="/projets">
            Project profile
          </Link>
        </header>
        <nav aria-label="Production sections" className="production-nav">
          {sections.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={section === key}
              onClick={() => {
                setSection(key);
                setError("");
              }}
            >
              <Icon size={19} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
        {error && (
          <p className="production-error" role="alert">
            {error}
          </p>
        )}
        {section === "crew" && (
          <CrewSection
            records={data.crew}
            contacts={contacts}
            save={(record) =>
              update((current) => ({
                ...current,
                crew: replaceRecord(current.crew, record),
              }))
            }
            safely={safely}
          />
        )}
        {section === "visits" && (
          <CalendarSection
            records={data.visits}
            places={places}
            crew={data.crew}
            save={(record) =>
              update((current) => ({
                ...current,
                visits: replaceRecord(current.visits, record),
              }))
            }
            safely={safely}
          />
        )}
        {section === "tickets" && (
          <TicketSection
            records={data.tickets}
            crew={data.crew}
            save={(record) =>
              update((current) => ({
                ...current,
                tickets: replaceRecord(current.tickets, record),
              }))
            }
            safely={safely}
          />
        )}
        {section === "reports" && (
          <ReportSection
            records={data.reports}
            visits={data.visits}
            selectedId={selectedReport}
            select={setSelectedReport}
            save={(record) =>
              update((current) => ({
                ...current,
                reports: replaceRecord(current.reports, record),
              }))
            }
            transition={(id, status, note) =>
              update((current) => ({
                ...current,
                reports: current.reports.map((item) =>
                  item.id === id ? reportTransition(item, status, note) : item,
                ),
              }))
            }
            safely={safely}
          />
        )}
      </div>
      {report && (
        <PrintableReport
          report={report}
          project={project.title}
          visit={data.visits.find(({ id }) => id === report.visitId)}
        />
      )}
    </div>
  );
}
