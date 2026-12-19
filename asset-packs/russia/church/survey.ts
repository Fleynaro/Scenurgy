import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import { Draft, type V } from "@scenurgy/buildings-pack/houses/draft";
import { Bay, hip, type Site } from "./stonework";
import { facade } from "./facades";
import { approach, apses } from "./site";
import { sanctuary, through } from "./interior";
import { lining } from "../interiors/lining";
import { corona, tower } from "./crowns";
import type { Church } from "./parameters";

/** @param p - Validated dimensions; metres, +Y up, +Z to west entrance.
 * @param seed - Named occurrence variation (damage to glass and plaster).
 * @param level - Distance schedule (0–2). @param interactive - Models only.
 * @param signal - Abort at massing boundaries. @param quality - Near budget.
 * @returns A closed exterior or a chain of connected, walkable halls.
 */
export function surveyChurch(
  p: Church,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
  quality: GalleryGeometryQuality = "standard",
): BuildingSurvey {
  signal?.throwIfAborted();
  const tier = { eco: 2, standard: 3, high: 4, ultra: 5 }[quality];
  if (!tier || ![0, 1, 2].includes(level)) throw Error("Invalid church geometry request");
  const d = new Draft(level, seed, interactive),
    entries: BuildingSurvey["entries"][number][] = [],
    s: Site = { p, d, entries, q: level ? 2 - level : tier },
    bearings: BuildingSurvey["bearings"][number][] = [],
    plinth = p.plinth,
    west = p.depth / 2,
    annex = p.wingScale > 0,
    side = p.wingSide === "left" ? -1 : 1,
    bell = p.towerWidth ? Math.max(2.8, p.towerWidth) : 0,
    joins = bell > 0 && (!p.towerGap || p.gallery === 1);
  let area = 0;
  /** @param id - Stable assembly. @param type - Registry class.
   * @param h - Net wall rise, not including the independently adjustable plinth.
   * Adjacent closed volumes meet at party walls; do not add a fictitious
   * foundation in the garden between a detached tower and the church. */
  function block(id: string, type: string, x: number, z: number, w: number, l: number, h: number) {
    signal?.throwIfAborted();
    const base: V = [x, 0, z],
      centre: V = [x, plinth + h / 2, z],
      size: V = [w, h, l];
    d.group(id, type, base, "building");
    d.box(id + ".base", "Foundation", "floor", [x, plinth / 2, z], [w, plinth, l], {
      parent: id,
      solid: true,
    });
    if (p.interior) sanctuary(s, id, x, z, w, l, h);
    else d.box(id + ".core", "ExteriorWall", "wall", centre, size, { parent: id });
    if (!p.interior) bearings.push({ id: id + ".core", center: centre, size });
    area += l * w;
    const top: V = [x, plinth + h, z],
      rise = Math.min(w, l) * p.hipRise;
    hip(s, id, top, w, l, rise);
    return {
      front: new Bay(d, [x, plinth, z + l / 2]),
      ground: new Bay(d, [x, 0, z + l / 2]),
      back: new Bay(d, [x, 0, z - l / 2], Math.PI),
      flank: (k: number) => new Bay(d, [x + (k * w) / 2, plinth, z], (k * Math.PI) / 2),
      head: [x, plinth + h + rise, z] as V,
      rise,
    };
  }
  /** Same elevations are reused on the daughter volume. Skip the actual
   * covered length wherever a lower connector meets an exterior wall. */
  function flank(
    e: Bay,
    owner: string,
    name: string,
    l: number,
    h: number,
    n: number,
    join = 0,
    z = 0,
  ) {
    if (!join) {
      facade(s, e, owner, name, l, h, n);
      return;
    }
    if (p.interior) through(e.offset(z, 0), owner + "." + name + ".pass", owner, join, h);
    const usable = (l - join) / 2;
    for (const sign of [-1, 1]) {
      const span = usable - sign * z;
      if (span > 1.2)
        facade(
          s,
          e.offset((sign * (l - span)) / 2, 0),
          owner,
          name + (sign > 0 ? ".a" : ".b"),
          span,
          h,
          Math.max(1, Math.round((n * span) / l)),
        );
      else if (p.interior && span > 1e-6) {
        const id = owner + "." + name + ".edge" + String(sign);
        d.group(id, "Facade", e.origin, owner);
        lining(e.offset((sign * (l - span)) / 2, 0), id, span, h, 0.28, []);
      }
    }
  }
  const nave = block("nave", "Nave", 0, 0, p.width, p.depth, p.height);
  const linkD = annex ? Math.max(6, p.depth * p.wingScale) : 0,
    bridge = Math.min(p.linkWidth, p.depth * 0.76, linkD * 0.8),
    off = p.wingShift * (p.depth - bridge) * 0.42;
  if (!joins) {
    facade(s, nave.front, "nave", "west", p.width, p.height, 2 * p.bays + 1, true);
    approach(s, nave.ground, "nave", p.width);
  } else
    flank(nave.front, "nave", "west", p.width, p.height, 2 * p.bays + 1, Math.min(p.width, bell));
  for (const k of [-1, 1])
    flank(
      nave.flank(k),
      "nave",
      k > 0 ? "north" : "south",
      p.depth,
      p.height,
      p.sideBays,
      k === side && annex ? bridge : 0,
      -k * off,
    );
  if (p.apseSpan >= (0.81 / p.width) * (1 + 2 * p.apsePairs)) {
    apses(s, nave.back, "nave", p.width, p.height);
    facade(
      s,
      nave.back.offset(0, plinth),
      "nave",
      "east",
      p.width,
      p.height,
      2 * p.bays + 1,
      false,
      false,
      true,
    );
  } else facade(s, nave.back.offset(0, plinth), "nave", "east", p.width, p.height, 2 * p.bays + 1);
  corona(s, "nave", nave.head, p.width, p.depth);
  if (annex) {
    const w = Math.max(6, p.width * p.wingScale),
      h = Math.max(5, p.height * p.wingScale),
      x = side * (p.width / 2 + p.linkLength + w / 2),
      lh = Math.max(p.interior ? 2.54 : 0, Math.min(p.linkRise * p.height, h * 0.83)),
      wing = block("chapel", "SideChapel", x, off, w, linkD, h),
      link = block(
        "link",
        "GalleryWing",
        (side * (p.width + p.linkLength)) / 2,
        off,
        p.linkLength,
        bridge,
        lh,
      );
    facade(s, wing.front, "chapel", "west", w, h, 3, true, true);
    approach(s, wing.ground, "chapel", w, true);
    facade(s, wing.flank(side), "chapel", "outer", linkD, h, 3);
    flank(wing.flank(-side), "chapel", "inner", linkD, h, 3, bridge);
    facade(s, wing.back.offset(0, plinth), "chapel", "east", w, h, 3);
    corona(s, "chapel", wing.head, w, linkD, true);
    const windows = Math.max(2, Math.round(p.linkLength / 3.2));
    facade(s, link.front, "link", "front", p.linkLength, lh, windows, false, true);
    facade(s, link.back.offset(0, plinth), "link", "rear", p.linkLength, lh, windows, false, true);
  }
  if (bell) {
    const gap = joins
        ? p.towerGap
          ? Math.max(1.25, p.towerGap)
          : 0
        : Math.max(
            p.towerGap,
            Math.max(p.portico, p.terrace) + 3 + Math.ceil(plinth / p.step) * 0.33,
          ),
      h = Math.max(3.5, Math.min(p.towerRise * 0.42, bell * 1.3)),
      body = block("west", "BellTower", 0, west + gap + bell / 2, bell, bell, h);
    facade(s, body.front, "west", "entry", bell, h, 1, true, true);
    approach(s, body.ground, "west", bell, true);
    for (const k of [-1, 1])
      facade(s, body.flank(k), "west", k < 0 ? "left" : "right", bell, h, 1, false, true);
    if (p.interior) {
      const rear = body.back.offset(0, plinth);
      if (joins) through(rear, "west.rear", "west", bell, h, Math.min(p.width, bell));
      else facade(s, rear, "west", "rear", bell, h, 1, false, true);
    }
    if (joins && gap > 0) {
      const low = block(
        "hall",
        "Narthex",
        0,
        west + gap / 2,
        Math.min(p.width, bell),
        gap,
        Math.min(h, p.height) * 0.81,
      );
      for (const k of [-1, 1])
        facade(
          s,
          low.flank(k),
          "hall",
          k < 0 ? "left" : "right",
          gap,
          Math.min(h, p.height) * 0.81,
          Math.max(1, Math.round(gap / 3)),
          false,
          true,
        );
    }
    tower(s, "west", body.head, bell, Math.max(2.2, p.towerRise - h));
  }
  signal?.throwIfAborted();
  return { d, bearings, entries, area };
}
