"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { Search, Bell, ChevronDown, Menu, X } from "lucide-react";
import { useWorkspace } from "./workspace-provider";
import { Modal } from "./ui/modal";
import { WorkspaceBackup } from "./workspace-backup";
import { dateLabel } from "../data/demo";
import { localDate } from "../lib/workspace";
const navigation = [
  {
    title: "Le film",
    links: [
      { href: "/espace", label: "Vue d’ensemble" },
      { href: "/projets", label: "Mon projet" },
      { href: "/copilote", label: "Plan d’action" },
      { href: "/production", label: "Production" },
      { href: "/equipe", label: "Équipe" },
    ],
  },
  {
    title: "Ressources",
    links: [
      { href: "/financements", label: "Financements" },
      { href: "/festivals", label: "Festivals & diffusion" },
      { href: "/carte", label: "Carte de tournage" },
      { href: "/reseau", label: "Réseau professionnel" },
      { href: "/veille", label: "Veille" },
    ],
  },
];
export function WorkspaceShell({ children }: { children: ReactNode }) {
  const path = usePathname(),
    router = useRouter(),
    { project, savedProjects, selectProject, storageError, catalog, work } =
      useWorkspace();
  const [menu, setMenu] = useState(false),
    [profile, setProfile] = useState(false),
    [notifications, setNotifications] = useState(false),
    [query, setQuery] = useState(""),
    [credits, setCredits] = useState(false);
  const soon = new Date();
  soon.setDate(soon.getDate() + 30);
  const today = localDate();
  const cutoff = localDate(soon);
  const alerts = [
    ...catalog.funding.map((item) => ({ ...item, href: "/financements" })),
    ...catalog.festivals.map((item) => ({ ...item, href: "/festivals" })),
  ]
    .filter(
      (item) =>
        item.deadline >= today &&
        item.deadline <= cutoff &&
        (!work.tracking[item.id] || work.tracking[item.id] === "À préparer"),
    )
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  const sidebarRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menu) return;
    const sidebar = sidebarRef.current;
    const menuButton = menuRef.current;
    const links = () =>
      Array.from(
        sidebar?.querySelectorAll<HTMLElement>(
          "a[href],button:not([disabled])",
        ) ?? [],
      ).filter((el) => el.getClientRects().length > 0);
    links()[0]?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenu(false);
        return;
      }
      if (event.key === "Tab") {
        const items = links();
        const first = items[0],
          last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", handleKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previousOverflow;
      menuButton?.focus();
    };
  }, [menu]);
  if (path === "/") return <main id="main">{children}</main>;

  return (
    <div className="workspace">
      <a className="skip-link" href="#main">
        Aller au contenu
      </a>
      {menu && (
        <button
          className="nav-scrim"
          aria-label="Fermer le menu"
          onClick={() => setMenu(false)}
        />
      )}
      <aside ref={sidebarRef} className={"sidebar " + (menu ? "is-open" : "")}>
        <Link href="/" className="brand" aria-label="Agora, accueil">
          <img src="/assets/logo.svg" alt="" width="28" height="28" />
          <strong>Agora</strong>
        </Link>
        <button
          className="mobile-close icon-button"
          aria-label="Fermer le menu"
          onClick={() => setMenu(false)}
        >
          <X />
        </button>
        <nav aria-label="Navigation principale">
          {navigation.map((group) => (
            <div className="nav-group" key={group.title}>
              <p>{group.title}</p>
              {group.links.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMenu(false)}
                  className={"nav-link " + (path === href ? "active" : "")}
                  aria-current={path === href ? "page" : undefined}
                >
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <button className="credits-button" onClick={() => setCredits(true)}>
          À propos & crédits
        </button>
      </aside>
      <div className="workspace-body">
        <header className="top-header">
          <button
            ref={menuRef}
            className="mobile-menu icon-button"
            aria-label="Ouvrir le menu"
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <button
            className="profile-button"
            aria-label="Choisir le projet actif"
            aria-expanded={profile}
            onClick={() => {
              setProfile(!profile);
              setNotifications(false);
            }}
          >
            <span>{project.title}</span>
            <ChevronDown size={15} />
          </button>
          <div className="header-tools">
            <form
              className="global-search"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                router.push("/recherche?q=" + encodeURIComponent(query));
              }}
            >
              <button type="submit" aria-label="Rechercher">
                <Search size={16} />
              </button>
              <input
                aria-label="Recherche globale"
                placeholder="Rechercher"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </form>
            <button
              className="notification-button icon-button"
              aria-label="Échéances à venir"
              aria-expanded={notifications}
              onClick={() => {
                setNotifications(!notifications);
                setProfile(false);
              }}
            >
              <Bell size={18} />
              {alerts.length > 0 && <i />}
            </button>
          </div>
          {notifications && (
            <div className="popover notification-popover">
              <h3>Échéances à 30 jours</h3>
              {alerts.length ? (
                alerts.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href + "?q=" + encodeURIComponent(item.name)}
                    onClick={() => setNotifications(false)}
                  >
                    {item.name} · {dateLabel(item.deadline)}
                  </Link>
                ))
              ) : (
                <p>Aucune échéance à venir dans le catalogue.</p>
              )}
            </div>
          )}
          {profile && (
            <div className="popover profile-popover">
              <h3>Espace local</h3>
              <label>
                Projet actif
                <select
                  value={project.id}
                  onChange={(e) => selectProject(e.target.value)}
                >
                  {savedProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
              <Link href="/projets" onClick={() => setProfile(false)}>
                Modifier mon projet
              </Link>
            </div>
          )}
        </header>
        <main id="main">
          {storageError && (
            <p className="notice" role="alert">
              Le navigateur bloque l’enregistrement. Les nouvelles modifications
              risquent d’être perdues au rechargement.
            </p>
          )}
          {children}
        </main>
      </div>
      {credits && (
        <Modal title="À propos d’Agora" onClose={() => setCredits(false)}>
          <p>
            Agora permet de préparer des projets audiovisuels, de suivre leurs
            dossiers et de constituer un catalogue à partir de sources saisies
            manuellement.
          </p>
          <p>
            Les données sont enregistrées dans ce navigateur. Effacer les
            données du site efface votre espace. Le fond de carte local est
            inclus. L’option OpenStreetMap charge les tuiles de la zone affichée
            sur Internet.
          </p>
          <WorkspaceBackup onRestore={() => setCredits(false)} />
          <h3>Photographies et identité</h3>
          <a
            className="text-link"
            href="/assets/ASSETS.md"
            target="_blank"
            rel="noreferrer"
          >
            Consulter les auteurs et licences
          </a>
          <p>
            Logo original fourni par le porteur du projet. Photographies
            tunisiennes : Wikimedia Commons. Les auteurs et licences figurent
            dans le fichier ASSETS.md du projet.
          </p>
          <p>
            Les images illustrent l’ambiance ; elles ne constituent pas une
            preuve de disponibilité des lieux.
          </p>
        </Modal>
      )}
    </div>
  );
}
