"use client";

import { useRef, useState } from "react";
import { Download } from "lucide-react";
import { useWorkspace } from "./workspace-provider";

export function WorkspaceBackup({ onRestore }: { onRestore: () => void }) {
  const { exportWorkspace, prepareImport } = useWorkspace();
  const [backup, setBackup] = useState<ReturnType<typeof prepareImport> | null>(
    null,
  );
  const [error, setError] = useState("");
  const fileRevision = useRef(0);
  return (
    <section className="workspace-backup">
      <h3>Local backup</h3>
      <p>
        The file holds your projects, your catalogue, your selections,
        production, the map views and monitoring. Keep it in a private place.
      </p>
      <button className="button" type="button" onClick={exportWorkspace}>
        <Download size={16} /> Export the workspace
      </button>
      <label className="catalog-status">
        Import a backup
        <input
          type="file"
          accept=".json,application/json"
          onChange={async (event) => {
            const revision = ++fileRevision.current;
            const file = event.target.files?.[0];
            setBackup(null);
            setError("");
            if (!file) return;
            try {
              const content = await file.text();
              if (revision === fileRevision.current)
                setBackup(prepareImport(content));
            } catch {
              if (revision === fileRevision.current)
                setError("This file is not a compatible Agora backup.");
            }
          }}
        />
      </label>
      {backup && (
        <div className="notice">
          <div>
            <p>
              {backup.projects}{" "}
              {backup.projects === 1 ? "project" : "projects"}. The import replaces the data saved
              in this browser.
            </p>
            <button
              className="button primary"
              type="button"
              onClick={() => {
                try {
                  backup.apply();
                  onRestore();
                } catch {
                  setError("The backup could not be saved in this browser.");
                }
              }}
            >
              Replace the local workspace
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
