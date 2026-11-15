"use client";

import { useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  Pencil,
  Plus,
  Printer,
} from "lucide-react";
import { dateLabel, type Location } from "../data/demo";
import {
  crewStatuses,
  ticketStatuses,
  visitStatuses,
  type CrewAssignment,
  type FieldReport,
  type ProductionTicket,
  type ScoutingVisit,
} from "../lib/production";
import { localDate } from "../lib/workspace";
import {
  CrewEditor,
  ReportEditor,
  TicketEditor,
  VisitEditor,
} from "./production-forms";
import type { Contact } from "./workspace-provider";

type RecordsProps<T> = {
  records: T[];
  save: (record: T) => void;
  safely: (change: () => void) => void;
};

function SectionHeader({
  title,
  action,
  onAdd,
}: {
  title: string;
  action: string;
  onAdd: () => void;
}) {
  return (
    <header className="production-section-heading">
      <h3>{title}</h3>
      <button className="button primary" onClick={onAdd}>
        <Plus size={17} /> {action}
      </button>
    </header>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="production-empty">{children}</p>;
}

function StatusSelect<T extends string>({
  label,
  value,
  statuses,
  onChange,
}: {
  label: string;
  value: T;
  statuses: readonly T[];
  onChange: (value: T) => void;
}) {
  return (
    <select
      aria-label={label}
      className="production-status"
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
    >
      {statuses.map((status) => (
        <option key={status}>{status}</option>
      ))}
    </select>
  );
}

function EditButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="button production-edit"
      aria-label={name}
      onClick={onClick}
    >
      <Pencil size={16} aria-hidden="true" />
    </button>
  );
}

