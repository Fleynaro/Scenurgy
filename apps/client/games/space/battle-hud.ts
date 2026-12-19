import { Vector3, type Matrix } from "@babylonjs/core/Maths/math.vector";
import { battlePlanets } from "@scenurgy/star-wars-pack/spacecraft/battle-catalog";
import { factions, eras } from "./battle-roster";
import type { Battle } from "./battle";
import type { Verdict } from "./battle-clock";
import type { Hull } from "./fleet";
import type { SpacePose } from "./physics";
import type { SpaceRequest } from "../space-launch";

/** @param parent - Owned DOM subtree. @param style - Internal presentation class.
 * @returns Reused label, without replacing the React flight controls. */
function node(parent: HTMLElement, style: string) {
  const element = document.createElement("div");
  element.className = style;
  parent.append(element);
  return element;
}

/** @param canvas - Mounted display. @param battle - Stable occurrence roles.
 * @param ships - Display names and true dimensions. @param request - Setup labels.
 * @param labels - Same disambiguated names as the last-contact text.
 * @returns Bounded overlay, one label per body. It never queries pixel data or
 * forces a layout read; positions are projected after the actual frame. */
export function battleHud(
  canvas: HTMLCanvasElement,
  battle: Battle,
  ships: readonly Hull[],
  request: SpaceRequest,
  labels: readonly string[],
) {
  const host = canvas.parentElement,
    options = request.battle;
  if (!host || !options) throw Error("Battle display requires a mounted session.");
  const root = node(host, "battle-overlay");
  const strip = node(root, "battle-score");
  const title = node(strip, "battle-title");
  title.textContent =
    (battlePlanets.find((p) => p.id === request.planet)?.name ?? "Orbit") +
    "  /  " +
    (options.era === "republic" ? "Clone Wars" : "Galactic Civil War");
  const tally = node(strip, "battle-tally");
  const ally = node(tally, "battle-friend"),
    rival = node(tally, "battle-rival");
  const report = node(root, "battle-result");
  report.setAttribute("role", "status");
  report.hidden = true;
  const mine = options.side,
    [a, b] = eras[options.era];
  const enemy = mine === a ? b : a;
  const marks = ships.map((ship, i) => {
    const part = battle.parts[i];
    const marker = node(
      root,
      i === 0 ? "battle-pilot" : "battle-marker" + (part?.capital ? " fleet-flag" : ""),
    );
    marker.classList.add(part?.ally ? "battle-friend" : "battle-rival");
    marker.dataset.slot = String(i);
    const title = labels[i] ?? ship.profile.name;
    marker.setAttribute("aria-label", title);
    const name = node(marker, "battle-name");
    name.textContent =
      i === 0 ? "YOUR HULL" : part?.capital ? title.replace(/-class .+$/u, "") : "";
    const hull = node(marker, "battle-gauge");
    const field = part?.capital ? node(marker, "battle-gauge battle-field") : undefined;
    return {
      marker,
      hull,
      field,
      part,
      height: Math.max(ship.half[1] * 1.26, Math.hypot(...ship.half) * 0.18),
    };
  });
  const screen = new Vector3();
  return {
    /** @param poses - Same interpolated transforms as the last presentation.
     * @param matrix - Current scene projection. @param paused - Hide behind menu.
     * @param verdict - Only set after simulation settles a terminal turn. */
    frame(
      poses: readonly SpacePose[],
      matrix: Matrix,
      paused: boolean,
      verdict: Verdict | undefined,
      cockpitView = false,
      physicalHullAvailable = false,
    ) {
      root.hidden = paused;
      root.classList.toggle("cockpit-fallback",cockpitView && !physicalHullAvailable);
      const player = poses[0];
      if (paused || !player) return;
      let ours = 0,
        theirs = 0;
      const origin = player.position;
      for (const [i, label] of marks.entries()) {
        const { marker, part, field, hull } = label;
        const pose = poses[i];
        if (!pose || pose.disabled) {
          marker.hidden = true;
          continue;
        }
        if (part?.ally) ours++;
        else theirs++;
        if (i > 0) {
          const p = pose.position;
          screen.set(p.x - origin.x, p.y - origin.y + label.height, p.z - origin.z);
          Vector3.TransformCoordinatesToRef(screen, matrix, screen);
          marker.hidden =
            screen.z < 0 || screen.z > 1 || Math.abs(screen.x) > 1 || Math.abs(screen.y) > 1;
          if (marker.hidden) continue;
          marker.style.left = (50 + 50 * screen.x).toFixed(2) + "%";
          marker.style.top = (50 - 50 * screen.y).toFixed(2) + "%";
        } else {
          // In a fitted first-person cockpit the live systems display is the hull gauge.
          // External views and ships without that particular instrument retain the badge.
          marker.hidden = cockpitView && physicalHullAvailable;
        }
        hull.style.setProperty("--fill", String(pose.integrity));
        if (field) field.style.setProperty("--fill", String(pose.shield ?? 0));
      }
      const update = (el: HTMLElement, message: string) => {
        if (el.textContent !== message) el.textContent = message;
      };
      update(ally, factions[mine] + "  " + String(ours));
      update(rival, factions[enemy] + "  " + String(theirs));
      report.hidden = !verdict;
      if (verdict)
        update(
          report,
          (verdict === "victory" ? "Victory" : verdict === "defeat" ? "Defeat" : "Draw") +
            " · R to replay",
        );
    },
    dispose() {
      root.remove();
    },
  };
}
