"use client";
import { FileText, Check, Download } from "lucide-react";
import { documentNames, money } from "../data/demo";
import { downloadText } from "../lib/workspace";
import { useWorkspace } from "./workspace-provider";
import { Modal } from "./ui/modal";

export function Application({
  onClose,
  callName,
}: {
  onClose: () => void;
  callName?: string;
}) {
  const { project, documents, setDocument } = useWorkspace();
  const checklist = documentNames
    .map((name) => `${name} · ${documents[name]}`)
    .join("\n");
  const draft = [
    project.title,
    callName && `Candidature · ${callName}`,
    [
      project.format,
      project.country,
      project.stage,
      project.duration ? `${project.duration} min` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    project.languages && `Langues\n${project.languages}`,
    project.synopsis && `Synopsis\n${project.synopsis}`,
    project.team && `Équipe\n${project.team}`,
    project.goals && `Objectifs de diffusion\n${project.goals}`,
    project.budget > 0 &&
      `Budget cible · ${money(project.budget)}\nFinancement acquis · ${money(project.financed)}`,
    `Pièces à vérifier\n${checklist}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return (
    <Modal title="Préparer ma candidature" onClose={onClose}>
      <p className="muted">
        {project.title}
        {callName && ` · ${callName}`}
      </p>
      <div className="checklist">
        {documentNames.map((name) => (
          <label key={name}>
            <FileText />
            <span>{name}</span>
            <select
              aria-label={"État : " + name}
              value={documents[name]}
              onChange={(event) => setDocument(name, event.target.value)}
            >
              {["Présent", "Manquant", "À vérifier"].map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <p className="notice">
        <Check size={16} />
        {
          documentNames.filter((name) => documents[name] === "Présent").length
        } / {documentNames.length} pièces présentes
      </p>
      <details>
        <summary>Aperçu du brouillon</summary>
        <pre className="draft-preview">{draft}</pre>
      </details>
      <div className="form-footer">
        <button
          className="button"
          onClick={() =>
            downloadText(
              "checklist-candidature.txt",
              project.title + "\n\n" + checklist,
            )
          }
        >
          <Download size={17} /> Exporter la checklist
        </button>
        <button
          className="button primary"
          onClick={() => downloadText("brouillon-candidature.txt", draft)}
        >
          <Download size={17} /> Exporter le brouillon
        </button>
      </div>
    </Modal>
  );
}
