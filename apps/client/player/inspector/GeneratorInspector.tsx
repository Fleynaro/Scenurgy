import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../ui/Icon";
import { discoverCatalog, discoverEdition } from "./catalog";
import type { InspectorCatalog } from "./catalog";
import { filterItems, inspectionIndex } from "./indexes";
import type { InspectionIndex, Item, ListPage } from "./indexes";
import type { InspectionRun } from "./run";
import { Overview, Row } from "./Overview";
import { Detail } from "./Detail";
import type { Navigation } from "./Records";
import "./inspector.css";

type Page = ListPage | "overview";
const labels = {
  overview: "Overview",
  requirements: "Requirements",
  applied: "Applied rules",
  entities: "Entities",
  decisions: "Search trace",
  rules: "All rules",
  vocabulary: "Vocabulary",
} as const;
const pages: readonly Page[] = [
  "overview",
  "requirements",
  "applied",
  "entities",
  "decisions",
  "rules",
  "vocabulary",
];
interface Location {
  readonly page: Page;
  readonly query: string;
  readonly filters: Readonly<Record<string, string>>;
  readonly selected?: string;
}
const initial = (page: Page): Location => ({ page, filters: {}, query: "" });

/** @param model - Single route-local report. @returns A portable, non-executable
 * diagnostic snapshot with the original text and observed definitions, never a save game. */
function download(model: InspectionIndex) {
  const run = model.run;
  if (!run) return;
  const data = {
    schemaVersion: 1,
    kind: "GenerationReport",
    run,
    rules: model.lists.rules.flatMap((r) =>
      r.kind === "rule" && r.rule.installation === run.installation
        ? [{ definition: r.rule, effects: r.effects, applied: r.applied }]
        : [],
    ),
    unlinked: model.unlinked,
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "scenurgy-report-" + run.seed + ".json";
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

/** @param rows - Entire page, before filtering. Stable choices allow users to back out
 * of an empty intersection instead of losing the active filter. */
function facets(rows: readonly Item[]) {
  const all = new Map<string, Set<string>>();
  for (const row of rows)
    for (const [key, value] of Object.entries(row.facets)) {
      const options = all.get(key) ?? new Set<string>();
      for (const option of typeof value === "string" ? [value] : value) options.add(option);
      all.set(key, options);
    }
  return [...all].filter(([, options]) => options.size > 1);
}

/** @param props - Filter state and current page, including the drill-down return route. */
function Browser({
  nav,
  current,
  update,
  back,
}: {
  readonly nav: Navigation;
  readonly current: Location & { page: ListPage };
  readonly update: (location: Location) => void;
  readonly back: () => void;
}) {
  const { page, query, filters, selected } = current;
  const rows = nav.model.lists[page];
  const fields = useMemo(() => facets(rows), [rows]);
  const visible = useMemo(() => filterItems(rows, query, filters), [rows, query, filters]);
  const item = visible.find((r) => r.key === selected) ?? visible[0];
  const list = useRef<HTMLDivElement>(null),
    pane = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const active = list.current?.querySelector('[aria-pressed="true"]');
    if (active) active.scrollIntoView({ block: "nearest" });
    if (pane.current) {
      pane.current.scrollTop = 0;
      if (selected && window.matchMedia("(max-width: 740px)").matches) pane.current.focus();
    }
  }, [item, selected]);
  const filtered = query !== "" || Object.values(filters).some(Boolean);
  return (
    <div className={"gx-browser" + (selected && item ? " gx-selected" : "")}>
      <div className="gx-filter">
        <label className="gx-search">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="Search names, IDs, features…"
            aria-label={"Search " + labels[page].toLowerCase()}
            value={query}
            onChange={(e) => {
              update({ page, query: e.target.value, filters });
            }}
          />
        </label>
        {fields.map(([key, choices]) => (
          <select
            key={key}
            value={filters[key] ?? ""}
            aria-label={key}
            onChange={(e) => {
              update({ page, query, filters: { ...filters, [key]: e.target.value } });
            }}
          >
            <option value="">{key}</option>
            {[...choices].sort().map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        ))}
        <button
          type="button"
          title="Clear filters"
          aria-label="Clear filters"
          disabled={!filtered}
          onClick={() => {
            update(initial(page));
          }}
        >
          <Icon name="reset" size={18} />
        </button>
      </div>
      <div className="gx-list" ref={list} role="region" aria-label={labels[page] + " list"}>
        <div className="gx-tally" role="status">
          {visible.length} of {rows.length} · {labels[page]}
        </div>
        {visible.map((row) => (
          <Row
            key={row.key}
            item={row}
            active={row === item}
            select={() => {
              update({ ...current, selected: row.key });
            }}
          />
        ))}
        {!visible.length && (
          <div className="gx-empty">
            {filtered
              ? "No matches. Try a different search or clear the filters."
              : page === "applied"
                ? "No applied rules recorded for this run."
                : "No records available."}
          </div>
        )}
      </div>
      {item && (
        <article className="gx-detail" tabIndex={-1} ref={pane} aria-label="Selected record">
          <button className="gx-mobile-back" type="button" onClick={back}>
            <Icon name="back" size={18} /> Back to list
          </button>
          <Detail key={item.key} nav={nav} item={item} />
        </article>
      )}
    </div>
  );
}

/** @param props - One live attempt or independent catalog view. @returns A bidirectional
 * exploration history. Switching tabs starts a new history. Following a typed link
 * preserves the previous search and selection, including in a narrow-screen list. */
function Content({ model, start }: { readonly model: InspectionIndex; readonly start: Page }) {
  const [current, update] = useState(() => initial(start));
  const [history, remember] = useState<Location[]>([]);
  const page = model.run ? current.page : current.page === "vocabulary" ? "vocabulary" : "rules";
  function select(next: Page) {
    remember([]);
    update(initial(next));
  }
  function back() {
    const prior = history.at(-1);
    if (prior) {
      remember(history.slice(0, -1));
      update(prior);
    }
  }
  const nav: Navigation = {
    model,
    visit(item) {
      const next =
        item.kind === "rule"
          ? item.applied
            ? "applied"
            : "rules"
          : item.kind === "input"
            ? "requirements"
            : item.kind === "symbol"
              ? "vocabulary"
              : item.kind === "decision"
                ? "decisions"
                : "entities";
      remember([...history.slice(-31), current]);
      update({ ...initial(next), selected: item.key });
    },
  };
  return (
    <>
      <nav className="gx-nav" aria-label="Inspector sections">
        {history.length > 0 && (
          <button type="button" onClick={back} title="Previous record" aria-label="Previous record">
            <Icon name="back" size={18} />
          </button>
        )}
        {pages
          .filter((p) =>
            p === "decisions"
              ? model.lists.decisions.length > 0
              : model.run || p === "rules" || p === "vocabulary",
          )
          .map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={p === page}
              onClick={() => {
                select(p);
              }}
            >
              {labels[p]}
              {p !== "overview" && <span>{model.lists[p].length}</span>}
            </button>
          ))}
      </nav>
      {page === "overview" ? (
        <Overview nav={nav} select={select} />
      ) : (
        <Browser
          nav={nav}
          current={{ ...current, page }}
          update={update}
          back={() => {
            update({ page, query: current.query, filters: current.filters });
          }}
        />
      )}
    </>
  );
}

