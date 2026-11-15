"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { OfficialFunding } from "./official-funding";
import { officialProjectId } from "../lib/funding-api";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import {
  Search,
  Save,
  Plus,
  ArrowRight,
  MapPin,
  SlidersHorizontal,
  FileText,
  Mail,
  Bookmark,
  Check,
  Info,
} from "lucide-react";
import {
  funding,
  festivals,
  locations,
  professionals,
  normalize,
  dateLabel,
  money,
  documentNames,
  type Project,
} from "../data/demo";
import { useDemo } from "./demo-provider";
import { FundingCard } from "./funding-card";
import { FestivalStrategy } from "./festival-strategy";
import { CopilotPanel } from "./copilot-panel";
import { Application } from "./application";
import { Modal } from "./ui/modal";
const LocationMap = dynamic(
  () => import("./location-map").then((m) => m.LocationMap),
  {
    ssr: false,
    loading: () => <div className="map-skeleton">Chargement de la carte…</div>,
  },
);
function PageHeading({
  title,
  description,
  mode = "Mode démonstration",
}: {
  title: string;
  description: string;
  mode?: string;
}) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">Votre espace de création</span>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <span className="demo-label">{mode}</span>
    </div>
  );
}
function SearchField({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (s: string) => void;
  placeholder: string;
}) {
  return (
    <label className="search-field">
      <Search size={18} />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </label>
  );
}
export function ProjectPage() {
  const { hydrated, project } = useDemo();
  return hydrated ? (
    <ProjectForm key={project.id} />
  ) : (
    <div className="page-content" role="status">
      Chargement du projet…
    </div>
  );
}
function ProjectForm() {
  const { project, setProject, savedProjects, selectProject, documents } =
    useDemo();
  const [draft, setDraft] = useState<Project>(project),
    [saved, setSaved] = useState(false),
    [application, setApplication] = useState(false);
  function update<K extends keyof Project>(key: K, value: Project[K]) {
    setDraft((p) => ({ ...p, [key]: value }));
    setSaved(false);
  }
  return (
    <div className="page-content">
      <PageHeading
        title="Mon projet"
        description="Un même projet, toutes les opportunités pour le faire grandir."
      />
      <div className="project-toolbar">
        <label>
          Projet actif{" "}
          <select
            aria-label="Projet actif"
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
        <button className="button" onClick={() => setApplication(true)}>
          <FileText size={17} />
          Dossier de candidature
        </button>
      </div>
      <form
        className="panel project-form"
        onSubmit={(e) => {
          e.preventDefault();
          setProject({ ...draft, title: draft.title.trim() });
          setSaved(true);
        }}
      >
        <h3>La fiche de votre film</h3>
        <div className="form-grid">
          <label className="span-two">
            Titre du projet
            <input
              required
              minLength={2}
              maxLength={120}
              value={draft.title}
              onChange={(e) => update("title", e.target.value)}
            />
          </label>
          <label>
            Format
            <select
              value={draft.format}
              onChange={(e) => update("format", e.target.value)}
            >
              {["Documentaire", "Fiction", "Court métrage", "Animation"].map(
                (v) => (
                  <option key={v}>{v}</option>
                ),
              )}
            </select>
          </label>
          <label>
            Genre
            <input
              required
              value={draft.genre}
              onChange={(e) => update("genre", e.target.value)}
            />
          </label>
          <label>
            Pays
            <input
              required
              value={draft.country}
              onChange={(e) => update("country", e.target.value)}
            />
          </label>
          <label>
            Langues
            <input
              required
              value={draft.languages}
              onChange={(e) => update("languages", e.target.value)}
            />
          </label>
          <label>
            Durée (minutes)
            <input
              required
              type="number"
              min="1"
              max="999"
              value={draft.duration}
              onChange={(e) => update("duration", Number(e.target.value))}
            />
          </label>
          <label>
            Stade de production
            <select
              value={draft.stage}
              onChange={(e) => update("stage", e.target.value)}
            >
              {[
                "En écriture",
                "En développement",
                "En production",
                "En postproduction",
                "Terminé",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Budget cible (€)
            <input
              required
              type="number"
              min="1"
              value={draft.budget}
              onChange={(e) => update("budget", Number(e.target.value))}
            />
          </label>
          <label>
            Financement acquis (€)
            <input
              required
              type="number"
              min="0"
              max={draft.budget}
              value={draft.financed}
              onChange={(e) => update("financed", Number(e.target.value))}
            />
          </label>
          <label className="span-two">
            Synopsis
            <textarea
              required
              rows={4}
              value={draft.synopsis}
              onChange={(e) => update("synopsis", e.target.value)}
            />
          </label>
          <label>
            Équipe
            <textarea
              rows={3}
              value={draft.team}
              onChange={(e) => update("team", e.target.value)}
            />
          </label>
          <label>
            Objectifs de diffusion
            <textarea
              rows={3}
              value={draft.goals}
              onChange={(e) => update("goals", e.target.value)}
            />
          </label>
        </div>
        <div className="form-footer">
          <button className="button primary" type="submit">
            <Save size={17} />
            Enregistrer le projet
          </button>
          {saved && (
            <span role="status">
              <Check size={16} />
              Projet enregistré dans ce navigateur.
            </span>
          )}
        </div>
      </form>
      <section className="panel document-panel">
        <h3>Documents & financement</h3>
        <p>
          {money(project.financed)} acquis sur {money(project.budget)} ·{" "}
          {Math.round((project.financed / project.budget) * 100)} %
        </p>
        <progress value={project.financed} max={project.budget} />
        <div className="document-grid">
          {documentNames.map((name) => (
            <button key={name} onClick={() => setApplication(true)}>
              <FileText />
              <strong>{name}</strong>
              <span
                className={
                  "status " + (documents[name] === "Présent" ? "present" : "")
                }
              >
                {documents[name]}
              </span>
            </button>
          ))}
        </div>
      </section>
      {application && <Application onClose={() => setApplication(false)} />}
    </div>
  );
}
export function FundingPage() {
  const params = useSearchParams();
  const router = useRouter();
  const official = params.get("project") === officialProjectId;
  return (
    <div className="page-content">
      <PageHeading
        title="Financements"
        description="Repérez les fonds adaptés, comprenez les critères et préparez votre prochaine candidature."
        mode={official ? "Sources officielles" : "Mode démonstration"}
      />
      <div className="panel filters">
        <label>
          Projet de financement
          <select value={official ? officialProjectId : ""} onChange={(event) => {
            const query = new URLSearchParams(params.toString());
            if (event.target.value) query.set("project", event.target.value);
            else query.delete("project");
            router.replace("/financements" + (query.size ? "?" + query.toString() : ""), { scroll: false });
          }}>
            <option value="">Projets de démonstration</option>
            <option value={officialProjectId}>Les Voix de Carthage</option>
          </select>
        </label>
        <p className="muted">
          Le projet de financement est sélectionné ici. Les projets de l’espace de démonstration restent locaux au navigateur.
        </p>
      </div>
      {official ? <OfficialFunding /> : <DemoFunding />}
    </div>
  );
}

function DemoFunding() {
  const params = useSearchParams();
  const { favorites } = useDemo();
  const [query, setQuery] = useState(""),
    [stage, setStage] = useState("Tous"),
    [sort, setSort] = useState("score"),
    [eligible, setEligible] = useState(false),
    [onlyFavorites, setOnlyFavorites] = useState(false);
  useEffect(() => {
    setQuery(params.get("q") ?? "");
    setEligible(params.get("eligible") === "1");
    setSort(params.get("sort") ?? "score");
  }, [params]);
  const visible = funding
    .filter(
      (item) =>
        normalize(
          item.name +
            " " +
            item.organization +
            " " +
            item.short +
            " " +
            item.country,
        ).includes(normalize(query)) &&
        (stage === "Tous" || item.stage === stage) &&
        (!eligible || item.eligible) &&
        (!onlyFavorites || favorites.includes(item.id)),
    )
    .sort((a, b) =>
      sort === "deadline"
        ? a.deadline.localeCompare(b.deadline)
        : b.score - a.score,
    );
  return (
    <>
      <div className="panel filters">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Rechercher un financement..."
        />
        <label>
          Stade
          <select value={stage} onChange={(e) => setStage(e.target.value)}>
            <option>Tous</option>
            <option>Développement</option>
            <option>Production</option>
          </select>
        </label>
        <label>
          Trier par
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="score">Compatibilité</option>
            <option value="deadline">Échéance</option>
          </select>
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={eligible}
            onChange={(e) => setEligible(e.target.checked)}
          />
          Critères compatibles
        </label>
        <button
          className={"button " + (onlyFavorites ? "selected" : "")}
          aria-pressed={onlyFavorites}
          onClick={() => setOnlyFavorites(!onlyFavorites)}
        >
          <Bookmark size={16} />
          Favoris ({favorites.length})
        </button>
      </div>
      <p className="results-count">
        {visible.length} opportunité{visible.length > 1 ? "s" : ""} · exemples
        illustratifs
      </p>
      <div className="funding-list standalone-funding">
        {visible.map((item) => (
          <FundingCard key={item.id} item={item} />
        ))}
      </div>
      {!visible.length && (
        <div className="empty-state">
          <Search />
          <h3>Aucune opportunité pour ces critères</h3>
          <button
            className="button"
            onClick={() => {
              setQuery("");
              setStage("Tous");
              setEligible(false);
              setOnlyFavorites(false);
            }}
          >
            Réinitialiser les filtres
          </button>
        </div>
      )}
      <p className="notice">
        <Info size={18} />
        Les critères et scores sont simulés. Une règle obligatoire non
        satisfaite bloque l’éligibilité, même si le score est élevé.
      </p>
    </>
  );
}
export function FestivalsPage() {
  const [query, setQuery] = useState(""),
    [type, setType] = useState("Tous"),
    [selected, setSelected] = useState<string | null>(null);
  const [shortlist, setShortlist] = useState<string[]>([]);
  const current = festivals.find((f) => f.id === selected);
  const visible = festivals.filter(
    (f) =>
      normalize(f.name + " " + f.country).includes(normalize(query)) &&
      (type === "Tous" || f.type === type),
  );
  return (
    <div className="page-content">
      <PageHeading
        title="Festivals & diffusion"
        description="Construisez un parcours de diffusion cohérent pour votre film."
      />
      <FestivalStrategy detailed />
      <div className="panel filters">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Rechercher un festival..."
        />
        <label>
          Catégorie
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option>Tous</option>
            <option>Documentaire</option>
            <option>Méditerranée</option>
          </select>
        </label>
      </div>
      <div className="catalog-grid">
        {visible.map((item) => (
          <article className="panel catalog-card" key={item.id}>
            <span className="eyebrow">
              {item.country} · {item.type}
            </span>
            <h3>{item.name}</h3>
            <p>{item.description}</p>
            <span className="score-badge">
              {item.score} % · score illustratif
            </span>
            <p>
              <CalendarIcon /> {dateLabel(item.deadline)}
            </p>
            <p className="muted">{item.premiere}</p>
            <div className="card-actions">
              <button className="button" onClick={() => setSelected(item.id)}>
                Conditions & détails
              </button>
              <button
                className="icon-button"
                aria-label={
                  (shortlist.includes(item.id) ? "Retirer " : "Ajouter ") +
                  item.name +
                  " à la sélection"
                }
                onClick={() =>
                  setShortlist((list) =>
                    list.includes(item.id)
                      ? list.filter((id) => id !== item.id)
                      : [...list, item.id],
                  )
                }
              >
                {shortlist.includes(item.id) ? <Check /> : <Plus />}
              </button>
            </div>
          </article>
        ))}
      </div>
      {!visible.length && (
        <p className="empty-state">
          Aucun festival ne correspond à votre recherche.
        </p>
      )}
      <p className="notice">
        {shortlist.length} festival(s) dans votre sélection. Les conditions de
        première peuvent être incompatibles ; vérifiez-les avant de déposer
        plusieurs dossiers.
      </p>
      {current && (
        <Modal title={current.name} onClose={() => setSelected(null)}>
          <p className="demo-label">Données de démonstration</p>
          <p>{current.description}</p>
          <h3>Conditions de première</h3>
          <p>
            {current.premiere}. Ne promettez pas une première exclusive à
            plusieurs festivals.
          </p>
          <h3>Pièces à préparer</h3>
          <ul>
            <li>Copie de visionnage et sous-titres</li>
            <li>Synopsis, fiche technique et dossier de presse</li>
            <li>Historique des diffusions et statut de première</li>
          </ul>
          <p>
            Les dates et critères ne sont pas vérifiés. Source et preuve : non
            disponibles dans cette démonstration.
          </p>
        </Modal>
      )}
    </div>
  );
}
function CalendarIcon() {
  return <span aria-hidden="true">◷</span>;
}
export function MapPage() {
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState("Tous"),
    [selected, setSelected] = useState("tunis"),
    [showMarkers, setShowMarkers] = useState(true),
    [saved, setSaved] = useState<string[]>([]);
  const items = locations.filter(
    (l) =>
      normalize(l.name + " " + l.description).includes(normalize(query)) &&
      (category === "Tous" || l.category === category),
  );
  const current = locations.find((l) => l.id === selected)!;
  return (
    <div className="page-content">
      <PageHeading
        title="Carte de tournage"
        description="Explorez les lieux, comparez les ambiances et préparez vos repérages."
      />
      <div className="panel filters">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Rechercher un lieu..."
        />
        <label>
          Environnement
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {["Tous", "Ville", "Littoral", "Nature"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={showMarkers}
            onChange={(e) => setShowMarkers(e.target.checked)}
          />
          Couche : lieux de tournage
        </label>
      </div>
      <div className="map-page-grid">
        <div className="panel map-main">
          <LocationMap
            selected={selected}
            onSelect={setSelected}
            items={items}
            large
            showMarkers={showMarkers}
          />
        </div>
        <aside className="panel location-inspector">
          <img src={current.image} alt={current.name} />
          <div>
            <span className="eyebrow">{current.category} · Tunisie</span>
            <h3>{current.name}</h3>
            <p>{current.description}</p>
            <small>
              {current.coordinates[1].toFixed(4)}° N ·{" "}
              {current.coordinates[0].toFixed(4)}° E
            </small>
            <button
              className="button primary"
              onClick={() =>
                setSaved((list) =>
                  list.includes(current.id)
                    ? list.filter((id) => id !== current.id)
                    : [...list, current.id],
                )
              }
            >
              {saved.includes(current.id) ? (
                <Check size={18} />
              ) : (
                <Plus size={18} />
              )}{" "}
              {saved.includes(current.id)
                ? "Retirer du repérage"
                : "Ajouter au repérage"}
            </button>
          </div>
        </aside>
      </div>
      <div className="location-list">
        {items.map((l) => (
          <button
            key={l.id}
            className={"panel " + (l.id === selected ? "selected" : "")}
            onClick={() => setSelected(l.id)}
          >
            <MapPin size={18} />
            <span>{l.name}</span>
            <small>{l.category}</small>
          </button>
        ))}
      </div>
      {!items.length && (
        <p className="empty-state">Aucun lieu ne correspond aux filtres.</p>
      )}
      <p className="notice">
        <SlidersHorizontal size={18} />
        Repérage de démonstration · {saved.length} lieu(x) sélectionné(s).
        L’analyse automatique du scénario et la vue 3D seront connectées
        ultérieurement.
      </p>
    </div>
  );
}
export function NetworkPage() {
  const [query, setQuery] = useState(""),
    [role, setRole] = useState("Tous"),
    [selected, setSelected] = useState<string | null>(null),
    [contacts, setContacts] = useState<string[]>([]);
  const current = professionals.find((p) => p.id === selected);
  const visible = professionals.filter(
    (p) =>
      normalize(p.name + " " + p.company + " " + p.specialty).includes(
        normalize(query),
      ) &&
      (role === "Tous" || p.role === role),
  );
  return (
    <div className="page-content">
      <PageHeading
        title="Réseau professionnel"
        description="Rencontrez les compétences et les partenaires qui font avancer votre projet."
      />
      <div className="panel filters">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Rechercher un partenaire..."
        />
        <label>
          Activité
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {["Tous", ...new Set(professionals.map((p) => p.role))].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="catalog-grid">
        {visible.map((person) => (
          <article
            className="panel catalog-card professional-card"
            key={person.id}
          >
            <span className="professional-avatar">{person.initials}</span>
            <span className="eyebrow">{person.country}</span>
            <h3>{person.name}</h3>
            <strong>{person.role}</strong>
            <p>{person.specialty}</p>
            <small>{person.company}</small>
            <div className="card-actions">
              <button className="button" onClick={() => setSelected(person.id)}>
                Voir la fiche <ArrowRight size={16} />
              </button>
              <button
                className="icon-button"
                aria-label={
                  (contacts.includes(person.id) ? "Retirer " : "Ajouter ") +
                  person.name +
                  " aux contacts"
                }
                onClick={() =>
                  setContacts((list) =>
                    list.includes(person.id)
                      ? list.filter((id) => id !== person.id)
                      : [...list, person.id],
                  )
                }
              >
                {contacts.includes(person.id) ? <Check /> : <Plus />}
              </button>
            </div>
          </article>
        ))}
      </div>
      {!visible.length && (
        <p className="empty-state">
          Aucun professionnel ne correspond aux critères.
        </p>
      )}
      {current && (
        <Modal title={current.name} onClose={() => setSelected(null)}>
          <p className="demo-label">Profil entièrement fictif</p>
          <h3>
            {current.role} · {current.company}
          </h3>
          <p>
            {current.specialty}. Ce profil illustre la mise en relation
            professionnelle et ne représente pas une personne à contacter.
          </p>
          <p className="notice">
            <Mail size={18} />
            Aucun message externe ne sera envoyé dans cette démonstration.
          </p>
          <button
            className="button primary"
            onClick={() => {
              setContacts((list) =>
                list.includes(current.id) ? list : [...list, current.id],
              );
              setSelected(null);
            }}
          >
            Ajouter à mes contacts
          </button>
        </Modal>
      )}
    </div>
  );
}
export function CopilotPage() {
  const { project } = useDemo();
  return (
    <div className="page-content">
      <PageHeading
        title="Copilote IA"
        description="Un espace pour structurer vos idées et préparer la prochaine étape."
      />
      <div className="copilot-page-grid">
        <CopilotPanel expanded />
        <aside className="panel context-panel">
          <span className="eyebrow">Contexte du projet</span>
          <h3>{project.title}</h3>
          <p>
            {project.format} · {project.duration} min
          </p>
          <p>
            {project.stage} · {project.country}
          </p>
          <p>{project.synopsis}</p>
          <strong>{money(project.budget)}</strong>
          <Link href="/projets" className="text-link">
            Modifier le contexte <ArrowRight size={16} />
          </Link>
          <hr />
          <h3>Transparence</h3>
          <p>
            Réponses simulées, générées à partir de textes de démonstration.
            Aucun modèle local ou externe n’est exécuté.
          </p>
          <p>
            Les sources réelles et leurs preuves seront fournies par le futur
            service d’intelligence.
          </p>
        </aside>
      </div>
    </div>
  );
}
export function SearchPage() {
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  useEffect(() => {
    setQuery(params.get("q") ?? "");
  }, [params]);
  const entries = [
    ...funding.map((f) => ({
      title: f.name,
      detail: f.organization + " · " + f.short,
      type: "Financement",
      url: "/financements?q=" + encodeURIComponent(f.name),
    })),
    ...festivals.map((f) => ({
      title: f.name,
      detail: f.country,
      type: "Festival",
      url: "/festivals",
    })),
    ...locations.map((l) => ({
      title: l.name,
      detail: l.category,
      type: "Lieu",
      url: "/carte",
    })),
    ...professionals.map((p) => ({
      title: p.name,
      detail: p.specialty,
      type: "Professionnel",
      url: "/reseau",
    })),
  ];
  const visible = entries.filter((e) =>
    normalize(e.title + " " + e.detail).includes(normalize(query)),
  );
  return (
    <div className="page-content">
      <PageHeading
        title="Recherche"
        description="Retrouvez les opportunités, festivals, lieux et partenaires de la démonstration."
      />
      <SearchField
        value={query}
        onChange={setQuery}
        placeholder="Rechercher dans votre espace..."
      />
      <p>{visible.length} résultat(s)</p>
      <div className="search-results">
        {visible.map((e) => (
          <Link className="panel search-result" key={e.title} href={e.url}>
            <span className="eyebrow">{e.type}</span>
            <h3>{e.title}</h3>
            <p>{e.detail}</p>
            <ArrowRight />
          </Link>
        ))}
      </div>
      {!visible.length && (
        <p className="empty-state">
          Aucun résultat. Essayez « documentaire », « Tunis » ou « festival ».
        </p>
      )}
    </div>
  );
}
