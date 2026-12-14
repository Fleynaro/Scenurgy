import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismControl, MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { WorldJournal, WorldMechanismAction } from "@scenurgy/world";
import { InstalledWorldMechanisms, WorldAccess } from "@scenurgy/world-host/world-access";
import type { InstalledMechanismCapability } from "@scenurgy/world-host/world-access";
import { controlAddress } from "./runtime";
import type { LevelMotion } from "./runtime";

/** User controls submit a scoped World command. The shared clock samples the
 * accepted sparse track; widgets never move a Babylon draw or collider directly. */
export function mountInteractionPanel(
  canvas: HTMLCanvasElement,
  journal: WorldJournal,
  owner: DurableId,
  recipe: string,
  mechanisms: MechanismManifest,
  provider: InstalledMechanismCapability,
  motion: LevelMotion,
  checkpointWritable: boolean,
  live: () => boolean,
  clear: (control: MechanismControl) => boolean,
  signal: AbortSignal,
) {
  const panel = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = "Level interactions";
  panel.append(legend);
  const rows: (() => void)[] = [];
  const installed = new InstalledWorldMechanisms([provider]);
  const writable = () =>
    !signal.aborted && live() && (!journal.head().parent || checkpointWritable);
  const known = new Map(
    mechanisms.controls.map((control) => [mechanismAddressKey(control), control]),
  );
  const access = new WorldAccess(
    journal,
    async () => {
      throw Error("This control cannot issue generation commands.");
    },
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
    update();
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
      if (live()) update();
    }
  }

  for (const control of mechanisms.controls) {
    const label = (control.path ?? []).join(" / ") || control.id;
    const row = document.createElement("div");
    row.className = "level-interaction-row";
    row.dataset.mechanism = mechanismAddressKey(control);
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
    for (const stop of control.stops ?? [
      { label: "Open", value: 1 },
      { label: "Close", value: 0 },
    ])
      button(stop.label, { kind: "target", target: stop.value });
    const stop = button("Stop", { kind: "stop" });
    const range = control.stops?.length ? undefined : document.createElement("input");
    if (range) {
      range.type = "range";
      range.min = "0";
      range.max = "1";
      range.step = "0.01";
      range.setAttribute("aria-label", label + " target opening");
      range.addEventListener(
        "change",
        () => void command(control, { kind: "target", target: range.valueAsNumber }),
      );
      row.append(range);
    }
    rows.push(() => {
      const state = motion.at(control);
      const value = String(Math.round(state.current * 100)) + "%";
      if (reading.value !== value) reading.value = value;
      for (const entry of buttons) entry.disabled = pending || !writable();
      stop.disabled ||= !state.moving;
      if (range) {
        range.disabled = pending || !writable();
        if (range !== document.activeElement) range.value = String(state.target);
      }
    });
    panel.append(row);
  }
  panel.append(message);
  function update() {
    for (const refresh of rows) refresh();
  }
  if (rows.length) canvas.before(panel);
  update();
  return { update, pending: () => pending, dispose: () => panel.remove() };
}
