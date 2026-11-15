"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { OfficialFunding } from "./official-funding";
import { officialProjectId } from "../lib/funding-api";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Save,
  Plus,
  ArrowRight,
  MapPin,
  SlidersHorizontal,
  FileText,
  Bookmark,
  Check,
  Info,
} from "lucide-react";
import {
  festivals,
  locations,
  professionals,
  normalize,
  dateLabel,
  money,
  documentNames,
  type Project,
  type Location,
} from "../data/demo";
import { useWorkspace, type Contact } from "./workspace-provider";
import {
  formats,
  stages,
  premiereStatuses,
  matchCall,
  sampleFunding,
  type Festival,
} from "../lib/workspace";
import { CallEditor, CallTracking, SourceDetails } from "./call-editor";
import { ContactTransfer } from "./contact-transfer";
import { ContactEditor } from "./contact-editor";
import { LocationEditor } from "./location-editor";
import { FundingCard } from "./funding-card";
import { FestivalStrategy } from "./festival-strategy";
import { ActionPlan } from "./action-plan";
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
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">Votre espace de création</span>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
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
  const { hydrated, project, importVersion } = useWorkspace();
  return hydrated ? (
    <ProjectForm key={project.id + ":" + importVersion} />
  ) : (
    <div className="page-content" role="status">
      Chargement du projet…
    </div>
  );
}
function ProjectForm() {
  const {
    project,
    setProject,
    savedProjects,
    selectProject,
    createProject,
    documents,
  } = useWorkspace();
  const [draft, setDraft] = useState<Project>(project),
    [saved, setSaved] = useState(false),
    [application, setApplication] = useState(false),
    [creating, setCreating] = useState(false),
    [newTitle, setNewTitle] = useState("");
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
        <button
          className="button primary"
          onClick={() => {
            setNewTitle("");
            setCreating(true);
          }}
        >
          <Plus size={17} /> Nouveau projet
        </button>
        <button className="button" onClick={() => setApplication(true)}>
          <FileText size={17} />
          Dossier de candidature
        </button>
      </div>
      <form
        className="panel project-form"
        onSubmit={(e) => {
          e.preventDefault();
          const title = draft.title.trim();
          if (title.length < 2) return;
          setProject({
            ...draft,
            title,
            country: draft.country.trim(),
            synopsis: draft.synopsis.trim(),
          });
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
              {formats.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Genre
            <input
              value={draft.genre}
              onChange={(e) => update("genre", e.target.value)}
            />
          </label>
          <label>
            Pays
            <input
              value={draft.country}
              onChange={(e) => update("country", e.target.value)}
            />
          </label>
          <label>
            Langues
            <input
              value={draft.languages}
              onChange={(e) => update("languages", e.target.value)}
            />
          </label>
          <label>
            Durée (minutes)
            <input
              type="number"
              min="0"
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
              {stages.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Budget cible (€)
            <input
              type="number"
              min="0"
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
          <label>
            Statut de première
            <select
              value={draft.premiere ?? "À renseigner"}
              onChange={(e) =>
                update("premiere", e.target.value as Project["premiere"])
              }
            >
              {premiereStatuses.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="span-two">
            Synopsis
            <textarea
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
        {project.budget > 0 ? (
          <>
            <p>
              {money(project.financed)} acquis sur {money(project.budget)} ·{" "}
              {Math.round((project.financed / project.budget) * 100)} %
            </p>
            <progress value={project.financed} max={project.budget} />
          </>
        ) : (
          <p>Budget cible à renseigner.</p>
        )}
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
      {creating && (
        <Modal title="Nouveau projet" onClose={() => setCreating(false)}>
          <form
            className="catalog-editor"
            onSubmit={(event) => {
              event.preventDefault();
              if (newTitle.trim().length < 2) return;
              createProject(newTitle.trim());
              setCreating(false);
            }}
          >
            <div className="form-grid">
              <label className="span-two">
                Titre du projet
                <input
                  required
                  autoFocus
                  minLength={2}
                  maxLength={120}
                  value={newTitle}
                  onChange={(event) => setNewTitle(event.target.value)}
                />
              </label>
            </div>
            <button
              className="button primary"
              type="submit"
              disabled={newTitle.trim().length < 2}
            >
              Créer le projet
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
export function FundingPage() {
  const params = useSearchParams();
  const router = useRouter();
  const official = params.get("project") === officialProjectId;
  const { project } = useWorkspace();
  function selectFundingMode(value: string) {
    const query = new URLSearchParams(params.toString());
    if (value) query.set("project", value);
    else query.delete("project");
    router.replace("/financements" + (query.size ? "?" + query : ""), {
      scroll: false,
    });
  }
  return (
    <div className="page-content">
      <PageHeading
        title="Financements"
        description="Vérifiez les règlements et préparez vos candidatures."
      />
      <div className="panel filters">
        <label>
          Projet de financement
          <select
            value={official ? officialProjectId : ""}
            onChange={(event) => selectFundingMode(event.target.value)}
          >
            <option value="">Catalogue local · {project.title}</option>
            <option value={officialProjectId}>
              Les Voix de Carthage · Sources officielles
            </option>
          </select>
        </label>
        <p className="muted">
          L’analyse officielle utilise le projet Les Voix de Carthage de l’API
          locale.
        </p>
      </div>
      {official ? <OfficialFunding /> : <LocalFunding />}
    </div>
  );
}

function LocalFunding() {
  const params = useSearchParams();
  const { favorites, catalog, project } = useWorkspace();
  const [adding, setAdding] = useState(false);
  const funding = [...catalog.funding, ...sampleFunding];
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
        (!eligible || matchCall(item, project).eligible) &&
        (!onlyFavorites || favorites.includes(item.id)),
    )
    .sort(
      (a, b) =>
        (sort === "deadline"
          ? 0
          : Number(matchCall(b, project).eligible) -
            Number(matchCall(a, project).eligible)) ||
        a.deadline.localeCompare(b.deadline),
    );
  return (
    <>
      <div className="catalog-toolbar">
        <button className="button primary" onClick={() => setAdding(true)}>
          <Plus size={16} /> Ajouter un financement
        </button>
      </div>
      {adding && <CallEditor kind="funding" onClose={() => setAdding(false)} />}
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
            {[
              ...new Set(funding.map((item) => item.stage).filter(Boolean)),
            ].map((value) => (
              <option key={value}>{value}</option>
            ))}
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
        {visible.length} opportunité{visible.length !== 1 ? "s" : ""}
        {visible.some((item) => !item.source) && " · exemples illustratifs"}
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
        La compatibilité repose sur les critères saisis. Consultez le règlement
        avant de déposer un dossier.
      </p>
    </>
  );
}
export function FestivalsPage() {
  const params = useSearchParams();
  const { catalog, project, work, toggle } = useWorkspace();
  const [query, setQuery] = useState(params.get("q") ?? ""),
    [type, setType] = useState("Tous"),
    [selected, setSelected] = useState<string | null>(null),
    [editor, setEditor] = useState<Festival | "new" | null>(null),
    [onlySelected, setOnlySelected] = useState(false);
  useEffect(() => {
    setQuery(params.get("q") ?? "");
  }, [params]);
  const records: Festival[] = [...catalog.festivals, ...festivals];
  const shortlist = work.festivalIds;
  const current = records.find((item) => item.id === selected);
  const currentMatch = current ? matchCall(current, project) : null;
  const visible = records
    .filter(
      (item) =>
        normalize(item.name + " " + item.country + " " + item.type).includes(
          normalize(query),
        ) &&
        (type === "Tous" || item.type === type) &&
        (!onlySelected || shortlist.includes(item.id)),
    )
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  return (
    <div className="page-content">
      <PageHeading
        title="Festivals & diffusion"
        description="Construisez un parcours de diffusion cohérent pour votre film."
      />
      <div className="catalog-toolbar">
        <button className="button primary" onClick={() => setEditor("new")}>
          <Plus size={16} /> Ajouter un festival
        </button>
      </div>
      {editor && (
        <CallEditor
          kind="festivals"
          item={editor === "new" ? undefined : editor}
          onClose={() => setEditor(null)}
        />
      )}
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
            {[...new Set(records.map((item) => item.type).filter(Boolean))].map(
              (value) => (
                <option key={value}>{value}</option>
              ),
            )}
          </select>
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={onlySelected}
            onChange={(event) => setOnlySelected(event.target.checked)}
          />{" "}
          Ma sélection
        </label>
      </div>
      <div className="catalog-grid">
        {visible.map((item) => (
          <article className="panel catalog-card" key={item.id}>
            <span className="eyebrow">
              {[item.country, item.type, item.source ? "" : "Exemple"]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <h3>{item.name}</h3>
            <p>{item.description}</p>
            <span className="score-badge">
              {matchCall(item, project).label}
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
                aria-pressed={shortlist.includes(item.id)}
                onClick={() => toggle("festivalIds", item.id)}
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
      {current && currentMatch && (
        <Modal title={current.name} onClose={() => setSelected(null)}>
          {!current.source && (
            <p className="demo-label">Exemple · aucune preuve vérifiée</p>
          )}
          <p>{current.description}</p>
          <h3>Conditions de première</h3>
          <p>{current.premiere}</p>
          <h3>{currentMatch.label}</h3>
          {[
            ...currentMatch.failures,
            ...currentMatch.unknown,
            ...currentMatch.checks,
          ].map((reason) => (
            <p key={reason}>{reason}</p>
          ))}
          <CallTracking id={current.id} />
          {current.source && (
            <>
              <SourceDetails source={current.source} />
              <button
                className="button"
                onClick={() => {
                  setEditor(current);
                  setSelected(null);
                }}
              >
                Modifier l’appel
              </button>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
function CalendarIcon() {
  return <span aria-hidden="true">◷</span>;
}
export function MapPage() {
  const params = useSearchParams();
  const { catalog, work, toggle } = useWorkspace();
  const [query, setQuery] = useState(params.get("q") ?? ""),
    [category, setCategory] = useState("Tous"),
    [selected, setSelected] = useState("tunis"),
    [showMarkers, setShowMarkers] = useState(true),
    [showStreetMap, setShowStreetMap] = useState(false),
    [onlySaved, setOnlySaved] = useState(false),
    [editor, setEditor] = useState<Location | "new" | null>(null);
  useEffect(() => {
    setQuery(params.get("q") ?? "");
  }, [params]);
  const saved = work.locationIds;
  const records = useMemo(
    () => [...catalog.locations, ...locations],
    [catalog.locations],
  );
  const items = useMemo(
    () =>
      records.filter(
        (item) =>
          normalize(
            item.name + " " + item.description + " " + item.category,
          ).includes(normalize(query)) &&
          (category === "Tous" || item.category === category) &&
          (!onlySaved || saved.includes(item.id)),
      ),
    [records, query, category, onlySaved, saved],
  );
  const current = items.find((item) => item.id === selected) ?? items[0];
  return (
    <div className="page-content">
      <PageHeading
        title="Carte de tournage"
        description="Explorez les lieux, comparez les ambiances et préparez vos repérages."
      />
      <div className="catalog-toolbar">
        <Link className="button" href="/carte/outils">
          Outils cartographiques
        </Link>
        <Link className="button" href="/carte/territoire">
          Territoire et logistique
        </Link>
        <button className="button primary" onClick={() => setEditor("new")}>
          <Plus size={16} /> Nouveau lieu
        </button>
      </div>
      {editor && (
        <LocationEditor
          item={editor === "new" ? undefined : editor}
          onClose={() => setEditor(null)}
          onSave={(id) => {
            setEditor(null);
            setQuery("");
            setCategory("Tous");
            setOnlySaved(false);
            setSelected(id);
          }}
        />
      )}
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
            {["Tous", ...new Set(records.map((record) => record.category))].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={showMarkers}
            onChange={(e) => setShowMarkers(e.target.checked)}
          />
          Afficher les marqueurs
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={onlySaved}
            onChange={(event) => setOnlySaved(event.target.checked)}
          />{" "}
          Mes repérages
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={showStreetMap}
            onChange={(event) => setShowStreetMap(event.target.checked)}
          />{" "}
          Fond OpenStreetMap (en ligne)
        </label>
      </div>
      <div className="map-page-grid">
        <div className="panel map-main">
          <LocationMap
            selected={current?.id ?? ""}
            onSelect={setSelected}
            items={items}
            large
            showMarkers={showMarkers}
            showStreetMap={showStreetMap}
          />
        </div>
        <aside className="panel location-inspector">
          {current ? (
            <>
              {current.image && <img src={current.image} alt={current.name} />}
              <div>
                <span className="eyebrow">{current.category}</span>
                <h3>{current.name}</h3>
                <p>{current.description}</p>
                <small>
                  {Math.abs(current.coordinates[1]).toFixed(4)}°{" "}
                  {current.coordinates[1] >= 0 ? "N" : "S"} ·{" "}
                  {Math.abs(current.coordinates[0]).toFixed(4)}°{" "}
                  {current.coordinates[0] >= 0 ? "E" : "O"}
                </small>
                <button
                  className="button primary"
                  aria-pressed={saved.includes(current.id)}
                  onClick={() => toggle("locationIds", current.id)}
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
                {catalog.locations.some((item) => item.id === current.id) && (
                  <button className="button" onClick={() => setEditor(current)}>
                    Modifier le lieu
                  </button>
                )}
              </div>
            </>
          ) : (
            <div>
              <p>Aucun lieu à afficher.</p>
            </div>
          )}
        </aside>
      </div>
      <div className="location-list">
        {items.map((l) => (
          <button
            key={l.id}
            className={"panel " + (l.id === current?.id ? "selected" : "")}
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
        {saved.length} lieu(x) dans la sélection du projet. Vérifiez l’accès et
        les autorisations de tournage.
      </p>
    </div>
  );
}
export function NetworkPage() {
  const params = useSearchParams();
  const { catalog, work, toggle } = useWorkspace();
  const [query, setQuery] = useState(params.get("q") ?? ""),
    [role, setRole] = useState("Tous"),
    [selected, setSelected] = useState<string | null>(null),
    [editor, setEditor] = useState<Contact | "new" | null>(null),
    [onlySelected, setOnlySelected] = useState(false);
  const [transferring, setTransferring] = useState(false);
  useEffect(() => {
    setQuery(params.get("q") ?? "");
  }, [params]);
  const contacts = work.contactIds;
  const records: Contact[] = [...catalog.contacts, ...professionals];
  const current = records.find((item) => item.id === selected);
  const editable = catalog.contacts.some((item) => item.id === selected);
  const visible = records.filter(
    (item) =>
      normalize(
        item.name + " " + item.company + " " + item.specialty + " " + item.role,
      ).includes(normalize(query)) &&
      (role === "Tous" || item.role === role) &&
      (!onlySelected || contacts.includes(item.id)),
  );
  return (
    <div className="page-content">
      <PageHeading
        title="Réseau professionnel"
        description="Rencontrez les compétences et les partenaires qui font avancer votre projet."
      />
      <div className="catalog-toolbar">
        <button className="button" onClick={() => setTransferring(true)}>
          Importer ou exporter des contacts
        </button>
        <button className="button primary" onClick={() => setEditor("new")}>
          <Plus size={16} /> Nouveau contact
        </button>
      </div>
      {transferring && (
        <ContactTransfer onClose={() => setTransferring(false)} />
      )}
      {editor && (
        <ContactEditor
          item={editor === "new" ? undefined : editor}
          onClose={() => setEditor(null)}
        />
      )}
      <div className="panel filters">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Rechercher un partenaire..."
        />
        <label>
          Activité
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {["Tous", ...new Set(records.map((p) => p.role))].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={onlySelected}
            onChange={(event) => setOnlySelected(event.target.checked)}
          />{" "}
          Mes contacts du projet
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
                aria-pressed={contacts.includes(person.id)}
                onClick={() => toggle("contactIds", person.id)}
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
          {!editable && <p className="demo-label">Profil fictif</p>}
          <h3>{[current.role, current.company].filter(Boolean).join(" · ")}</h3>
          {current.specialty && <p>{current.specialty}</p>}
          {current.email && (
            <a className="text-link" href={"mailto:" + current.email}>
              {current.email}
            </a>
          )}
          <div className="form-footer">
            <button
              className="button primary"
              onClick={() => toggle("contactIds", current.id)}
            >
              {contacts.includes(current.id)
                ? "Retirer du projet"
                : "Ajouter au projet"}
            </button>
            {editable && (
              <button
                className="button"
                onClick={() => {
                  setEditor(current);
                  setSelected(null);
                }}
              >
                Modifier le contact
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
export function CopilotPage() {
  const { project } = useWorkspace();
  return (
    <div className="page-content">
      <PageHeading
        title="Préparer votre projet"
        description="Suivez les pièces manquantes, les échéances et les repérages."
      />
      <div className="copilot-page-grid">
        <ActionPlan expanded />
        <aside className="panel context-panel">
          <span className="eyebrow">Contexte du projet</span>
          <h3>{project.title}</h3>
          <p>
            {project.format}
            {project.duration ? ` · ${project.duration} min` : ""}
          </p>
          <p>
            {project.stage}
            {project.country && ` · ${project.country}`}
          </p>
          <p>{project.synopsis}</p>
          {project.budget > 0 && <strong>{money(project.budget)}</strong>}
          <Link href="/projets" className="text-link">
            Modifier le contexte <ArrowRight size={16} />
          </Link>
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
  const { catalog } = useWorkspace();
  const entries = [
    ...[...catalog.funding, ...sampleFunding].map((f) => ({
      title: f.name,
      detail: f.organization + " · " + f.short,
      type: "Financement",
      url: "/financements?q=" + encodeURIComponent(f.name),
    })),
    ...[...catalog.festivals, ...festivals].map((f) => ({
      title: f.name,
      detail: f.country,
      type: "Festival",
      url: "/festivals?q=" + encodeURIComponent(f.name),
    })),
    ...[...catalog.locations, ...locations].map((l) => ({
      title: l.name,
      detail: l.category,
      type: "Lieu",
      url: "/carte?q=" + encodeURIComponent(l.name),
    })),
    ...[...catalog.contacts, ...professionals].map((p) => ({
      title: p.name,
      detail: p.specialty,
      type: "Professionnel",
      url: "/reseau?q=" + encodeURIComponent(p.name),
    })),
  ];
  const visible = entries.filter((e) =>
    normalize(e.title + " " + e.detail).includes(normalize(query)),
  );
  return (
    <div className="page-content">
      <PageHeading
        title="Recherche"
        description="Retrouvez les appels, lieux et partenaires dans votre espace."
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
