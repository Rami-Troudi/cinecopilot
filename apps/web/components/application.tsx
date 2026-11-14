"use client";
import { FileText, Check, Download } from "lucide-react";
import { documentNames } from "../data/demo";
import { useDemo } from "./demo-provider";
import { Modal } from "./ui/modal";
export function Application({ onClose }: { onClose: () => void }) {
  const { project, documents, setDocument } = useDemo();
  function exportChecklist() {
    const text =
      project.title +
      " — Checklist de démonstration\n\n" +
      documentNames.map((n) => n + " : " + documents[n]).join("\n");
    const url = URL.createObjectURL(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "checklist-candidature.txt";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <Modal title="Préparer ma candidature" onClose={onClose}>
      <p className="muted">{project.title} · CNCI · Dossier de démonstration</p>
      <p>
        Vérifiez les pièces de votre dossier. Les statuts sont enregistrés dans
        ce navigateur ; aucun document n’est envoyé.
      </p>
      <div className="checklist">
        {documentNames.map((name) => (
          <label key={name}>
            <FileText />
            <span>{name}</span>
            <select
              aria-label={"État : " + name}
              value={documents[name]}
              onChange={(e) => setDocument(name, e.target.value)}
            >
              {["Présent", "Manquant", "À vérifier"].map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <p className="notice">
        <Check size={17} />
        {documentNames.filter((n) => documents[n] === "Présent").length} /{" "}
        {documentNames.length} pièces présentes — à valider avant tout dépôt.
      </p>
      <button className="button primary" onClick={exportChecklist}>
        <Download size={17} />
        Exporter la checklist
      </button>
    </Modal>
  );
}
