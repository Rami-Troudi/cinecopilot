"use client";
import { useRef, useState } from "react";
import { exportContactsCsv, parseContactsCsv } from "../lib/contact-csv";
import { downloadText } from "../lib/workspace";
import { useWorkspace } from "./workspace-provider";
import { Modal } from "./ui/modal";

export function ContactTransfer({ onClose }: { onClose: () => void }) {
  const { catalog, importContacts } = useWorkspace();
  const [preview, setPreview] = useState<ReturnType<typeof parseContactsCsv>>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const readRevision = useRef(0);
  return (
    <Modal title="Importer ou exporter des contacts" onClose={onClose}>
      <p>Colonnes CSV · Nom, Fonction, Organisation, Pays, E-mail, Notes.</p>
      <button
        type="button"
        className="button"
        onClick={() =>
          downloadText(
            "agora-contacts.csv",
            exportContactsCsv(catalog.contacts),
            "text/csv;charset=utf-8",
          )
        }
      >
        Exporter les contacts
      </button>
      <label className="catalog-status">
        Fichier CSV
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={async (event) => {
            const file = event.currentTarget.files?.[0];
            const revision = ++readRevision.current;
            setPreview(undefined);
            setError("");
            setNotice("");
            if (!file) return;
            try {
              if (file.size > 2_000_000)
                throw new Error("Le fichier doit faire moins de 2 Mo.");
              const content = await file.text();
              if (revision === readRevision.current)
                setPreview(parseContactsCsv(content));
            } catch (err) {
              if (revision === readRevision.current)
                setError(
                  err instanceof Error
                    ? err.message
                    : "Lecture du fichier impossible.",
                );
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {preview && (
        <>
          <p>
            {preview.contacts.length} contact
            {preview.contacts.length === 1 ? "" : "s"} à importer
          </p>
          {!!preview.errors.length && (
            <details>
              <summary>
                {preview.errors.length} enregistrement(s) ignoré(s)
              </summary>
              <ul>
                {preview.errors.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </details>
          )}
          <button
            type="button"
            className="button primary"
            disabled={!preview.contacts.length}
            onClick={() => {
              importContacts(preview.contacts);
              setNotice(
                preview.contacts.length === 1
                  ? "1 contact importé"
                  : preview.contacts.length + " contacts importés",
              );
              setPreview(undefined);
            }}
          >
            Importer les contacts
          </button>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
    </Modal>
  );
}
