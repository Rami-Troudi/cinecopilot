"use client";
import { useState, type FormEvent } from "react";
import { useWorkspace, type Contact } from "./workspace-provider";
import { Modal } from "./ui/modal";

export function ContactEditor({
  item,
  onClose,
}: {
  item?: Contact;
  onClose: () => void;
}) {
  const { saveRecord, removeRecord } = useWorkspace();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const get = (name: string) => String(data.get(name) ?? "").trim();
    const name = get("name");
    const role = get("role");
    if (!name || !role) {
      setError(true);
      return;
    }
    saveRecord("contacts", {
      id: item?.id ?? crypto.randomUUID(),
      name,
      role,
      company: get("company"),
      country: get("country"),
      specialty: get("specialty"),
      email: get("email"),
      initials: name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase(),
    });
    onClose();
  }

  return (
    <Modal
      title={item ? "Modifier le contact" : "Nouveau contact"}
      onClose={onClose}
    >
      <form className="catalog-editor" onSubmit={submit}>
        <div className="form-grid">
          <label>
            Nom du contact
            <input
              name="name"
              required
              maxLength={160}
              defaultValue={item?.name}
            />
          </label>
          <label>
            Fonction
            <input
              name="role"
              required
              maxLength={120}
              defaultValue={item?.role}
            />
          </label>
          <label>
            Organisation
            <input
              name="company"
              maxLength={160}
              defaultValue={item?.company}
            />
          </label>
          <label>
            Pays
            <input name="country" maxLength={80} defaultValue={item?.country} />
          </label>
          <label className="span-two">
            Adresse e-mail
            <input
              type="email"
              name="email"
              maxLength={254}
              defaultValue={item?.email}
            />
          </label>
          <label className="span-two">
            Notes
            <textarea
              name="specialty"
              rows={4}
              maxLength={3000}
              defaultValue={item?.specialty}
            />
          </label>
        </div>
        {error && <p role="alert">Renseignez le nom et la fonction.</p>}
        <div className="form-footer">
          <button className="button primary" type="submit">
            Enregistrer le contact
          </button>
          {item && (
            <button
              className="button"
              type="button"
              onClick={() => setConfirmRemove(true)}
            >
              Supprimer
            </button>
          )}
        </div>
        {confirmRemove && item && (
          <div className="notice">
            <p>Supprimer ce contact de l’espace et des sélections ?</p>
            <button
              className="button"
              type="button"
              onClick={() => {
                removeRecord("contacts", item.id);
                onClose();
              }}
            >
              Confirmer la suppression
            </button>
          </div>
        )}
      </form>
    </Modal>
  );
}
