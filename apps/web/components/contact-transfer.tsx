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
    <Modal title="Import or export contacts" onClose={onClose}>
      <p>CSV columns · Name, Role, Company, Country, Email, Notes.</p>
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
        Export the contacts
      </button>
      <label className="catalog-status">
        CSV file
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
                throw new Error("The file must be smaller than 2 MB.");
              const content = await file.text();
              if (revision === readRevision.current)
                setPreview(parseContactsCsv(content));
            } catch (err) {
              if (revision === readRevision.current)
                setError(
                  err instanceof Error
                    ? err.message
                    : "The file could not be read.",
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
            {preview.contacts.length === 1 ? "" : "s"} to import
          </p>
          {!!preview.errors.length && (
            <details>
              <summary>{preview.errors.length}{" "}{preview.errors.length === 1 ? "record" : "records"} skipped</summary>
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
                  ? "1 contact imported"
                  : preview.contacts.length + " contacts imported",
              );
              setPreview(undefined);
            }}
          >
            Import the contacts
          </button>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
    </Modal>
  );
}
