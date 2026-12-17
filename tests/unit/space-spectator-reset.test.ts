import { expect, it, vi } from "vitest";
import type { Battle } from "../../apps/client/games/space/battle";
import { eras, factions, type BattleOptions } from "../../apps/client/games/space/battle-roster";
import { Director } from "../../apps/client/games/space/broadcast/director";
import type { Cue } from "../../apps/client/games/space/broadcast/moments";
import { television } from "../../apps/client/games/space/broadcast/overlay";
import type { SpacePose } from "../../apps/client/games/space/physics";

class ElementFixture {
  className = "";
  textContent = "";
  hidden = false;
  readonly style: { width?: string } = {};
  readonly dataset: Record<string, string> = {};
  private readonly children: ElementFixture[] = [];
  private readonly attributes = new Map<string, string>();
  parentElement: ElementFixture | undefined;

  append(child: ElementFixture) {
    child.parentElement = this;
    this.children.push(child);
  }
  remove() {
    const parent = this.parentElement;
    if (!parent) return;
    const offset = parent.children.indexOf(this);
    if (offset >= 0) parent.children.splice(offset, 1);
    this.parentElement = undefined;
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  find(name: string): ElementFixture[] {
    const local: ElementFixture[] = this.className.split(" ").includes(name) ? [this] : [];
    return local.concat(this.children.flatMap((child) => child.find(name)));
  }
  one(name: string) {
    const item = this.find(name)[0];
    if (!item) throw new Error("Missing spectator element: " + name);
    return item;
  }
}

const battle: Battle = {
  seed: 126, observe: true, scale: 1, difficulty: "standard",
  parts: Array.from({ length: 6 }, (_, i) => ({
    ally: i < 3,
    capital: i % 3 === 0,
    duty: i % 3 === 0 ? "carrier" : "multirole",
    mark: { x: 0, y: 0, z: 0 },
  })),
};
const zero = { x: 0, y: 0, z: 0 };
function healthy(): SpacePose[] {
  return battle.parts.map((_, i) => ({
    id: "flight-" + i, position: { ...zero, z: i === 4 ? 110 : 0 },
    velocity: zero, rotation: { ...zero, w: 1 }, integrity: 1,
    shield: 1, speed: 0, disabled: false,
  }));
}
const cue: Cue = {
  age: 0.01,
  event: {
    kind: "launch", id: "flight-4", position: zero, end: { ...zero, z: 8 },
    exchange: { from: 1, to: 4, duration: 0.7, loss: 0 },
  },
};
const names = ["Flagship", "First", "Third", "Carrier", "Other", "Sixth"];
const orbit = "Орбита";
const seat = (i: number) => i === 1 || i === 4;
const fitting = () => true;

for (const era of ["republic", "empire"] as const) {
  it("clears a stale camera caption during the immediate spectator restart in " + era, () => {
    vi.stubGlobal("document", { createElement: () => new ElementFixture() });
    const host = new ElementFixture(), canvas = new ElementFixture();
    host.append(canvas);
    const setup: BattleOptions = {
      observe: true, era, side: eras[era][1], fighters: 8, capitals: 2,
      support: true, scale: 1, difficulty: "standard",
    };
    const screen = television(canvas as unknown as HTMLCanvasElement, battle, setup, names, orbit);
    try {
      const director = new Director(battle);
      const initial = healthy();
      director.frame(0, initial, [], seat, false, fitting);
      director.frame(3, initial, [], seat, false, fitting);
      const prior = director.frame(4.24, initial, [cue], seat, false, fitting);
      if (!prior.story) throw new Error("Expected the test viewport to enter a paired shot.");
      // Present the previous chapter's optional camera-only marker as well.
      const oldCaption = {
        ...prior, story: {
          ...prior.story, beat: "Clear" as const,
          cleared: { from: 4, to: 1, at: 4.29 },
        },
      };
      const previous = healthy().map((pose, i) =>
        i === 2 || i === 5 ? { ...pose, integrity: 0, disabled: true } : pose,
      );
      screen.frame(oldCaption, previous, 4.35, false);
      expect(host.one("tv-caption").dataset).toMatchObject({
        side: "a", pair: "1:4", chapter: "4.24", beat: "Clear",
        subject: "1", pass: "4:1", passAt: "4.290",
      });
      expect(host.one("tv-title").textContent).toContain("First");
      expect(host.one("tv-news").hidden).toBe(false);
      expect(host.find("tv-count").map((entry) => entry.textContent)).toEqual(["2", "2"]);

      // This is the production session order: reset both, publish HUD
      // immediately, and do not advance the camera to its next frame yet.
      director.reset();
      screen.reset();
      expect(director.shot).toBeUndefined();
      screen.frame(director.shot, healthy(), 0, false);
      expect(host.find("tv-name").map((entry) => entry.textContent))
        .toEqual(eras[era].map((side) => factions[side]));
      expect(host.find("tv-count").map((entry) => entry.textContent)).toEqual(["3", "3"]);
      expect(host.one("tv-time").textContent).toBe("00:00");
      expect(host.one("tv-news").hidden).toBe(true);
      expect(host.one("tv-result").hidden).toBe(true);
      expect(host.one("tv-caption").dataset).toEqual({ side: "" });
      expect(host.one("tv-angle").textContent).toBe("Fleet  /  " + orbit);
      expect(host.one("tv-title").textContent).toBe("Fleet overview");
    } finally {
      screen.dispose();
      vi.unstubAllGlobals();
    }
  });
}
