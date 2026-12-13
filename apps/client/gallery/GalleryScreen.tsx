import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { WorkspaceHeader } from "../ui/Workspace";
import { acceptsKey, curated, matches, packName } from "./catalog";
import type { Catalog } from "./catalog";
import { presetIndex } from "./preset-links";
import { GallerySession } from "./session";
import { ModelCard } from "./Thumbnail";
import "./gallery.css";

const ModelViewer = lazy(() => import("./ModelViewer"));
const favoriteKey = "scenurgy.gallery.favorites.1";
const all = { query: "", category: "", pack: "", preview: "", sort: "curated", saved: false };
function loadStars(): ReadonlySet<string> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(favoriteKey) ?? "[]");
    if (Array.isArray(raw))
      return new Set(raw.filter((v): v is string => typeof v === "string").slice(0, 1024));
  } catch {
    /* Storage can be disabled, in which case the list lives for this visit. */
  }
  return new Set();
}

/** @param props - A bookmarkable gallery or builder link. @returns A single session, with
 * filters retained across detail pages. Leaving the gallery retires the worker and image cache. */
export default function GalleryScreen({ route }: { readonly route: string }) {
  const [visit, setVisit] = useState<{ catalog: Catalog; session: GallerySession }>();
  const [error, fail] = useState("");
  const [filter, set] = useState(all);
  const [stars, setStars] = useState(loadStars);
  const [round, retry] = useState(0);
  const search = useRef<HTMLInputElement>(null),
    scroll = useRef(0);
  const query = new URL(route, location.origin).searchParams;
  const selected = query.get("model");
  useEffect(() => {
    const session = new GallerySession();
    fail("");
    session.request({ kind: "catalog" }, (r) => {
      if (r.kind === "catalog") {
        // Normalize once at admission. Leave favorites for uninstalled packs
        // untouched and persist the canonical keys on the next user edit.
        setStars((saved) => {
          const next = new Set(saved);
          for (const item of r.catalog.items)
            for (const old of item.previousKeys ?? []) if (next.delete(old)) next.add(item.key);
          return next;
        });
        setVisit({ catalog: r.catalog, session });
      } else if (r.kind === "error") fail(r.error);
    });
    return () => {
      session.dispose();
    };
  }, [round]);
  const items = visit?.catalog.items;
  const rigged =
    items?.find((item) => item.rigged && item.featured) ?? items?.find((item) => item.rigged);
  const entry = items?.find((i) => acceptsKey(i, selected));
  const categories = useMemo(
    () => Array.from(new Set(items?.map((i) => i.category))).sort(),
    [items],
  );
  const packs = useMemo(() => Array.from(new Set(items?.map((i) => i.pack))).sort(), [items]);
  const visible = useMemo(() => {
    const result = curated(items ?? []).filter(
      (item) =>
        (!filter.pack || filter.pack === item.pack) &&
        (!filter.category || filter.category === item.category) &&
        (!filter.preview || (filter.preview === "manual") === !!item.heavy) &&
        (!filter.saved || stars.has(item.key)) &&
        matches(item, filter.query),
    );
    if (filter.sort === "name") result.sort((a, b) => a.name.localeCompare(b.name));
    if (filter.sort === "pack")
      result.sort((a, b) => a.pack.localeCompare(b.pack) || a.name.localeCompare(b.name));
    if (filter.sort === "fields") result.sort((a, b) => b.fields.length - a.fields.length);
    if (filter.sort === "examples") result.sort((a, b) => b.presets.length - a.presets.length);
    return result;
  }, [items, filter, stars]);
  useLayoutEffect(() => {
    if (visit) window.scrollTo(0, selected ? 0 : scroll.current);
  }, [selected, visit]);
  useEffect(() => {
    const focusSearch = (e: KeyboardEvent) => {
      if (
        !selected &&
        e.key === "/" &&
        document.activeElement !== search.current &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    document.addEventListener("keydown", focusSearch);
    return () => {
      document.removeEventListener("keydown", focusSearch);
    };
  }, [selected]);
  function toggle(key: string) {
    const next = new Set(stars);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setStars(next);
    try {
      localStorage.setItem(favoriteKey, JSON.stringify([...next]));
    } catch {
      /* In-memory stars still work. */
    }
  }
  if (!visit || (selected && !entry))
    return (
      <main className="workspace gallery">
        <WorkspaceHeader />
        <div className="library-message" role="status">
          {selected && visit ? "This builder is not installed." : error || "Opening Asset Browser…"}
          {error && (
            <button
              onClick={() => {
                retry(round + 1);
              }}
            >
              Try again
            </button>
          )}
          {selected && visit && <a href="/models.html">Back to models</a>}
        </div>
      </main>
    );
  if (entry) {
    const preset = presetIndex(entry.presets, query);
    return (
      <Suspense
        fallback={
          <main className="gallery library-message">
            <a href="/models.html">Back to models</a>Opening 3D viewer…
          </main>
        }
      >
        <ModelViewer
          key={entry.key + ":" + String(preset)}
          initialPreset={preset}
          motion={query.get("motion") === "1"}
          session={visit.session}
          item={entry}
          catalog={visit.catalog}
          favorite={stars.has(entry.key)}
          star={() => {
            toggle(entry.key);
          }}
        />
      </Suspense>
    );
  }
  return (
    <main className="workspace gallery">
      <WorkspaceHeader />
      <div className="library-title">
        <div>
          <h1>Asset Browser</h1>
          <p>
            {items?.length} builders <span>·</span> {packs.length} asset packs
            <a className="animation-shortcut" href="/world.html#preset-library">
              <Icon name="grid" size={14} /> World presets
            </a>
            {rigged && (
              <a
                className="animation-shortcut"
                href={"/models.html?model=" + encodeURIComponent(rigged.key) + "&motion=1"}
              >
                <Icon name="play" size={14} /> Animations
              </a>
            )}
          </p>
        </div>
        <div className="model-search">
          <Icon name="search" size={19} />
          <input
            ref={search}
            type="search"
            aria-label="Search models"
            placeholder="Search models, tags or descriptions"
            value={filter.query}
            onChange={(e) => {
              set({ ...filter, query: e.target.value });
            }}
          />
          {!filter.query && <kbd>/</kbd>}
        </div>
      </div>
      <div className="category-bar" role="group" aria-label="Categories">
        {["", ...categories].map((category) => (
          <button
            key={category}
            aria-pressed={filter.category === category}
            onClick={() => {
              set({ ...filter, category });
            }}
          >
            {category || "All models"}
          </button>
        ))}
      </div>
      <div className="library-tools">
        <select
          aria-label="Asset pack"
          value={filter.pack}
          onChange={(e) => {
            set({ ...filter, pack: e.target.value });
          }}
        >
          <option value="">All asset packs</option>
          {packs.map((pack) => (
            <option value={pack} key={pack}>
              {packName(pack)}
            </option>
          ))}
        </select>
        <select
          aria-label="Preview loading"
          value={filter.preview}
          onChange={(e) => {
            set({ ...filter, preview: e.target.value });
          }}
        >
          <option value="">All previews</option>
          <option value="auto">Automatic</option>
          <option value="manual">On demand</option>
        </select>
        <button
          className="favorites-filter"
          aria-pressed={filter.saved}
          onClick={() => {
            set({ ...filter, saved: !filter.saved });
          }}
        >
          <Icon name="star" size={16} />
          Favorites
        </button>
        {filter !== all && (
          <button
            className="filter-reset"
            onClick={() => {
              set(all);
            }}
          >
            Clear all
          </button>
        )}
        <span role="status">
          {visible.length} {visible.length === 1 ? "result" : "results"}
        </span>
        <select
          aria-label="Sort models"
          value={filter.sort}
          onChange={(e) => {
            set({ ...filter, sort: e.target.value });
          }}
        >
          <option value="curated">Featured</option>
          <option value="name">Name A–Z</option>
          <option value="pack">Pack name</option>
          <option value="fields">Most controls</option>
          <option value="examples">Most presets</option>
        </select>
      </div>
      {visit.catalog.warnings.map((warning, i) => (
        <p key={i} className="gallery-warning" role="alert">
          {warning}
        </p>
      ))}
      <section className="model-grid" aria-label="Models">
        {visible.map((item) => (
          <ModelCard
            key={item.key}
            item={item}
            session={visit.session}
            favorite={stars.has(item.key)}
            toggle={() => {
              toggle(item.key);
            }}
            remember={() => {
              scroll.current = window.scrollY;
            }}
          />
        ))}
      </section>
      {!visible.length && (
        <section className="library-message">
          <Icon name="search" size={28} />
          <h2>No matching models</h2>
          <button
            onClick={() => {
              set(all);
            }}
          >
            Reset filters
          </button>
        </section>
      )}
    </main>
  );
}
