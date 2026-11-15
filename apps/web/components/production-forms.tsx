"use client";

import { useState, type ReactNode } from "react";
import { type Location } from "../data/demo";
import {
  crewStatuses,
  priorities,
  reportStatuses,
  ticketCategories,
  ticketStatuses,
  visitStatuses,
  type CrewAssignment,
  type FieldReport,
  type ProductionTicket,
  type ScoutingVisit,
} from "../lib/production";
import { localDate } from "../lib/workspace";
import type { Contact } from "./workspace-provider";
import { Modal } from "./ui/modal";

type EditorProps<T> = {
  record?: T;
  onSave: (record: T) => void;
  onClose: () => void;
};

function Editor({
  title,
  onClose,
  onSave,
  children,
}: {
  title: string;
  onClose: () => void;
  onSave: (form: FormData) => void;
  children: ReactNode;
}) {
  const [error, setError] = useState("");
  return (
    <Modal title={title} onClose={onClose}>
      <form
        className="production-form"
        onSubmit={(event) => {
          event.preventDefault();
          try {
            onSave(new FormData(event.currentTarget));
            onClose();
          } catch (issue) {
            setError(
              issue instanceof Error
                ? issue.message
                : "L’enregistrement a échoué.",
            );
          }
        }}
      >
        {children}
        {error && (
          <p role="alert" className="production-error">
            {error}
          </p>
        )}
        <div className="production-form-actions">
          <button className="button" onClick={onClose} type="button">
            Annuler
          </button>
          <button className="button primary">Enregistrer</button>
        </div>
      </form>
    </Modal>
  );
}

