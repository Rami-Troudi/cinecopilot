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
    <Modal title={item ? "Edit the contact" : "New contact"} onClose={onClose}>
      <form className="catalog-editor" onSubmit={submit}>
        <div className="form-grid">
          <label>
            Contact name
            <input
              name="name"
              required
              maxLength={160}
              defaultValue={item?.name}
            />
          </label>
          <label>
            Role
            <input
              name="role"
              required
              maxLength={120}
              defaultValue={item?.role}
            />
          </label>
          <label>
            Company
            <input
              name="company"
              maxLength={160}
              defaultValue={item?.company}
            />
          </label>
          <label>
            Country
            <input name="country" maxLength={80} defaultValue={item?.country} />
          </label>
          <label className="span-two">
            Email address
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
        {error && <p role="alert">Enter the name and the role.</p>}
        <div className="form-footer">
          <button className="button primary" type="submit">
            Save the contact
          </button>
          {item && (
            <button
              className="button"
              type="button"
              onClick={() => setConfirmRemove(true)}
            >
              Delete
            </button>
          )}
        </div>
        {confirmRemove && item && (
          <div className="notice">
            <p>Delete this contact from the workspace and the selections?</p>
            <button
              className="button"
              type="button"
              onClick={() => {
                removeRecord("contacts", item.id);
                onClose();
              }}
            >
              Confirm deletion
            </button>
          </div>
        )}
      </form>
    </Modal>
  );
}
