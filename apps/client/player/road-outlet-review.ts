import { canonicalJson, parseDurableId } from "@scenurgy/contracts";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import type { WorldJournal } from "@scenurgy/world";
import { discoverInstalledRoadOutlets, openInstalledRoadOutlet } from "../composition/road-sources";
import {
  reviewLayeredRoadCrossing,
  roadCrossingDraft,
} from "../composition/transport/road-crossing";
import { readRoadClearance } from "../rendering/site/transport/source";

/** @param journal - The actively displayed, verified Site lease, never external draft data.
 * @param parent - Existing player controls. @param signal - Display lifetime.
 * Offers a read-only, deliberate measure-and-review path for original signed roads.
 * No control appears if the exact reader cannot issue a real outlet. */
export async function bindRoadOutletReview(
  journal: WorldJournal,
  parent: HTMLElement,
  signal: AbortSignal,
) {
  const { head, view } = journal.snapshot();
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  const found = await discoverInstalledRoadOutlets(journal, signal);
  if (!current() || found.kind !== "Discovered" || !found.outlets.length) return;
  const { outlets } = found;
  const panel = document.createElement("details"),
    title = document.createElement("summary"),
    note = document.createElement("p"),
    choice = document.createElement("select"),
    label = document.createElement("label"),
    grade = document.createElement("input"),
    gradeLabel = document.createElement("label"),
    fields = document.createElement("fieldset"),
    button = document.createElement("button"),
    status = document.createElement("p"),
    output = document.createElement("pre");
  panel.className = "world-amendment signed-road-review";
  title.textContent = "Review a signed road outlet";
  note.textContent =
    "Read only. Measure the existing street and review a crossing request. No road will be built.";
  choice.setAttribute("aria-label", "Road outlet");
  label.append("Road outlet ", choice);
  grade.setAttribute("aria-label", "Maximum grade (‰)");
  grade.type = "number";
  grade.min = "1";
  grade.max = "1000";
  grade.step = "1";
  grade.value = "40";
  gradeLabel.append("Maximum grade (‰) ", grade);
  fields.append(label, gradeLabel);
  for (const [i, outlet] of outlets.entries()) {
    const [dx, dz] = outlet.out,
      side = dx < 0 ? "West" : dx > 0 ? "East" : dz < 0 ? "North" : "South";
    choice.add(
      new Option(
        side + " · station " + outlet.at.join(", ") + " · page " + outlet.cell.join(", "),
        String(i),
      ),
    );
  }
  button.type = "button";
  button.textContent = "Measure and review crossing";
  status.setAttribute("role", "status");
  status.setAttribute("aria-label", "Road outlet result");
  output.hidden = true;
  panel.append(title, note, fields, button, status, output);
  parent.append(panel);
  let pending: AbortController | undefined;
  const reset = () => {
    pending?.abort();
    pending = undefined;
    button.disabled = !current();
    output.hidden = true;
    output.textContent = "";
    status.textContent = current() ? "" : "This road observation is no longer current.";
  };
  fields.addEventListener("change", reset, { signal });
  grade.addEventListener("input", reset, { signal });
  panel.addEventListener(
    "toggle",
    () => {
      if (!panel.open) reset();
    },
    { signal },
  );
  signal.addEventListener(
    "abort",
    () => {
      pending?.abort();
      panel.remove();
    },
    { once: true },
  );
  const known = new Map(outlets.map((outlet, i) => [String(i), outlet]));
  button.addEventListener(
    "click",
    () => {
      if (pending || !current()) return;
      const selected = known.get(choice.value),
        limit = grade.valueAsNumber;
      if (!selected || !Number.isSafeInteger(limit) || limit < 1 || limit > 1000) {
        status.textContent = "Choose a road outlet and a whole grade limit from 1 to 1,000‰.";
        return;
      }
      const attempt = new AbortController(),
        stop = AbortSignal.any([signal, attempt.signal]),
        ownsResult = () => pending === attempt && !stop.aborted;
      pending = attempt;
      button.disabled = true;
      status.textContent = "Measuring the published pavement and terrain…";
      output.hidden = true;
      const measure = async () => {
        const opened = await openInstalledRoadOutlet(journal, selected, stop);
        if (!ownsResult()) return;
        if (!current()) {
          status.textContent = "This road observation is no longer current.";
          return;
        }
        if (opened.kind !== "Ready") {
          status.textContent =
            opened.reason === "Occupied"
              ? "This signed page is occupied. No new crossing was reviewed."
              : "The original pavement or terrain could not be verified. No new crossing was reviewed.";
          return;
        }
        const { source } = opened,
          [left, centre, right] = source.mouth.exteriorRim,
          width = Math.hypot(left[0] - right[0], left[2] - right[2]),
          half = Math.floor((source.pitch * frontierSide * 1000) / 2);
        const clearance = readRoadClearance(source, {
          minMm: [-half, -half],
          maxMm: [half, half],
          headroomMm: 3000,
        });
        const road =
          "Verified paved outlet: " +
          width.toFixed(2) +
          " m wide, elevation " +
          centre[1].toFixed(2) +
          " m.";
        if (clearance.kind !== "Measured") {
          status.textContent = road + " Clearance could not be measured. No crossing was reviewed.";
          return;
        }
        const obstacles = clearance.regions.filter((entry) => entry.kind === "Obstruction").length;
        const facts =
          road +
          " Surveyed terrain reaches at most " +
          (clearance.terrainCeilingMm / 1000).toFixed(2) +
          " m. Measured local 3 m traffic envelopes; " +
          String(obstacles) +
          " separate solid obstruction bounds.";
        const draft = roadCrossingDraft(
          journal,
          selected,
          parseDurableId("player:crossing-" + crypto.randomUUID(), ""),
          limit,
        );
        if (!draft) {
          status.textContent = facts + " No crossing request was available for this outlet.";
          return;
        }
        const reviewed = await reviewLayeredRoadCrossing(
          journal,
          selected,
          canonicalJson(draft),
          stop,
        );
        if (!ownsResult()) return;
        if (!current()) {
          status.textContent = "This road observation is no longer current.";
          return;
        }
        if (reviewed.kind !== "Reviewed") {
          status.textContent = facts + " The crossing request could not be reviewed.";
          return;
        }
        status.textContent =
          facts + " Request reviewed, not built. Placement and clearance are not certified.";
        output.textContent = "Reviewed request " + reviewed.hash + "\n" + reviewed.command;
        output.hidden = false;
      };
      void measure()
        .catch(() => {
          if (ownsResult())
            status.textContent = current()
              ? "The signed road could not be measured. No crossing was reviewed."
              : "This road observation is no longer current.";
        })
        .finally(() => {
          if (!ownsResult()) return;
          pending = undefined;
          // Preserve text only. The private lookup and host review expire
          // when this read-only operation ends.
          attempt.abort();
          button.disabled = !current();
        });
    },
    { signal },
  );
}
