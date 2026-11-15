"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Clipboard, Plus, Users } from "lucide-react";
import { useWorkspace } from "./workspace-provider";

type Role = "OWNER" | "EDITOR" | "READER";
type Member = { id: string; name: string; email: string; role: Role };
type TeamProject = {
  id: string;
  title: string;
  notes: string;
  revision: number;
  role: Role;
};
type Detail = TeamProject & {
  members: Member[];
  invitations: { email: string; role: Role; expiresAt: string }[];
};
type Status = {
  initialized: boolean;
  user: Omit<Member, "role"> | null;
  projects: TeamProject[];
};
const roleName = {
  OWNER: "Responsable",
  EDITOR: "Membre",
  READER: "Lecture seule",
};

async function team<T>(
  action: string,
  input: Record<string, unknown> = {},
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/team/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });
  const payload = await response.json();
  if (!response.ok)
    throw new Error(
      typeof payload.message === "string"
        ? payload.message
        : typeof payload.error === "string"
          ? payload.error
          : "Action d’équipe indisponible.",
    );
  return payload as T;
}

function formValues(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
}

export function TeamWorkspace() {
  const { project } = useWorkspace();
  const [status, setStatus] = useState<Status>();
  const [selected, setSelected] = useState<Detail>();
  const [mode, setMode] = useState<"login" | "accept">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [invitation, setInvitation] = useState<{
    code: string;
    email: string;
  }>();

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const current = await team<Status>("status", {}, signal);
    if (!signal?.aborted) setStatus(current);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal).catch((err: Error) => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, [refresh]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action indisponible.");
    } finally {
      setBusy(false);
    }
  }

  async function open(projectId: string) {
    setInvitation(undefined);
    setSelected(await team<Detail>("project", { projectId }));
  }

  const joining = status?.initialized && mode === "accept";
  const initial = status && !status.initialized;
  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <h2>Équipe et dossiers partagés</h2>
          <p>
            Partagez un dossier avec des membres invités sur cette installation
            Agora.
          </p>
        </div>
      </div>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {!status && (
        <button
          className="button"
          disabled={busy}
          onClick={() => void run(() => refresh())}
        >
          Vérifier la connexion à l’API
        </button>
      )}
      {status && !status.user && (
        <section className="panel project-form">
          <h3>
            {initial
              ? "Créer le premier compte"
              : joining
                ? "Accepter une invitation"
                : "Se connecter"}
          </h3>
          <form
            onSubmit={(event) => {
              const input = formValues(event);
              void run(async () => {
                await team(
                  initial ? "bootstrap" : joining ? "accept" : "login",
                  input,
                );
                await refresh();
              });
            }}
          >
            <div className="form-grid">
              {(initial || joining) && (
                <label>
                  Nom
                  <input
                    name="name"
                    autoComplete="name"
                    required={Boolean(initial)}
                    minLength={2}
                    maxLength={100}
                  />
                </label>
              )}
              <label>
                E-mail
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  maxLength={200}
                />
              </label>
              <label>
                Mot de passe
                <input
                  name="password"
                  type="password"
                  autoComplete={
                    initial || joining ? "new-password" : "current-password"
                  }
                  required
                  minLength={12}
                  maxLength={128}
                />
              </label>
              {joining && (
                <label>
                  Code d’invitation
                  <input
                    name="code"
                    autoComplete="off"
                    required
                    minLength={43}
                    maxLength={43}
                  />
                </label>
              )}
            </div>
            <div className="form-footer">
              <button className="button primary" disabled={busy}>
                {initial
                  ? "Créer le compte"
                  : joining
                    ? "Rejoindre le projet"
                    : "Se connecter"}
              </button>
              {status.initialized && (
                <button
                  type="button"
                  className="button"
                  onClick={() => setMode(joining ? "login" : "accept")}
                >
                  {joining
                    ? "Retour à la connexion"
                    : "J’ai un code d’invitation"}
                </button>
              )}
            </div>
          </form>
        </section>
      )}
      {status?.user && (
        <>
          <div className="project-toolbar">
            <strong>{status.user.name}</strong>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await team("logout");
                  setSelected(undefined);
                  setInvitation(undefined);
                  await refresh();
                })
              }
            >
              Se déconnecter
            </button>
          </div>
          <div className="catalog-grid">
            {status.projects.map((item) => (
              <article className="panel catalog-card" key={item.id}>
                <span className="eyebrow">{roleName[item.role]}</span>
                <h3>{item.title}</h3>
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => void run(() => open(item.id))}
                >
                  Ouvrir <ArrowRight size={16} />
                </button>
              </article>
            ))}
          </div>
          {selected && (
            <section
              className="panel project-form"
              key={selected.id + ":" + selected.revision}
            >
              <span className="eyebrow">{roleName[selected.role]}</span>
              <h3>{selected.title}</h3>
              {selected.role === "READER" ? (
                <p className="draft-preview">{selected.notes}</p>
              ) : (
                <form
                  onSubmit={(event) => {
                    const input = formValues(event);
                    void run(async () => {
                      const next = await team<Detail>("edit-project", {
                        ...input,
                        projectId: selected.id,
                        revision: selected.revision,
                      });
                      setSelected(next);
                      await refresh();
                      setNotice("Dossier enregistré.");
                    });
                  }}
                >
                  <div className="form-grid">
                    <label className="span-two">
                      Titre du dossier
                      <input
                        name="title"
                        required
                        minLength={2}
                        maxLength={160}
                        defaultValue={selected.title}
                      />
                    </label>
                    <label className="span-two">
                      Notes partagées
                      <textarea
                        name="notes"
                        rows={5}
                        maxLength={4600}
                        defaultValue={selected.notes}
                      />
                    </label>
                  </div>
                  <div className="form-footer">
                    <button className="button primary" disabled={busy}>
                      Enregistrer le dossier
                    </button>
                    <button
                      type="button"
                      className="button"
                      disabled={busy}
                      onClick={() => void run(() => open(selected.id))}
                    >
                      Recharger le dossier
                    </button>
                  </div>
                </form>
              )}
              <h3>
                <Users size={17} /> Membres
              </h3>
              <ul className="project-actions">
                {selected.members.map((member) => (
                  <li key={member.id}>
                    {member.name} · {roleName[member.role]}
                    {selected.role === "OWNER" && member.role !== "OWNER" && (
                      <button
                        type="button"
                        className="button"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            await team("remove-member", {
                              projectId: selected.id,
                              userId: member.id,
                            });
                            await open(selected.id);
                          })
                        }
                      >
                        Retirer {member.name}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {selected.role === "OWNER" && (
                <>
                  <h3>Inviter un membre</h3>
                  <form
                    onSubmit={(event) => {
                      const form = event.currentTarget;
                      const input = formValues(event);
                      void run(async () => {
                        const result = await team<{
                          code: string;
                          email: string;
                        }>("invite", { ...input, projectId: selected.id });
                        await open(selected.id);
                        setInvitation(result);
                        form.reset();
                      });
                    }}
                  >
                    <div className="form-grid">
                      <label>
                        E-mail à inviter
                        <input
                          type="email"
                          name="email"
                          maxLength={200}
                          required
                        />
                      </label>
                      <label>
                        Rôle
                        <select name="role">
                          <option value="EDITOR">Membre</option>
                          <option value="READER">Lecture seule</option>
                        </select>
                      </label>
                    </div>
                    <div className="form-footer">
                      <button className="button" disabled={busy}>
                        Créer le code d’invitation
                      </button>
                    </div>
                  </form>
                  {invitation && (
                    <div className="notice">
                      <div>
                        <p>
                          Code à transmettre à {invitation.email} · valable sept
                          jours · usage unique.
                        </p>
                        <code className="draft-preview">{invitation.code}</code>
                        <button
                          className="button"
                          onClick={() =>
                            void run(async () => {
                              await navigator.clipboard.writeText(
                                invitation.code,
                              );
                              setNotice("Code copié.");
                            })
                          }
                        >
                          <Clipboard size={16} /> Copier le code
                        </button>
                      </div>
                    </div>
                  )}
                  {!!selected.invitations.length && (
                    <p className="muted">
                      Invitations en attente ·{" "}
                      {selected.invitations
                        .map(
                          (item) =>
                            item.email + " (" + roleName[item.role] + ")",
                        )
                        .join(", ")}
                    </p>
                  )}
                </>
              )}
            </section>
          )}
          <section className="panel project-form">
            <h3>Créer un dossier partagé</h3>
            <p>
              Vous choisissez les informations du projet local à copier dans le
              dossier.
            </p>
            <form
              key={project.id}
              onSubmit={(event) => {
                const input = formValues(event);
                void run(async () => {
                  const created = await team<TeamProject>(
                    "create-project",
                    input,
                  );
                  await refresh();
                  await open(created.id);
                });
              }}
            >
              <div className="form-grid">
                <label className="span-two">
                  Titre du nouveau dossier
                  <input
                    name="title"
                    required
                    minLength={2}
                    maxLength={160}
                    defaultValue={project.title}
                  />
                </label>
                <label className="span-two">
                  Notes à partager
                  <textarea
                    name="notes"
                    rows={3}
                    maxLength={4600}
                    placeholder="Ex. organisation du repérage"
                  />
                </label>
              </div>
              <div className="form-footer">
                <button className="button primary" disabled={busy}>
                  <Plus size={16} /> Créer le dossier
                </button>
              </div>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
