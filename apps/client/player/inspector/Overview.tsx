import { Icon } from "../../ui/Icon";
import { Raw } from "./Records";
import type { Navigation } from "./Records";
import type { Item, ListPage } from "./indexes";

/** @param props - Summary or list context. @returns A compact row, reserving full IDs and
 * untruncated text for the drill-down. Badge counts refer only to accepted effects. */
export function Row({
  item,
  active,
  select,
}: {
  readonly item: Item;
  readonly active?: boolean;
  readonly select: () => void;
}) {
  const count = item.kind === "rule" ? item.effects.filter((e) => !e.suppressed).length : 0;
  return (
    <button
      type="button"
      className="gx-row"
      data-outcome={item.kind === "decision" ? item.event.outcome : undefined}
      aria-pressed={active}
      onClick={select}
    >
      <span className="gx-row-label">
        {item.tags.join(" · ")}
        {count > 0 && (
          <b>
            {count} {count === 1 ? "effect" : "effects"}
          </b>
        )}
      </span>
      <strong>{item.title}</strong>
      <span className="gx-summary">{item.subtitle}</span>
    </button>
  );
}

const steps = [
  ["requirements", "Requirements", "sliders", "No admitted command is available."],
  [
    "applied",
    "Applied rules",
    "layers",
    "No rule effects recorded. Direct constraints can be satisfied without a rule.",
  ],
  ["entities", "Entities", "cube", "No published entities to display."],
] as const;

/** @param props - One selected attempt. @returns Three independently navigable views
 * of the same evidence. Columns encode dependencies, never an execution timeline. */
export function Overview({
  nav,
  select,
}: {
  readonly nav: Navigation;
  readonly select: (page: ListPage) => void;
}) {
  const { run, lists, unlinked } = nav.model;
  if (!run) return null;
  const inProgress = run.phase === "Generating",
    draft = run.phase === "Draft";
  const missing = run.phase === "Restored" || run.evidence?.partial;
  return (
    <div className="gx-overview">
      {missing && (
        <p className="gx-note">
          Checkpoint readback · The original request and full execution trace were not stored. Only
          retained evidence is shown.
        </p>
      )}
      {(run.notice || run.phase === "Cancelled") && (
        <p className="gx-note">
          {run.notice ?? "Generation was cancelled."} No completed report is available for this
          attempt.
        </p>
      )}
      {inProgress && (
        <p className="gx-note">
          Generating the world. Rule effects and entities appear after the selected plan has been
          verified.
        </p>
      )}
      {lists.decisions.length > 0 && (
        <button
          type="button"
          className="gx-trace"
          onClick={() => {
            select("decisions");
          }}
        >
          <Icon name="resume" size={20} />
          <strong>Search trace</strong>
          <span>
            {lists.decisions.length} {lists.decisions.length === 1 ? "observation" : "observations"}
            {["considered", "rejected", "unresolved", "verified", "truncated"].map((outcome) => {
              const count = lists.decisions.filter(({ event }) => event.outcome === outcome).length;
              return count ? (
                <span key={outcome} data-outcome={outcome}>
                  {" "}
                  · {outcome === "truncated" ? "Trace truncated" : String(count) + " " + outcome}
                </span>
              ) : null;
            })}
          </span>
          <Icon name="arrow" size={17} />
        </button>
      )}
      <div className="gx-columns">
        {steps.map(([page, label, icon, empty]) => {
          const rows = lists[page];
          return (
            <section key={page} className={"gx-column gx-" + page} aria-label={label}>
              <button
                className="gx-stage"
                type="button"
                onClick={() => {
                  select(page);
                }}
              >
                <Icon name={icon} size={20} />
                {label}
                <strong>{rows.length}</strong>
                <Icon name="arrow" size={17} />
              </button>
              {!rows.length && (
                <p>
                  {inProgress && page !== "requirements"
                    ? "Awaiting verification…"
                    : draft && page !== "requirements"
                      ? "Draft only"
                      : page === "applied" && !run.evidence
                        ? "No verified plan to inspect."
                        : empty}
                </p>
              )}
              {rows.slice(0, 5).map((row) => (
                <Row
                  item={row}
                  key={row.key}
                  select={() => {
                    nav.visit(row);
                  }}
                />
              ))}
              {rows.length > 5 && (
                <button
                  className="gx-more"
                  type="button"
                  onClick={() => {
                    select(page);
                  }}
                >
                  View all {rows.length} <Icon name="arrow" size={16} />
                </button>
              )}
            </section>
          );
        })}
      </div>
      {unlinked.length > 0 && (
        <Raw label="Effects without a linked catalog definition" data={unlinked} />
      )}
      {run.request && <Raw label="Original World.Generate JSON" data={run.request.command} />}
      {run.request?.ir && (
        <Raw
          label="Admitted requirements, scope & request hash"
          data={{ hash: run.request.hash, ir: run.request.ir }}
        />
      )}
      {run.evidence?.expanded && (
        <Raw label="Expanded goals & supporting evidence" data={run.evidence.expanded} />
      )}
      {run.lock && (
        <Raw
          label="World & catalog"
          data={{
            world: run.request?.identity.world,
            revision: run.revision,
            seed: run.seed,
            lock: run.lock,
          }}
        />
      )}
    </div>
  );
}
