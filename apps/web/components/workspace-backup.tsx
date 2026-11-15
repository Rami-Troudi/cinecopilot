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
      <h3>Sauvegarde locale</h3>
      <p>
        Le fichier contient vos projets, votre catalogue, vos sélections, la
        production, les vues cartographiques et la veille.
        Conservez-le dans un emplacement privé.
      </p>
      <button className="button" type="button" onClick={exportWorkspace}>
        <Download size={16} /> Exporter l’espace
      </button>
      <label className="catalog-status">
        Importer une sauvegarde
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
                setError(
                  "Ce fichier n’est pas une sauvegarde Agora compatible.",
                );
            }
          }}
        />
      </label>
      {backup && (
        <div className="notice">
          <div>
            <p>
              {backup.projects} projet(s). L’import remplace les données
              enregistrées dans ce navigateur.
            </p>
            <button
              className="button primary"
              type="button"
              onClick={() => {
                try {
                  backup.apply();
                  onRestore();
                } catch {
                  setError(
                    "Impossible d’enregistrer la sauvegarde dans ce navigateur.",
                  );
                }
              }}
            >
              Remplacer l’espace local
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
