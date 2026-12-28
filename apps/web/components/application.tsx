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
    callName && `Application · ${callName}`,
    [
      project.format,
      project.country,
      project.stage,
      project.duration ? `${project.duration} min` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    project.languages && `Languages\n${project.languages}`,
    project.synopsis && `Synopsis\n${project.synopsis}`,
    project.team && `Team\n${project.team}`,
    project.goals && `Distribution goals\n${project.goals}`,
    project.budget > 0 &&
      `Target budget · ${money(project.budget)}\nFunding secured · ${money(project.financed)}`,
    `Documents to check\n${checklist}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return (
    <Modal title="Prepare my application" onClose={onClose}>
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
              aria-label={"Status: " + name}
              value={documents[name]}
              onChange={(event) => setDocument(name, event.target.value)}
            >
              {["Ready", "Missing", "To check"].map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <p className="notice">
        <Check size={16} />
        {
          documentNames.filter((name) => documents[name] === "Ready").length
        } / {documentNames.length} documents ready
      </p>
      <details>
        <summary>Draft preview</summary>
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
          <Download size={17} /> Export the checklist
        </button>
        <button
          className="button primary"
          onClick={() => downloadText("brouillon-candidature.txt", draft)}
        >
          <Download size={17} /> Export the draft
        </button>
      </div>
    </Modal>
  );
}
