import { cellMeasure } from "./site-editor/sketch";
import type { SitePartRange, SitePlan, SiteRequest } from "@scenurgy/settlement-pack";
import type { RelationRecord } from "@scenurgy/world";
import type { SiteDecision } from "@scenurgy/settlement-pack/specialists";
import type { SiteView, SiteViewAngle } from "../rendering/site";
import type { PlayerControls } from "./capabilities/contract";

/** @param display - Live native view lease associated with one verified plan.
 * @param controls - Host-owned global status and camera button.
 * @param plan - Exact retained plan whose role names correspond to the renderer’s measured bounds.
 * @param decisions - Verified requirements and constructive supports for each placed object.
 * @param edges - Committed links, including explicit shared services.
 * @param request - Verified population and terrain demands retained with the ground.
 * @param signal - Attempt lifetime. @param allowWalk - False for an optical-only inspection.
 * @param optical - An exact immutable archived relation and contacts for display, not runtime truth.
 * @returns Holder for picked geometry and idempotent teardown.
 * A camera change never mutates World. First-person mode becomes available only after
 * the retained plan supplies native contacts and the traversal adapter accepts its spawn. */
export function siteNavigation(
  display: SiteView,
  controls: PlayerControls,
  plan: SitePlan,
  signal: AbortSignal,
  decisions: readonly SiteDecision[],
  edges: readonly RelationRecord[],
  request?: SiteRequest,
  allowWalk = true,
  optical?: {
    readonly actor: string;
    readonly edge: RelationRecord;
    readonly contacts: readonly string[];
  },
) {
  const { status, step, canvas } = controls;
  const original = step.textContent;
  const panel = document.createElement("div");
  panel.className = "site-navigation";
  const selected = document.createElement("output");
  selected.setAttribute("aria-label", "Selected site part");
  const action = (label: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    return b;
  };
  const walk = action("Walk on ground"),
    inspect = action("Inspect ahead"),
    focus = action("Frame selected object");
  const prepareRoad = action("Prepare road"),
    cancelRoad = action("Cancel extension");
  prepareRoad.hidden = cancelRoad.hidden = true;
  focus.hidden = inspect.hidden = true;
  const target = document.createElement("select");
  target.setAttribute("aria-label", "Camera target");
  target.add(new Option("Whole site", ""));
  for (const item of plan.placed)
    target.add(new Option(item.id + " · " + item.form + " (" + item.at.join(", ") + ")", item.id));
  if (optical) target.add(new Option("Joined furnishing", optical.actor));
  const targetLabel = document.createElement("label");
  targetLabel.append("Camera target ", target);
  const details = document.createElement("details"),
    summary = document.createElement("summary"),
    stats = document.createElement("p");
  summary.textContent = "World details";
  stats.textContent =
    String(plan.size * plan.cellSize) +
    " m square · " +
    display.stats.triangles.toLocaleString() +
    " triangles · " +
    String(display.stats.draws) +
    " draw batches";
  details.append(summary, stats);
  if (optical) {
    const incoming = document.createElement("p");
    incoming.textContent =
      optical.edge.relation + ": " + optical.edge.from + " → " + optical.edge.to;
    const bearing = document.createElement("p");
    bearing.textContent = "Measured floor contacts: " + optical.contacts.join(", ");
    details.append(incoming, bearing);
  }
  // The explanation uses verified owner IDs, never guesses a relation from
  // proximity. Setting textContent also keeps all Director names inert.
  const reasons = document.createElement("ul");
  reasons.setAttribute("aria-label", "Generation decisions");
  const forms = new Map(plan.placed.map((p) => [p.id, p.form]));
  const suppliers = new Map<string, string[]>();
  for (const e of edges) {
    const id = e.from.slice(5);
    const peers = suppliers.get(id) ?? [];
    peers.push(e.to.slice(5));
    suppliers.set(id, peers);
  }
  const groups = new Map<string, string>();
  for (const g of request?.populations ?? []) {
    const row = document.createElement("li");
    row.textContent =
      g.role +
      " · " +
      String(g.ids.length) +
      " of " +
      (g.min === g.max ? String(g.min) : String(g.min) + "–" + String(g.max)) +
      " requested";
    reasons.append(row);
    for (const id of g.ids) groups.set(id, g.role);
  }
  let river = 0,
    lake = 0;
  for (const f of request?.features ?? []) {
    const row = document.createElement("li");
    const cells =
      f.kind === "river"
        ? plan.rivers[river++]?.length
        : f.kind === "lake"
          ? plan.lakes[lake++]?.length
          : plan.patches?.find((p) => p.id === f.id)?.cells.length;
    row.textContent =
      f.id + " · " + f.kind + " · " + (cells === undefined ? "unavailable" : cellMeasure(cells));
    reasons.append(row);
  }
  for (const d of decisions) {
    const row = document.createElement("li");
    const requirements = [...new Set([d.requested, ...d.uses])]
      .map((t) => t.split(":").at(-1))
      .join(" + ");
    const sources = d.supports.map(
      (s) =>
        s.rule.slice(s.rule.indexOf(":") + 1) +
        " (" +
        [s.source, ...(s.via ? [s.via] : []), ...(s.also ?? [])].join(", ") +
        ")",
    );
    const served = suppliers.get(d.id);
    row.textContent =
      d.id +
      " · " +
      requirements +
      " → " +
      (forms.get(d.id) ?? "") +
      (sources.length
        ? " · Derived by " + sources.join(", ")
        : groups.has(d.id)
          ? " · Member of " + String(groups.get(d.id))
          : " · Requested directly") +
      (request?.featureLinks ?? [])
        .filter((l) => l.role === d.id)
        .map(
          (l) =>
            " · " +
            l.kind +
            " " +
            l.feature +
            (l.kind === "inside" ? "" : " (" + cellMeasure(l.distance) + ")"),
        )
        .join("") +
      (served ? " · Served by " + served.join(", ") : "");
    reasons.append(row);
  }
  if (reasons.childElementCount) details.append(reasons);
  const road = allowWalk ? display.road : undefined;
  panel.append(
    ...(allowWalk ? [walk] : []),
    ...(road ? [prepareRoad, cancelRoad] : []),
    inspect,
    targetLabel,
    focus,
    selected,
    details,
  );
  step.parentElement?.append(panel);
  let walking = false,
    busy = false,
    disposed = false,
    current = 0,
    owner: string | null = null;
  const angles: readonly SiteViewAngle[] = ["perspective", "top", "front", "right", "back", "left"];
  const next = () => angles[(current + 1) % angles.length] ?? "perspective";
  const refresh = () => {
    step.hidden = false;
    step.disabled = busy || walking;
    step.textContent = "View " + next();
    target.disabled = busy || walking;
    const phase = road?.phase() ?? "survey";
    const live = phase === "walking" || phase === "waiting" || phase === "limited";
    prepareRoad.hidden = !road || !walking;
    prepareRoad.disabled = busy || phase === "preparing" || phase === "refused";
    prepareRoad.textContent =
      phase === "survey" ? "Prepare road" : live ? "Return to survey" : "Continue on foot";
    cancelRoad.hidden = !walking || phase === "survey" || live;
    walk.disabled = busy || phase !== "survey";
    walk.textContent = walking ? "Return to orbit" : "Walk on ground";
    inspect.hidden = !walking;
    focus.hidden = walking || !owner;
  };
  const pick = (part: SitePartRange | null, height?: number): void => {
    if (disposed || signal.aborted) return;
    owner = part?.owner ?? null;
    selected.value = part
      ? [
          part.owner,
          part.part,
          height === undefined ? null : "Solid contact at " + height.toFixed(3) + " m",
        ]
          .filter(Boolean)
          .join(" · ")
      : "";
    focus.hidden = walking || !owner;
  };
  step.addEventListener(
    "click",
    () => {
      if (walking || busy) return;
      current = (current + 1) % angles.length;
      const angle = angles[current] ?? "perspective";
      display.setView(angle);
      status.dataset.view = angle;
      refresh();
    },
    { signal },
  );
  /** @param id - Existing placed role, or empty for the complete survey. The geometry
   * lease decides whether a requested owner actually has renderable bounds. */
  const frame = (id: string) => {
    if (walking || busy) return;
    if (!id) display.reset();
    else if (!display.frame(id)) return;
    target.value = id;
    current = 0;
    status.dataset.view = "perspective";
    status.dataset.focusTarget = id;
    refresh();
  };
  target.addEventListener(
    "change",
    () => {
      frame(target.value);
      pick(null);
    },
    { signal },
  );
  focus.addEventListener(
    "click",
    () => {
      if (owner) frame(owner);
    },
    { signal },
  );
  inspect.addEventListener(
    "click",
    () => {
      const hit = display.inspectWalk();
      pick(hit);
      if (!hit) selected.value = "No surface in reach.";
    },
    { signal },
  );
  if (road) {
    const leave = () => {
      if (!road.leave()) {
        selected.value = "Walk back inside the survey before returning.";
        canvas.focus({ preventScroll: true });
      }
    };
    cancelRoad.addEventListener("click", leave, { signal });
    prepareRoad.addEventListener(
      "click",
      () => {
        if (!walking || busy || disposed) return;
        const state = road.phase();
        if (state === "ready") {
          if (!road.depart()) selected.value = "The road is no longer ready.";
        } else if (state === "survey") {
          if (
            !road.prepare((next, reason) => {
              if (disposed || signal.aborted) return;
              const message = {
                survey: "Back on the surveyed ground.",
                preparing: "Checking the road ahead. Your position is held.",
                ready: "Road ready. Continue on foot or cancel.",
                walking:
                  "Walking beyond the map. Return on the same road before switching cameras.",
                waiting: "Checking the next stretch. Your position is held.",
                limited: "The next stretch is unavailable. You can walk back.",
                refused: reason ?? "No verified connection. Cancel to stay on the survey.",
              };
              status.dataset.roadWalk = next;
              selected.value = message[next];
              refresh();
            })
          )
            selected.value = "No current ground contact to extend.";
        } else if (state !== "preparing" && state !== "refused") leave();
      },
      { signal },
    );
  }
  walk.addEventListener(
    "click",
    () => {
      if (!allowWalk || busy || disposed) return;
      if (walking) {
        if (road && road.phase() !== "survey") return;
        Reflect.deleteProperty(status.dataset, "roadWalk");
        display.exitWalk();
        status.dataset.collisionReady = "false";
        walking = false;
        current = 0;
        display.setView("perspective");
        status.dataset.view = "perspective";
        pick(null);
        refresh();
        return;
      }
      busy = true;
      refresh();
      void display
        .enterWalk()
        .then((active) => {
          if (signal.aborted || disposed) return;
          walking = active;
          status.dataset.collisionReady = String(active);
          if (active) {
            status.dataset.view = "walking";
            selected.value = "W/A/S/D to move. Drag to look.";
            canvas.focus({ preventScroll: true });
          } else selected.value = "Walking did not start. You can try again from orbit.";
        })
        .catch(() => {
          if (signal.aborted || disposed) return;
          status.dataset.collisionReady = "false";
          selected.value = "Ground contacts are unavailable. You can still inspect the site.";
        })
        .finally(() => {
          if (signal.aborted || disposed) return;
          busy = false;
          refresh();
        });
    },
    { signal },
  );
  refresh();
  return {
    pick,
    dispose() {
      if (disposed) return;
      disposed = true;
      Reflect.deleteProperty(status.dataset, "roadWalk");
      panel.remove();
      step.disabled = step.hidden = true;
      step.textContent = original;
    },
  };
}