export function CrewSection({
  records,
  contacts,
  save,
  safely,
}: RecordsProps<CrewAssignment> & { contacts: Contact[] }) {
  const [editor, setEditor] = useState<CrewAssignment | "new" | null>(null);
  return (
    <section className="panel production-panel">
      <SectionHeader
        title="Affectations d’équipe"
        action="Ajouter une affectation"
        onAdd={() => setEditor("new")}
      />
      {records.length ? (
        <ul className="production-list">
          {records.map((record) => (
            <li className="production-row" key={record.id}>
              <div className="production-record-main">
                <h4>{record.name}</h4>
                <p className="production-meta">{record.role}</p>
                <p className="production-record-text">{record.mission}</p>
              </div>
              <div className="production-row-actions">
                <StatusSelect
                  label="État de l’affectation"
                  value={record.status}
                  statuses={crewStatuses}
                  onChange={(status) =>
                    safely(() => save({ ...record, status }))
                  }
                />
                <EditButton
                  name={`Modifier l’affectation de ${record.name}`}
                  onClick={() => setEditor(record)}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Aucune affectation</Empty>
      )}
      {editor && (
        <CrewEditor
          record={editor === "new" ? undefined : editor}
          contacts={contacts}
          onSave={save}
          onClose={() => setEditor(null)}
        />
      )}
    </section>
  );
}

function monthDate(month: string) {
  return new Date(month + "-01T12:00:00");
}

function longDate(date: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(date + "T12:00:00"));
}

export function CalendarSection({
  records,
  places,
  crew,
  save,
  safely,
}: RecordsProps<ScoutingVisit> & {
  places: Location[];
  crew: CrewAssignment[];
}) {
  const [editor, setEditor] = useState<ScoutingVisit | "new" | null>(null);
  const [month, setMonth] = useState(() => localDate().slice(0, 7));
  const sorted = records.toSorted((a, b) =>
    (a.date + a.time).localeCompare(b.date + b.time),
  );
  const byDate = new Map<string, ScoutingVisit[]>();
  for (const visit of sorted) {
    if (visit.date.slice(0, 7) !== month) continue;
    const visits = byDate.get(visit.date) ?? [];
    visits.push(visit);
    byDate.set(visit.date, visits);
  }
  function moveMonth(step: number) {
    const date = monthDate(month);
    date.setMonth(date.getMonth() + step);
    setMonth(localDate(date).slice(0, 7));
  }
  const monthLabel = new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
  }).format(monthDate(month));
  return (
    <section className="panel production-panel">
      <SectionHeader
        title="Calendrier des repérages"
        action="Planifier une visite"
        onAdd={() => setEditor("new")}
      />
      <div className="production-calendar-toolbar">
        <button
          className="button production-edit"
          aria-label="Mois précédent"
          onClick={() => moveMonth(-1)}
          disabled={month <= "1900-01"}
        >
          <ChevronLeft size={18} />
        </button>
        <h4>{monthLabel}</h4>
        <button
          className="button production-edit"
          aria-label="Mois suivant"
          onClick={() => moveMonth(1)}
          disabled={month >= "9999-12"}
        >
          <ChevronRight size={18} />
        </button>
        <button
          className="button production-today"
          onClick={() => setMonth(localDate().slice(0, 7))}
        >
          Aujourd’hui
        </button>
      </div>
      {byDate.size ? (
        <div className="production-calendar-days">
          {[...byDate.entries()].map(([day, visits]) => (
            <section
              key={day}
              className="production-day"
              aria-label={longDate(day)}
            >
              <h5>
                <time dateTime={day}>{longDate(day)}</time>
              </h5>
              <ul className="production-list">
                {visits.map((visit) => {
                  const person = crew.find(({ id }) => id === visit.crewId);
                  return (
                    <li key={visit.id} className="production-row">
                      <div className="production-record-main">
                        <h4>{visit.title}</h4>
                        <p className="production-meta">
                          <MapPin size={14} aria-hidden="true" />{" "}
                          {visit.location} ·{" "}
                          <time dateTime={`${visit.date}T${visit.time}`}>
                            {visit.time}
                          </time>{" "}
                          · {visit.duration} min
                        </p>
                        {person && (
                          <p className="production-meta">{person.name}</p>
                        )}
                        {visit.notes && (
                          <p className="production-record-text">
                            {visit.notes}
                          </p>
                        )}
                      </div>
                      <div className="production-row-actions">
                        <StatusSelect
                          label="État de la visite"
                          value={visit.status}
                          statuses={visitStatuses}
                          onChange={(status) =>
                            safely(() => save({ ...visit, status }))
                          }
                        />
                        <EditButton
                          name={`Modifier la visite ${visit.title}`}
                          onClick={() => setEditor(visit)}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <Empty>Aucune visite ce mois-ci</Empty>
      )}
      {editor && (
        <VisitEditor
          record={editor === "new" ? undefined : editor}
          places={places}
          crew={crew}
          onSave={(visit) => {
            save(visit);
            setMonth(visit.date.slice(0, 7));
          }}
          onClose={() => setEditor(null)}
        />
      )}
    </section>
  );
}

export function TicketSection({
  records,
  crew,
  save,
  safely,
}: RecordsProps<ProductionTicket> & { crew: CrewAssignment[] }) {
  const [editor, setEditor] = useState<ProductionTicket | "new" | null>(null);
  return (
    <section className="panel production-panel">
      <SectionHeader
        title="Tickets de production"
        action="Nouveau ticket"
        onAdd={() => setEditor("new")}
      />
      {records.length ? (
        <ul className="production-list">
          {records.map((ticket) => {
            const person = crew.find(({ id }) => id === ticket.crewId);
            return (
              <li key={ticket.id} className="production-row">
                <div className="production-record-main">
                  <h4>{ticket.subject}</h4>
                  <p className="production-meta">
                    <span
                      className={`production-priority${ticket.priority === "Urgente" ? " urgent" : ""}`}
                    >
                      {ticket.priority}
                    </span>
                    {" · "}
                    {ticket.category}
                    {person && " · " + person.name}
                  </p>
                  <p className="production-record-text">{ticket.description}</p>
                </div>
                <div className="production-row-actions">
                  <StatusSelect
                    label="État du ticket"
                    value={ticket.status}
                    statuses={ticketStatuses}
                    onChange={(status) =>
                      safely(() => save({ ...ticket, status }))
                    }
                  />
                  <EditButton
                    name={`Modifier le ticket ${ticket.subject}`}
                    onClick={() => setEditor(ticket)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>Aucun ticket</Empty>
      )}
      {editor && (
        <TicketEditor
          record={editor === "new" ? undefined : editor}
          crew={crew}
          onSave={save}
          onClose={() => setEditor(null)}
        />
      )}
    </section>
  );
}

function ReportBody({
  report,
  visit,
}: {
  report: FieldReport;
  visit?: ScoutingVisit;
}) {
  return (
    <>
      {visit && (
        <p className="production-meta">
          {visit.title} · {visit.location} · {dateLabel(visit.date)} à{" "}
          {visit.time}
        </p>
      )}
      <div className="production-report-content">
        <h5>Observations</h5>
        <p className="production-record-text">{report.observations}</p>
        {report.followUp && (
          <>
            <h5>Suite à donner</h5>
            <p className="production-record-text">{report.followUp}</p>
          </>
        )}
        {!!report.reviews.length && (
          <>
            <h5>Notes de relecture</h5>
            <ul>
              {report.reviews.map(({ date, text }, index) => (
                <li className="production-record-text" key={index}>
                  <time dateTime={date}>{dateLabel(date)}</time> · {text}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}

export function ReportSection({
  records,
  visits,
  save,
  transition,
  selectedId,
  select,
  safely,
}: RecordsProps<FieldReport> & {
  visits: ScoutingVisit[];
  selectedId: string;
  select: (id: string) => void;
  transition: (
    id: string,
    status: FieldReport["status"],
    note?: string,
  ) => void;
}) {
  const [editor, setEditor] = useState<FieldReport | "new" | null>(null);
  return (
    <section className="panel production-panel">
      <SectionHeader
        title="Rapports de terrain"
        action="Nouveau rapport"
        onAdd={() => setEditor("new")}
      />
      {records.length ? (
        <ul className="production-list">
          {records.map((report) => {
            const isOpen = selectedId === report.id;
            return (
              <li className="production-report" key={report.id}>
                <div className="production-row">
                  <div className="production-record-main">
                    <h4>{report.title}</h4>
                    <p className="production-meta">{report.status}</p>
                  </div>
                  <button
                    className="button"
                    aria-expanded={isOpen}
                    aria-controls={`report-${report.id}`}
                    onClick={() => select(isOpen ? "" : report.id)}
                  >
                    {isOpen ? "Fermer le rapport" : "Ouvrir le rapport"}
                  </button>
                </div>
                <div id={`report-${report.id}`} hidden={!isOpen}>
                  {isOpen && (
                    <div className="production-report-details">
                      <ReportBody
                        report={report}
                        visit={visits.find(({ id }) => id === report.visitId)}
                      />
                      <ReportActions
                        key={report.status}
                        report={report}
                        edit={() => setEditor(report)}
                        transition={(status, note) =>
                          safely(() => transition(report.id, status, note))
                        }
                      />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>Aucun rapport</Empty>
      )}
      {editor && (
        <ReportEditor
          record={editor === "new" ? undefined : editor}
          visits={visits}
          onSave={save}
          onClose={() => setEditor(null)}
        />
      )}
    </section>
  );
}

function ReportActions({
  report,
  edit,
  transition,
}: {
  report: FieldReport;
  edit: () => void;
  transition: (status: FieldReport["status"], note?: string) => void;
}) {
  const [note, setNote] = useState("");
  const editable =
    report.status === "Brouillon" || report.status === "À corriger";
  return (
    <>
      {report.status === "En relecture" && (
        <label className="production-review">
          Note de relecture
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={2400}
            rows={3}
          />
        </label>
      )}
      <div className="production-report-actions">
        {editable && (
          <>
            <button className="button" onClick={edit}>
              Modifier le rapport
            </button>
            <button
              className="button primary"
              onClick={() => transition("Soumis")}
            >
              Soumettre à la relecture
            </button>
          </>
        )}
        {report.status === "Soumis" && (
          <button
            className="button primary"
            onClick={() => transition("En relecture")}
          >
            Commencer la relecture
          </button>
        )}
        {report.status === "En relecture" && (
          <>
            <button
              className="button"
              disabled={!note.trim()}
              onClick={() => transition("À corriger", note)}
            >
              Demander des corrections
            </button>
            <button
              className="button primary"
              onClick={() => transition("Validé", note)}
            >
              Valider le rapport
            </button>
          </>
        )}
        <button className="button" onClick={() => window.print()}>
          <Printer size={17} /> Imprimer / enregistrer en PDF
        </button>
      </div>
    </>
  );
}

export function PrintableReport({
  report,
  project,
  visit,
}: {
  report: FieldReport;
  project: string;
  visit?: ScoutingVisit;
}) {
  return (
    <article className="production-print-sheet">
      <p>Rapport de terrain · {project}</p>
      <h2>{report.title}</h2>
      <p className="production-meta">{report.status}</p>
      <ReportBody report={report} visit={visit} />
    </article>
  );
}