function field(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function requiredField(form: FormData, key: string, label: string) {
  const value = field(form, key);
  if (!value) throw new Error(`Renseignez le champ « ${label} ».`);
  return value;
}

function CrewSelect({
  crew,
  value,
}: {
  crew: CrewAssignment[];
  value?: string;
}) {
  return (
    <label>
      Responsable
      <select name="crewId" defaultValue={value ?? ""}>
        <option value="">Non attribué</option>
        {crew.map((member) => (
          <option key={member.id} value={member.id}>
            {member.name} — {member.role}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CrewEditor({
  record,
  onSave,
  onClose,
  contacts,
}: EditorProps<CrewAssignment> & { contacts: Contact[] }) {
  const [contactId, setContactId] = useState(record?.contactId ?? "");
  const contact = contacts.find(({ id }) => id === contactId);
  return (
    <Editor
      title={record ? "Modifier l’affectation" : "Ajouter une affectation"}
      onClose={onClose}
      onSave={(form) =>
        onSave({
          id: record?.id ?? crypto.randomUUID(),
          contactId: contact?.id ?? "",
          name:
            contact?.name ?? requiredField(form, "name", "Membre de l’équipe"),
          role: requiredField(form, "role", "Fonction"),
          mission: requiredField(form, "mission", "Mission"),
          status: record?.status ?? crewStatuses[0],
        })
      }
    >
      <label>
        Contact du réseau
        <select
          value={contactId}
          onChange={(event) => setContactId(event.target.value)}
        >
          <option value="">Saisir un nom</option>
          {contacts.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
          {contactId && !contact && (
            <option value={contactId}>Contact retiré du réseau</option>
          )}
        </select>
      </label>
      {!contact && (
        <label>
          Membre de l’équipe
          <input
            name="name"
            defaultValue={record?.name}
            required
            maxLength={120}
          />
        </label>
      )}
      <label>
        Fonction
        <input
          name="role"
          defaultValue={record?.role}
          required
          maxLength={100}
        />
      </label>
      <label>
        Mission
        <textarea
          name="mission"
          defaultValue={record?.mission}
          required
          maxLength={1500}
          rows={3}
        />
      </label>
    </Editor>
  );
}

export function VisitEditor({
  record,
  onSave,
  onClose,
  places,
  crew,
}: EditorProps<ScoutingVisit> & {
  places: Location[];
  crew: CrewAssignment[];
}) {
  const [locationId, setLocationId] = useState(
    record ? record.locationId || "manual" : "",
  );
  const catalogPlace = places.find(({ id }) => id === locationId);
  return (
    <Editor
      title={record ? "Modifier la visite" : "Planifier une visite"}
      onClose={onClose}
      onSave={(form) =>
        onSave({
          id: record?.id ?? crypto.randomUUID(),
          title: requiredField(form, "title", "Objet de la visite"),
          locationId: locationId === "manual" ? "" : locationId,
          location:
            catalogPlace?.name ??
            (locationId === "manual"
              ? requiredField(form, "location", "Nom du lieu")
              : (record?.location ?? "")),
          date: field(form, "date"),
          time: field(form, "time"),
          duration: Number(field(form, "duration")),
          crewId: field(form, "crewId"),
          notes: field(form, "notes"),
          status: record?.status ?? visitStatuses[0],
        })
      }
    >
      <label>
        Objet de la visite
        <input
          name="title"
          defaultValue={record?.title}
          required
          maxLength={150}
        />
      </label>
      <label>
        Lieu de repérage
        <select
          required
          value={locationId}
          onChange={(event) => setLocationId(event.target.value)}
        >
          <option value="">Choisir un lieu</option>
          {places.map((place) => (
            <option key={place.id} value={place.id}>
              {place.name}
            </option>
          ))}
          {locationId && locationId !== "manual" && !catalogPlace && (
            <option value={locationId}>
              {record?.location} (hors catalogue)
            </option>
          )}
          <option value="manual">Saisir un autre lieu</option>
        </select>
      </label>
      {locationId === "manual" && (
        <label>
          Nom du lieu
          <input
            name="location"
            defaultValue={record?.location}
            required
            maxLength={160}
          />
        </label>
      )}
      <div className="production-form-grid">
        <label>
          Date
          <input
            name="date"
            type="date"
            min="1900-01-01"
            max="9999-12-31"
            defaultValue={record?.date ?? localDate()}
            required
          />
        </label>
        <label>
          Heure
          <input
            name="time"
            type="time"
            defaultValue={record?.time ?? "09:00"}
            required
          />
        </label>
        <label>
          Durée en minutes
          <input
            name="duration"
            type="number"
            min={5}
            max={720}
            defaultValue={record?.duration ?? 60}
            required
          />
        </label>
        <CrewSelect crew={crew} value={record?.crewId} />
      </div>
      <label>
        Objectifs et accès
        <textarea
          name="notes"
          defaultValue={record?.notes}
          maxLength={1800}
          rows={3}
        />
      </label>
    </Editor>
  );
}

export function TicketEditor({
  record,
  onSave,
  onClose,
  crew,
}: EditorProps<ProductionTicket> & { crew: CrewAssignment[] }) {
  return (
    <Editor
      title={record ? "Modifier le ticket" : "Nouveau ticket"}
      onClose={onClose}
      onSave={(form) =>
        onSave({
          id: record?.id ?? crypto.randomUUID(),
          subject: requiredField(form, "subject", "Sujet"),
          description: requiredField(form, "description", "Description"),
          category: field(form, "category") as ProductionTicket["category"],
          priority: field(form, "priority") as ProductionTicket["priority"],
          crewId: field(form, "crewId"),
          status: record?.status ?? ticketStatuses[0],
        })
      }
    >
      <label>
        Sujet
        <input
          name="subject"
          defaultValue={record?.subject}
          required
          maxLength={160}
        />
      </label>
      <div className="production-form-grid">
        <label>
          Catégorie
          <select
            name="category"
            defaultValue={record?.category ?? ticketCategories[0]}
          >
            {ticketCategories.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </label>
        <label>
          Priorité
          <select name="priority" defaultValue={record?.priority ?? "Normale"}>
            {priorities.map((priority) => (
              <option key={priority}>{priority}</option>
            ))}
          </select>
        </label>
      </div>
      <CrewSelect crew={crew} value={record?.crewId} />
      <label>
        Description
        <textarea
          name="description"
          defaultValue={record?.description}
          required
          maxLength={3000}
          rows={4}
        />
      </label>
    </Editor>
  );
}

export function ReportEditor({
  record,
  onSave,
  onClose,
  visits,
}: EditorProps<FieldReport> & { visits: ScoutingVisit[] }) {
  return (
    <Editor
      title={record ? "Modifier le rapport" : "Nouveau rapport"}
      onClose={onClose}
      onSave={(form) =>
        onSave({
          id: record?.id ?? crypto.randomUUID(),
          title: requiredField(form, "title", "Titre du rapport"),
          visitId: field(form, "visitId"),
          observations: requiredField(form, "observations", "Observations"),
          followUp: field(form, "followUp"),
          reviews: record?.reviews ?? [],
          status: record?.status ?? reportStatuses[0],
        })
      }
    >
      <label>
        Titre du rapport
        <input
          name="title"
          defaultValue={record?.title}
          required
          maxLength={160}
        />
      </label>
      <label>
        Visite associée
        <select name="visitId" defaultValue={record?.visitId ?? ""}>
          <option value="">Aucune visite associée</option>
          {visits.map((visit) => (
            <option key={visit.id} value={visit.id}>
              {visit.title} — {visit.location}
            </option>
          ))}
        </select>
      </label>
      <label>
        Observations
        <textarea
          name="observations"
          defaultValue={record?.observations}
          required
          maxLength={6000}
          rows={5}
        />
      </label>
      <label>
        Suite à donner
        <textarea
          name="followUp"
          defaultValue={record?.followUp}
          maxLength={2400}
          rows={3}
        />
      </label>
    </Editor>
  );
}
