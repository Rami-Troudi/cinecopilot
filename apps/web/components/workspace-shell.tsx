"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  House,
  Clapperboard,
  Coins,
  Tickets,
  MapPin,
  Users,
  Sparkles,
  Search,
  Bell,
  ChevronDown,
  Menu,
  X,
  Check,
  Film,
} from "lucide-react";
import { useDemo } from "./demo-provider";
import { Modal } from "./ui/modal";
const navigation = [
  { href: "/", label: "Vue d’ensemble", icon: House },
  { href: "/projets", label: "Mon projet", icon: Clapperboard },
  { href: "/financements", label: "Financements", icon: Coins },
  { href: "/festivals", label: "Festivals & diffusion", icon: Tickets },
  { href: "/carte", label: "Carte de tournage", icon: MapPin },
  { href: "/reseau", label: "Réseau professionnel", icon: Users },
  { href: "/copilote", label: "Copilote IA", icon: Sparkles },
];
export function WorkspaceShell({ children }: { children: ReactNode }) {
  const path = usePathname(),
    router = useRouter(),
    { project, savedProjects, selectProject } = useDemo();
  const [menu, setMenu] = useState(false),
    [profile, setProfile] = useState(false),
    [notifications, setNotifications] = useState(false),
    [unread, setUnread] = useState(true),
    [query, setQuery] = useState(""),
    [credits, setCredits] = useState(false);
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
        <Link href="/" className="brand" aria-label="Agora — Accueil">
          <img src="/assets/logo.svg" alt="" width="88" height="88" />
          <strong>Agora</strong>
          <span>Audiovisuel culturel</span>
        </Link>
        <button
          className="mobile-close icon-button"
          aria-label="Fermer le menu"
          onClick={() => setMenu(false)}
        >
          <X />
        </button>
        <div className="sidebar-rule" />
        <nav aria-label="Navigation principale">
          {navigation.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setMenu(false)}
              className={"nav-link " + (path === href ? "active" : "")}
              aria-current={path === href ? "page" : undefined}
            >
              <Icon size={26} strokeWidth={1.5} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-rule" />
        <div className="sidebar-art" aria-hidden="true">
          <img src="/assets/cinema.jpg" alt="" />
          <Film className="reel-decoration" strokeWidth={0.6} />
          <Clapperboard className="clap-decoration" strokeWidth={0.65} />
        </div>
        <button className="credits-button" onClick={() => setCredits(true)}>
          Crédits & démonstration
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
          <h1>
            Votre prochain plan <span>commence ici.</span>
          </h1>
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
                <Search size={19} />
              </button>
              <input
                aria-label="Recherche globale"
                placeholder="Rechercher une opportunité, un festival, un lieu..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </form>
            <button
              className="notification-button icon-button"
              aria-label="Notifications"
              aria-expanded={notifications}
              onClick={() => {
                setNotifications(!notifications);
                setProfile(false);
              }}
            >
              <Bell />
              {unread && <i />}
            </button>
            <button
              className="profile-button"
              aria-label="Menu utilisateur"
              aria-expanded={profile}
              onClick={() => {
                setProfile(!profile);
                setNotifications(false);
              }}
            >
              <span>EG</span>
              <ChevronDown size={16} />
            </button>
          </div>
          {notifications && (
            <div className="popover notification-popover">
              <h3>Vos notifications</h3>
              <small>Exemples de démonstration</small>
              <Link
                href="/financements"
                onClick={() => setNotifications(false)}
              >
                CNCI · Dossier à compléter avant le 15 décembre.
              </Link>
              <Link href="/festivals" onClick={() => setNotifications(false)}>
                Votre stratégie festivals est prête à être examinée.
              </Link>
              <button
                className="text-button"
                onClick={() => {
                  setUnread(false);
                  setNotifications(false);
                }}
              >
                <Check size={16} />
                Tout marquer comme lu
              </button>
            </div>
          )}
          {profile && (
            <div className="popover profile-popover">
              <h3>Emna Gharbi</h3>
              <p>Espace de démonstration</p>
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
        <main id="main">{children}</main>
      </div>
      {credits && (
        <Modal
          title="À propos de la démonstration"
          onClose={() => setCredits(false)}
        >
          <p>
            Agora. Les projets, profils, scores,
            programmes, dates et montants présentés sont des exemples. Aucun
            modèle IA n’est exécuté et aucune candidature n’est envoyée.
          </p>
          <p>
            Les modifications restent dans ce navigateur. Les fonds de carte
            publics utilisent OpenStreetMap ; ils nécessitent une connexion
            Internet.
          </p>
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
            Logo original fourni par le porteur du projet, géométrie conservée.
            Photographies de cinéma : Unsplash. Photographies tunisiennes :
            Wikimedia Commons. Les crédits détaillés et licences sont
            disponibles dans le fichier ASSETS.md du projet.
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
