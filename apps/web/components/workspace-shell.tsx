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
    title: "The film",
    links: [
      { href: "/espace", label: "Overview" },
      { href: "/projets", label: "My project" },
      { href: "/copilote", label: "Action plan" },
      { href: "/production", label: "Production" },
      { href: "/equipe", label: "Team" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: "/financements", label: "Funding" },
      { href: "/festivals", label: "Festivals & distribution" },
      { href: "/carte", label: "Location map" },
      { href: "/reseau", label: "Professional network" },
      { href: "/veille", label: "Monitoring" },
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
        (!work.tracking[item.id] || work.tracking[item.id] === "To prepare"),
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
        Skip to content
      </a>
      {menu && (
        <button
          className="nav-scrim"
          aria-label="Close the menu"
          onClick={() => setMenu(false)}
        />
      )}
      <aside ref={sidebarRef} className={"sidebar " + (menu ? "is-open" : "")}>
        <Link href="/" className="brand" aria-label="Agora, home">
          <img src="/assets/logo.svg" alt="" width="28" height="28" />
          <strong>Agora</strong>
        </Link>
        <button
          className="mobile-close icon-button"
          aria-label="Close the menu"
          onClick={() => setMenu(false)}
        >
          <X />
        </button>
        <nav aria-label="Main navigation">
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
          About & credits
        </button>
      </aside>
      <div className="workspace-body">
        <header className="top-header">
          <button
            ref={menuRef}
            className="mobile-menu icon-button"
            aria-label="Open the menu"
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <button
            className="profile-button"
            aria-label="Choose the active project"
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
              <button type="submit" aria-label="Search">
                <Search size={16} />
              </button>
              <input
                aria-label="Global search"
                placeholder="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </form>
            <button
              className="notification-button icon-button"
              aria-label="Upcoming deadlines"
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
              <h3>Deadlines within 30 days</h3>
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
                <p>No upcoming deadline in the catalogue.</p>
              )}
            </div>
          )}
          {profile && (
            <div className="popover profile-popover">
              <h3>Local workspace</h3>
              <label>
                Active project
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
                Edit my project
              </Link>
            </div>
          )}
        </header>
        <main id="main">
          {storageError && (
            <p className="notice" role="alert">
              The browser is blocking saves. New changes may be lost when you
              reload.
            </p>
          )}
          {children}
        </main>
      </div>
      {credits && (
        <Modal title="About Agora" onClose={() => setCredits(false)}>
          <p>
            Agora helps you prepare film projects, follow their application
            files and build a catalogue from sources entered by hand.
          </p>
          <p>
            The data is saved in this browser. Clearing the site data clears
            your workspace. The local background map is included. The
            OpenStreetMap option loads the tiles of the area shown from the
            Internet.
          </p>
          <WorkspaceBackup onRestore={() => setCredits(false)} />
          <h3>Photographs and identity</h3>
          <a
            className="text-link"
            href="/assets/ASSETS.md"
            target="_blank"
            rel="noreferrer"
          >
            See the authors and licences
          </a>
          <p>
            Original logo supplied by the project team. Photographs of Tunisia:
            Wikimedia Commons. Authors and licences are listed in the project's
            ASSETS.md file.
          </p>
          <p>
            The pictures only show the mood of a place. They do not prove that
            it is available.
          </p>
        </Modal>
      )}
    </div>
  );
}
