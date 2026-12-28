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
    loading: () => <div className="map-skeleton">Loading the map…</div>,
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
        <span className="eyebrow">Your creative workspace</span>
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
      Loading the project…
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
        title="My project"
        description="One project, and every opportunity to help it grow."
      />
      <div className="project-toolbar">
        <label>
          Active project{" "}
          <select
            aria-label="Active project"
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
          <Plus size={17} /> New project
        </button>
        <button className="button" onClick={() => setApplication(true)}>
          <FileText size={17} />
          Application file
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
        <h3>Your film's profile</h3>
        <div className="form-grid">
          <label className="span-two">
            Project title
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
            Country
            <input
              value={draft.country}
              onChange={(e) => update("country", e.target.value)}
            />
          </label>
          <label>
            Languages
            <input
              value={draft.languages}
              onChange={(e) => update("languages", e.target.value)}
            />
          </label>
          <label>
            Running time (minutes)
            <input
              type="number"
              min="0"
              max="999"
              value={draft.duration}
              onChange={(e) => update("duration", Number(e.target.value))}
            />
          </label>
          <label>
            Production stage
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
            Target budget (€)
            <input
              type="number"
              min="0"
              value={draft.budget}
              onChange={(e) => update("budget", Number(e.target.value))}
            />
          </label>
          <label>
            Funding secured (€)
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
            Premiere status
            <select
              value={draft.premiere ?? "To enter"}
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
            Team
            <textarea
              rows={3}
              value={draft.team}
              onChange={(e) => update("team", e.target.value)}
            />
          </label>
          <label>
            Distribution goals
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
            Save the project
          </button>
          {saved && (
            <span role="status">
              <Check size={16} />
              Project saved in this browser.
            </span>
          )}
        </div>
      </form>
      <section className="panel document-panel">
        <h3>Documents & funding</h3>
        {project.budget > 0 ? (
          <>
            <p>
              {money(project.financed)} secured out of {money(project.budget)} ·{" "}
              {Math.round((project.financed / project.budget) * 100)} %
            </p>
            <progress value={project.financed} max={project.budget} />
          </>
        ) : (
          <p>Target budget to enter.</p>
        )}
        <div className="document-grid">
          {documentNames.map((name) => (
            <button key={name} onClick={() => setApplication(true)}>
              <FileText />
              <strong>{name}</strong>
              <span
                className={
                  "status " + (documents[name] === "Ready" ? "present" : "")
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
        <Modal title="New project" onClose={() => setCreating(false)}>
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
                Project title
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
              Create the project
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
        title="Funding"
        description="Check the rules and prepare your applications."
      />
      <div className="panel filters">
        <label>
          Funding project
          <select
            value={official ? officialProjectId : ""}
            onChange={(event) => selectFundingMode(event.target.value)}
          >
            <option value="">Local catalogue · {project.title}</option>
            <option value={officialProjectId}>
              Les Voix de Carthage · Official sources
            </option>
          </select>
        </label>
        <p className="muted">
          The official analysis uses the Les Voix de Carthage project of the
          local API.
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
    [stage, setStage] = useState("All"),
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
        (stage === "All" || item.stage === stage) &&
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
          <Plus size={16} /> Add funding
        </button>
      </div>
      {adding && <CallEditor kind="funding" onClose={() => setAdding(false)} />}
      <div className="panel filters">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search for funding..."
        />
        <label>
          Stage
          <select value={stage} onChange={(e) => setStage(e.target.value)}>
            <option>All</option>
            {[
              ...new Set(funding.map((item) => item.stage).filter(Boolean)),
            ].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="score">Compatibility</option>
            <option value="deadline">Deadline</option>
          </select>
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={eligible}
            onChange={(e) => setEligible(e.target.checked)}
          />
          Criteria met
        </label>
        <button
          className={"button " + (onlyFavorites ? "selected" : "")}
          aria-pressed={onlyFavorites}
          onClick={() => setOnlyFavorites(!onlyFavorites)}
        >
          <Bookmark size={16} />
          Favourites ({favorites.length})
        </button>
      </div>
      <p className="results-count">
        {visible.length}{" "}
        {visible.length === 1 ? "opportunity" : "opportunities"}
        {visible.some((item) => !item.source) && " · illustrative examples"}
      </p>
      <div className="funding-list standalone-funding">
        {visible.map((item) => (
          <FundingCard key={item.id} item={item} />
        ))}
      </div>
      {!visible.length && (
        <div className="empty-state">
          <Search />
          <h3>No opportunity matches these criteria</h3>
          <button
            className="button"
            onClick={() => {
              setQuery("");
              setStage("All");
              setEligible(false);
              setOnlyFavorites(false);
            }}
          >
            Reset the filters
          </button>
        </div>
      )}
      <p className="notice">
        <Info size={18} />
        Compatibility is based on the criteria entered. Read the rules before
        you submit an application.
      </p>
    </>
  );
}
export function FestivalsPage() {
  const params = useSearchParams();
  const { catalog, project, work, toggle } = useWorkspace();
  const [query, setQuery] = useState(params.get("q") ?? ""),
    [type, setType] = useState("All"),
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
        (type === "All" || item.type === type) &&
        (!onlySelected || shortlist.includes(item.id)),
    )
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  return (
    <div className="page-content">
      <PageHeading
        title="Festivals & distribution"
        description="Build a consistent festival route for your film."
      />
      <div className="catalog-toolbar">
        <button className="button primary" onClick={() => setEditor("new")}>
          <Plus size={16} /> Add a festival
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
          placeholder="Search for a festival..."
        />
        <label>
          Category
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option>All</option>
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
          My selection
        </label>
      </div>
      <div className="catalog-grid">
        {visible.map((item) => (
          <article className="panel catalog-card" key={item.id}>
            <span className="eyebrow">
              {[item.country, item.type, item.source ? "" : "Example"]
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
                Conditions & details
              </button>
              <button
                className="icon-button"
                aria-label={
                  (shortlist.includes(item.id) ? "Remove " : "Add ") +
                  item.name +
                  " to the selection"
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
        <p className="empty-state">No festival matches your search.</p>
      )}
      {current && currentMatch && (
        <Modal title={current.name} onClose={() => setSelected(null)}>
          {!current.source && (
            <p className="demo-label">Example · no verified evidence</p>
          )}
          <p>{current.description}</p>
          <h3>Premiere conditions</h3>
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
                Edit the call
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
    [category, setCategory] = useState("All"),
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
          (category === "All" || item.category === category) &&
          (!onlySaved || saved.includes(item.id)),
      ),
    [records, query, category, onlySaved, saved],
  );
  const current = items.find((item) => item.id === selected) ?? items[0];
  return (
    <div className="page-content">
      <PageHeading
        title="Location map"
        description="Explore the locations, compare their mood and prepare your scouting."
      />
      <div className="catalog-toolbar">
        <Link className="button" href="/carte/outils">
          Map tools
        </Link>
        <Link className="button" href="/carte/territoire">
          Territory and logistics
        </Link>
        <button className="button primary" onClick={() => setEditor("new")}>
          <Plus size={16} /> New location
        </button>
      </div>
      {editor && (
        <LocationEditor
          item={editor === "new" ? undefined : editor}
          onClose={() => setEditor(null)}
          onSave={(id) => {
            setEditor(null);
            setQuery("");
            setCategory("All");
            setOnlySaved(false);
            setSelected(id);
          }}
        />
      )}
      <div className="panel filters">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search for a location..."
        />
        <label>
          Setting
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {["All", ...new Set(records.map((record) => record.category))].map(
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
          Show the markers
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={onlySaved}
            onChange={(event) => setOnlySaved(event.target.checked)}
          />{" "}
          My scouting list
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={showStreetMap}
            onChange={(event) => setShowStreetMap(event.target.checked)}
          />{" "}
          OpenStreetMap background (online)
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
                    ? "Remove from scouting"
                    : "Add to scouting"}
                </button>
                {catalog.locations.some((item) => item.id === current.id) && (
                  <button className="button" onClick={() => setEditor(current)}>
                    Edit the location
                  </button>
                )}
              </div>
            </>
          ) : (
            <div>
              <p>No location to show.</p>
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
        <p className="empty-state">No location matches the filters.</p>
      )}
      <p className="notice">
        <SlidersHorizontal size={18} />
        {saved.length}{" "}
        {saved.length === 1 ? "location" : "locations"} in the project selection. Check access and
        filming permits.
      </p>
    </div>
  );
}
export function NetworkPage() {
  const params = useSearchParams();
  const { catalog, work, toggle } = useWorkspace();
  const [query, setQuery] = useState(params.get("q") ?? ""),
    [role, setRole] = useState("All"),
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
      (role === "All" || item.role === role) &&
      (!onlySelected || contacts.includes(item.id)),
  );
  return (
    <div className="page-content">
      <PageHeading
        title="Professional network"
        description="Meet the skills and partners that move your project forward."
      />
      <div className="catalog-toolbar">
        <button className="button" onClick={() => setTransferring(true)}>
          Import or export contacts
        </button>
        <button className="button primary" onClick={() => setEditor("new")}>
          <Plus size={16} /> New contact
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
          placeholder="Search for a partner..."
        />
        <label>
          Activity
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {["All", ...new Set(records.map((p) => p.role))].map((v) => (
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
          My project contacts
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
                View the profile <ArrowRight size={16} />
              </button>
              <button
                className="icon-button"
                aria-label={
                  (contacts.includes(person.id) ? "Remove " : "Add ") +
                  person.name +
                  " to the contacts"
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
        <p className="empty-state">No professional matches the criteria.</p>
      )}
      {current && (
        <Modal title={current.name} onClose={() => setSelected(null)}>
          {!editable && <p className="demo-label">Fictional profile</p>}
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
                ? "Remove from the project"
                : "Add to the project"}
            </button>
            {editable && (
              <button
                className="button"
                onClick={() => {
                  setEditor(current);
                  setSelected(null);
                }}
              >
                Edit the contact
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
        title="Prepare your project"
        description="Track missing documents, deadlines and scouting."
      />
      <div className="copilot-page-grid">
        <ActionPlan expanded />
        <aside className="panel context-panel">
          <span className="eyebrow">Project context</span>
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
            Edit the context <ArrowRight size={16} />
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
      type: "Funding",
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
      type: "Location",
      url: "/carte?q=" + encodeURIComponent(l.name),
    })),
    ...[...catalog.contacts, ...professionals].map((p) => ({
      title: p.name,
      detail: p.specialty,
      type: "Professional",
      url: "/reseau?q=" + encodeURIComponent(p.name),
    })),
  ];
  const visible = entries.filter((e) =>
    normalize(e.title + " " + e.detail).includes(normalize(query)),
  );
  return (
    <div className="page-content">
      <PageHeading
        title="Search"
        description="Find the calls, locations and partners in your workspace."
      />
      <SearchField
        value={query}
        onChange={setQuery}
        placeholder="Search your workspace..."
      />
      <p>{visible.length} {visible.length === 1 ? "result" : "results"}</p>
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
          No result. Try "documentary", "Tunis" or "festival".
        </p>
      )}
    </div>
  );
}