/** @param props - Opening destination, current route report and teardown callback.
 * @returns A native modal. The editor and active WebGL view stay mounted and inert.
 * Neither background catalog loading nor closing this dialog can issue a command. */
export default function GeneratorInspector({
  start,
  run,
  close,
}: {
  readonly start: "rules" | "overview";
  readonly run: InspectionRun | undefined;
  readonly close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [catalog, loaded] = useState<InspectorCatalog>(),
    [failed, fail] = useState(false),
    [retry, attempt] = useState(0);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  useEffect(() => {
    let active = true;
    void discoverCatalog()
      .then((result) => (run?.lock ? discoverEdition(result, run.installation, run.lock) : result))
      .then(
        (result) => {
          if (active) loaded(result);
        },
        () => {
          if (active) fail(true);
        },
      );
    return () => {
      active = false;
    };
  }, [retry, run?.installation, run?.lock]);
  // A failure in unrelated catalog discovery must not hide the raw command
  // or measured output for an already open World.
  const model = useMemo(
    () =>
      catalog
        ? inspectionIndex(catalog, run)
        : failed && run
          ? inspectionIndex({ installations: [], symbols: [], rules: [] }, run)
          : undefined,
    [catalog, run],
  );
  return (
    <dialog
      className="gx"
      ref={ref}
      aria-labelledby="gx-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(event) => {
        // Chromium otherwise consumes the first Escape in a nonempty search
        // field. Use the same single-key exit from every inspector record.
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <header className="gx-header">
        <div className="gx-emblem">
          <Icon name="layers" size={26} />
        </div>
        <div className="gx-heading">
          <div className="gx-kicker">
            {run ? (
              <>
                <span>{run.phase}</span> · {run.title} · Seed {run.seed}
              </>
            ) : (
              "Scenurgy · Generation"
            )}
          </div>
          <h2 id="gx-title">
            {start === "rules"
              ? "Rule explorer"
              : run?.phase === "Draft"
                ? "Draft inspector"
                : "Generation report"}
          </h2>
        </div>
        {run && model && (
          <button
            type="button"
            className="gx-export"
            onClick={() => {
              download(model);
            }}
            title="Download report"
            aria-label="Download report"
          >
            <Icon name="download" size={18} />
            <span>Export JSON</span>
          </button>
        )}
        <button
          type="button"
          className="gx-close"
          title="Close inspector"
          aria-label="Close inspector"
          onClick={close}
        >
          <Icon name="close" />
        </button>
      </header>
      {failed && (
        <div role="alert" className="gx-empty">
          Catalog unavailable. Rule definitions may be missing.{" "}
          <button
            type="button"
            onClick={() => {
              fail(false);
              attempt(retry + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}
      {model ? (
        <Content model={model} start={failed ? "overview" : start} />
      ) : (
        !failed && (
          <div className="gx-empty" role="status">
            Reading installed policies…
          </div>
        )
      )}
    </dialog>
  );
}
