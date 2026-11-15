"use client";
import { useState, type FormEvent } from "react";
import type { Location } from "../data/demo";
import { useWorkspace } from "./workspace-provider";
import { Modal } from "./ui/modal";

export function LocationEditor({
  item,
  onClose,
  onSave,
}: {
  item?: Location;
  onClose: () => void;
  onSave: (id: string) => void;
}) {
  const { saveRecord, removeRecord } = useWorkspace();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (name: string) => String(form.get(name) ?? "").trim();
    const name = get("name");
    const category = get("category");
    const longitude = Number(get("longitude"));
    const latitude = Number(get("latitude"));
    if (
      !name ||
      !category ||
      !Number.isFinite(longitude) ||
      !Number.isFinite(latitude)
    ) {
      setError(true);
      return;
    }
    const record: Location = {
      id: item?.id ?? crypto.randomUUID(),
      name,
      category,
      coordinates: [longitude, latitude],
      image: "",
      description: get("notes"),
    };
    saveRecord("locations", record);
    onSave(record.id);
  }
  return (
    <Modal title={item ? "Modifier le lieu" : "Nouveau lieu"} onClose={onClose}>
      <form className="catalog-editor" onSubmit={submit}>
        <div className="form-grid">
          <label>
            Nom du lieu
            <input
              name="name"
              required
              maxLength={160}
              defaultValue={item?.name}
            />
          </label>
          <label>
            Environnement
            <input
              name="category"
              required
              maxLength={80}
              defaultValue={item?.category}
            />
          </label>
          <label>
            Latitude
            <input
              name="latitude"
              required
              type="number"
              min="-85"
              max="85"
              step="any"
              defaultValue={item?.coordinates[1]}
            />
          </label>
          <label>
            Longitude
            <input
              name="longitude"
              required
              type="number"
              min="-180"
              max="180"
              step="any"
              defaultValue={item?.coordinates[0]}
            />
          </label>
          <label className="span-two">
            Notes de repérage
            <textarea
              name="notes"
              rows={4}
              maxLength={4000}
              defaultValue={item?.description}
            />
          </label>
        </div>
        {error && (
          <p role="alert">
            Renseignez le nom, l’environnement et les coordonnées du lieu.
          </p>
        )}
        <div className="form-footer">
          <button className="button primary" type="submit">
            Enregistrer le lieu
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
            <p>
              Supprimer le lieu et le retirer des repérages de vos projets ?
            </p>
            <button
              className="button"
              type="button"
              onClick={() => {
                removeRecord("locations", item.id);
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
