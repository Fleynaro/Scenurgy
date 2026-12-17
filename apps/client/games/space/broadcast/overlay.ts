import type { Battle } from "../battle";
import type { Verdict } from "../battle-clock";
import { eras, factions, type BattleOptions } from "../battle-roster";
import type { SpacePose } from "../physics";
import type { Shot } from "./director";
import { Milestones, milestoneText, standing } from "./score";

function label(parent: HTMLElement, name: string, text = "") {
  const element = document.createElement("div");
  element.className = name;
  element.textContent = text;
  parent.append(element);
  return element;
}
function change(element: HTMLElement, text: string) {
  if (element.textContent !== text) element.textContent = text;
}
function team(parent: HTMLElement, name: string, side: string) {
  const card = label(parent, "tv-side " + side);
  const total = label(card, "tv-count");
  const track = label(card, "tv-track");
  label(track, "tv-name", name);
  const data = label(track, "tv-strength");
  function resource(title: string, color: string) {
    const rail = label(track, "tv-meter");
    rail.setAttribute("role", "meter");
    rail.setAttribute("aria-label", name + " capital " + title);
    rail.setAttribute("aria-valuemin", "0");
    rail.setAttribute("aria-valuemax", "100");
    const bar = label(rail, color);
    return (n: number) => {
      if (rail.getAttribute("aria-valuenow") === String(n)) return;
      rail.setAttribute("aria-valuenow", String(n));
      bar.style.width = String(n) + "%";
    };
  }
  const field = resource("shields", "tv-field"),
    hull = resource("hull", "tv-hull");
  return (value: ReturnType<typeof standing>) => {
    change(total, String(value.total));
    change(
      data,
      String(value.capitals) +
        " capital · " +
        String(value.wing) +
        " wing" +
        (value.support ? " · " + String(value.support) + " aux" : ""),
    );
    field(value.field);
    hull(value.hull);
  };
}

/** A fixed number of DOM nodes. No projected name tags obscure the action.
 * Live clock is simulation time and freezes on pause and at the verdict.
 * @param canvas - The only viewport. @param battle - Actual fixed-clock roles.
 * @param setup - Era only. @param names - Occurrence labels, including duplicates.
 * @param orbit - Configured orbit from this particular launch. */
export function television(
  canvas: HTMLCanvasElement,
  battle: Battle,
  setup: BattleOptions,
  names: readonly string[],
  orbit: string,
) {
  const host = canvas.parentElement;
  if (!host) throw Error("Broadcast requires a mounted session.");
  const sides = eras[setup.era];
  const left = factions[sides[0]],
    right = factions[sides[1]];
  const root = label(host, "tv-layer");
  const board = label(root, "tv-board");
  board.setAttribute("role", "group");
  board.setAttribute("aria-label", "Fleet standings");
  const a = team(board, left, "tv-left");
  const clock = label(board, "tv-clock");
  const state = label(clock, "tv-state");
  const time = label(clock, "tv-time");
  const b = team(board, right, "tv-right");
  const caption = label(root, "tv-caption");
  const tag = label(caption, "tv-angle");
  const title = label(caption, "tv-title");
  const feed = label(root, "tv-news");
  feed.setAttribute("role", "status");
  const result = label(root, "tv-result");
  result.setAttribute("role", "status");
  result.hidden = feed.hidden = true;
  const milestones = new Milestones();
  const overview = "Fleet overview";
  function clearStory() {
    delete caption.dataset.pair;
    delete caption.dataset.chapter;
    delete caption.dataset.beat;
    delete caption.dataset.subject;
    delete caption.dataset.pass;
    delete caption.dataset.passAt;
  }
  let finalTime: number | undefined,
    until = 0;
  return {
    dispose() {
      root.remove();
    },
    reset() {
      milestones.reset();
      finalTime = undefined;
      result.hidden = feed.hidden = true;
      until = 0;
      // Restart publishes a HUD snapshot before the director's next frame.
      clearStory();
      caption.dataset.side = "";
      change(tag, "Fleet  /  " + orbit);
      change(title, overview);
    },
    frame(
      shot: Shot | undefined,
      poses: readonly SpacePose[],
      at: number,
      paused: boolean,
      verdict?: Verdict,
    ) {
      a(standing(battle, poses, true));
      b(standing(battle, poses, false));
      if (verdict) finalTime ??= at;
      const seconds = Math.floor(finalTime ?? at);
      change(state, verdict ? "FINAL" : paused ? "PAUSED" : "LIVE");
      change(
        time,
        String(Math.floor(seconds / 60)).padStart(2, "0") +
          ":" +
          String(seconds % 60).padStart(2, "0"),
      );
      if (shot) {
        const side = battle.parts[shot.subject];
        const teamName = side ? (side.ally ? left : right) : orbit;
        caption.dataset.side = side ? (side.ally ? "a" : "b") : "";
        const story = shot.story;
        const label = story?.beat === "On board"
          ? (story.reaction ? "Cockpit · Reaction" : "Cockpit")
          : story?.beat ?? shot.angle;
        change(tag, label + "  /  " + (story ? teamName : shot.other >= 0 ? orbit : teamName));
        // Stable occurrence identities for accessible inspection and browser
        // regression, even when the reverse swaps the foreground performer.
        if (story) {
          caption.dataset.pair = String(story.from) + ":" + String(story.to);
          caption.dataset.chapter = String(story.started);
          caption.dataset.beat = story.beat;
          caption.dataset.subject = String(shot.subject);
          if(story.cleared) {
            caption.dataset.pass = `${story.cleared.from}:${story.cleared.to}`;
            caption.dataset.passAt = story.cleared.at.toFixed(3);
          } else {
            delete caption.dataset.pass;
            delete caption.dataset.passAt;
          }
        } else if (caption.dataset.pair !== undefined) {
          clearStory();
        }
        change(
          title,
          (names[shot.subject] ?? overview) +
            (shot.other < 0 ? "" : "  ×  " + (names[shot.other] ?? "")),
        );
      }
      const update = milestones.observe(poses);
      if (update) {
        change(feed, time.textContent + "  /  " + milestoneText(update, battle.parts, names, left, right));
        until = at + 3.5;
      }
      feed.hidden = !!verdict || at >= until;
      result.hidden = !verdict;
      if (verdict)
        change(
          result,
          verdict === "draw" ? "Draw" : (verdict === "victory" ? left : right) + " wins",
        );
    },
  };
}
