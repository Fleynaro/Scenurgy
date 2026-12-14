import "./interaction-panel.css";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismControl, MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { WorldJournal, WorldMechanismAction } from "@scenurgy/world";
import { InstalledWorldMechanisms, WorldAccess } from "@scenurgy/world-host/world-access";
import type { InstalledMechanismCapability } from "@scenurgy/world-host/world-access";
import {
  indexInteractionList,
  interactionDial,
  type InteractionPresentation,
  interactionInlineStops,
  interactionPage,
  interactionPageSize,
  visibleInteractionUpdates,
} from "./interaction-list";
import { controlAddress } from "./mechanism-motion";
import type { WorldMechanismMotion } from "./mechanism-motion";

/** User controls submit a scoped World command. The shared clock samples the
 * accepted sparse track; widgets never move a Babylon draw or collider directly. */
export function mountInteractionPanel(
  canvas: HTMLCanvasElement,
  journal: WorldJournal,
  owner: DurableId,
  recipe: string,
  mechanisms: MechanismManifest,
  provider: InstalledMechanismCapability,
  motion: WorldMechanismMotion,
  sessionWritable: boolean,
  live: () => boolean,
  clear: (control: MechanismControl) => boolean,
  signal: AbortSignal,
  title: string,
  presentation?: InteractionPresentation,
) {
  const panel = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = title;
  panel.append(legend);
  const index = indexInteractionList(mechanisms.controls);
  let matching = index(""),
    page = 0;
  const rows = document.createElement("div");
  rows.className = "world-interaction-rows";
  const refresh = visibleInteractionUpdates<{ sample(): boolean }>((row) => row.sample());
  const installed = new InstalledWorldMechanisms([provider]);
  const writable = () => !signal.aborted && live() && sessionWritable;
  const known = new Map(
    mechanisms.controls.map((control) => [mechanismAddressKey(control), control]),
  );
  const access = new WorldAccess(
    journal,
    () => Promise.reject(Error("This control cannot issue generation commands.")),
    {
      installed,
      tick: motion.tick,
      authorize: (request, binding) => {
        const control = known.get(
          mechanismAddressKey({
            id: request.address.controlId,
            path: request.address.occurrencePath,
          }),
        );
        return (
          writable() &&
          binding.owner === owner &&
          binding.recipe.digest === recipe &&
          !!control &&
          (request.action.kind === "stop" || clear(control))
        );
      },
    },
  );
  let pending = false;
  const message = document.createElement("p");
  message.setAttribute("aria-live", "polite");
  if (!writable()) message.textContent = "Saved motion replays here. Continue is read-only.";
  async function command(control: MechanismControl, action: WorldMechanismAction) {
    if (!writable() || pending) return;
    if (action.kind === "target" && !clear(control)) {
      message.textContent = "Step back from the opening before moving this gate.";
      return;
    }
    pending = true;
    update(true);
    try {
      const { world, timeline, catalog, revision } = journal.head();
      const result = await access.handle(
        {
          schemaVersion: 1,
          op: "World.Interact",
          world,
          timeline,
          catalog,
          commandId: parseDurableId("player:interact-" + crypto.randomUUID(), ""),
          expectedRevision: revision,
          address: controlAddress(owner, control),
          action,
        },
        signal,
      );
      if (live())
        message.textContent =
          result.kind === "Committed" || result.kind === "Duplicate"
            ? "Interaction applied. Save checkpoint to keep it."
            : "Interaction refused: " + result.kind + ".";
    } catch {
      if (live()) message.textContent = "Interaction refused by the World.";
    } finally {
      pending = false;
      if (live()) update(true);
    }
  }

  function mountRow({ control, label, key }: ReturnType<typeof index>[number]) {
    const row = document.createElement("div");
    row.className = "world-interaction-row";
    row.dataset.mechanism = key;
    const title = document.createElement("span");
    title.textContent = label + ": " + control.label;
    const reading = document.createElement("output");
    reading.setAttribute("aria-label", label + " current opening");
    row.append(title, reading);
    const buttons: HTMLButtonElement[] = [];
    function button(text: string, action: WorldMechanismAction) {
      const element = document.createElement("button");
      element.type = "button";
      element.textContent = text;
      element.setAttribute("aria-label", text + " " + label);
      element.addEventListener("click", () => void command(control, action));
      row.append(element);
      buttons.push(element);
      return element;
    }
    const dial = interactionDial(control, presentation);
    const stops = dial.shortcuts;
    let destinations: HTMLSelectElement | undefined;
    if (stops.length > interactionInlineStops) {
      const select = document.createElement("select");
      select.setAttribute("aria-label", label + " destination");
      const hint = new Option("Choose destination…", "");
      hint.disabled = true;
      select.add(hint);
      select.value = "";
      for (const [i, stop] of stops.entries()) select.add(new Option(stop.label, String(i)));
      select.addEventListener("change", () => {
        const picked = stops[Number(select.value)];
        if (picked) void command(control, { kind: "target", target: picked.value });
        select.value = "";
      });
      row.append(select);
      destinations = select;
    } else for (const stop of stops) button(stop.label, { kind: "target", target: stop.value });
    const stop = button("Stop", { kind: "stop" });
    const range = control.stops?.length ? undefined : document.createElement("input");
    if (range) {
      range.type = "range";
      range.min = dial.min;
      range.max = dial.max;
      range.step = dial.step;
      range.setAttribute("aria-label", label + " target opening");
      range.addEventListener(
        "change",
        () => void command(control, { kind: "target", target: dial.fraction(range.valueAsNumber) }),
      );
      row.append(range);
    }
    function sample() {
      const state = motion.at(control);
      const value = dial.reading(state.current);
      const disabled = pending || !writable();
      if (reading.value !== value) reading.value = value;
      for (const entry of buttons) {
        const next = disabled || (entry === stop && !state.moving);
        if (entry.disabled !== next) entry.disabled = next;
      }
      if (destinations && destinations.disabled !== disabled) destinations.disabled = disabled;
      if (range) {
        if (range.disabled !== disabled) range.disabled = disabled;
        const target = dial.position(state.target);
        if (range !== document.activeElement && range.value !== target) range.value = target;
      }
      return state.moving;
    }
    range?.addEventListener("blur", sample);
    rows.append(row);
    return { sample };
  }

  const previous = document.createElement("button"),
    next = document.createElement("button"),
    count = document.createElement("output");
  previous.type = next.type = "button";
  previous.textContent = "Previous interactions";
  next.textContent = "Next interactions";
  count.setAttribute("aria-live", "polite");
  const navigation = document.createElement("div");
  navigation.className = "world-interaction-navigation";
  const search = document.createElement("input");
  search.type = "search";
  search.setAttribute("aria-label", "Find " + title.toLowerCase());
  search.placeholder = "Find by occurrence or control";
  search.maxLength = 160;
  navigation.append(search, previous, next, count);
  if (matching.length > interactionPageSize) panel.append(navigation);
  panel.append(rows, message);
  if (matching.length) canvas.before(panel);
  function showPage() {
    rows.replaceChildren();
    const { start, rows: current } = interactionPage(matching, page);
    refresh.replace(current.map(mountRow));
    previous.disabled = page === 0;
    next.disabled = start + current.length >= matching.length;
    count.value = current.length
      ? `${String(start + 1)}–${String(start + current.length)} of ${String(matching.length)} interactions`
      : "No matching interactions";
  }
  previous.addEventListener("click", () => {
    if (!previous.disabled) {
      page--;
      showPage();
      (page === 0 ? next : previous).focus();
    }
  });
  next.addEventListener("click", () => {
    if (!next.disabled) {
      page++;
      showPage();
      ((page + 1) * interactionPageSize >= matching.length ? previous : next).focus();
    }
  });
  search.addEventListener("input", () => {
    matching = index(search.value);
    page = 0;
    showPage();
  });

  let observed = journal.read();
  function update(force = false) {
    if (!live() || signal.aborted) return;
    const current = journal.read();
    if (force || current !== observed) {
      observed = current;
      refresh.refreshAll();
    } else refresh.animate();
  }
  showPage();
  return {
    update,
    pending: () => pending,
    dispose: () => {
      refresh.replace([]);
      panel.remove();
    },
  };
}
