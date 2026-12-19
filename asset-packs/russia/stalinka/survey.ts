import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import { Draft, type Finish } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import type { Stalinka } from "./parameters";
import { attic, cornice, roof } from "./crown";
import { occupy } from "./interior";
import { portal, windowBay } from "./openings";
import { balcony, pilaster } from "./relief";

/** @returns Slab datum for a zero-based storey; the shops set their own rise. */
const height = (p: Stalinka, f: number) =>
  p.plinth + (f === 0 ? 0 : p.groundHeight + (f - 1) * p.storeyHeight);

/** A facade is parameterized in its own outward-facing chart. @param e - Local axes.
 * @param p - Controls. @param owner - Block. @param side - Facade id suffix.
 * @param u - Centre. @param span - Run. @param n - Number of openings.
 * @param floors - Local storey count. @param street - Apply public order.
 * @param entries - Whether a central doorway is provided per entrance group. */
function wall(
  e: Elevation,
  p: Stalinka,
  owner: string,
  side: string,
  u: number,
  span: number,
  n: number,
  floors: number,
  street: boolean,
  entries = false,
) {
  const { d } = e,
    width = span / n,
    id = owner + "." + side,
    top = height(p, floors),
    period = owner === "street" && (side === "front" || side === "back") ? 2 * p.flankBays + 1 : n,
    axis = Math.floor(period / 2),
    tower = owner === "corner",
    last = floors - p.orderInset;
  d.group(id, "Facade", e.at(u, 0), owner);
  for (let k = 0; k < n; k++) {
    const x = u + width * (k + 0.5 - n / 2),
      bay = id + ".b" + String(k),
      delta = Math.abs((k % period) - axis),
      centre = delta === 0,
      depth = street && centre && !tower ? p.projection : 0,
      // Keep protruding stock away from reentrant corners. The street gets
      // emphasis; yard balconies are independently selected on inner bays only.
      stack =
        p.stackSpacing > 0 &&
        delta >= p.stackOffset &&
        (delta - p.stackOffset) % p.stackSpacing === 0 &&
        (street || (k > 0 && k < n - 1)) &&
        d.random(id + ".stack" + String(delta)) < (street ? p.streetRate : p.yardRate),
      portico =
        street &&
        ((tower && centre) ||
          (stack && !p.bayProjection && owner === "street" && p.corner === "none")) &&
        d.random(id + ".order" + String(delta)) < p.portico &&
        p.startFloor + p.porticoSpan <= Math.min(floors, p.endFloor);
    d.group(bay, centre ? "CentralBay" : "ResidentialBay", e.at(x, p.plinth), id);
    for (let f = 0; f < floors; f++) {
      const y = height(p, f),
        h = height(p, f + 1) - y,
        row = bay + ".f" + String(f + 1),
        role: Finish = f < p.baseFloors ? "beam" : f >= floors - p.upperFloors ? "accent" : "wall",
        cell = { parent: bay, id: row, u: x, y, h, bay: width, z: depth, wall: role, f };
      // An even pavilion has no central bay. Span its two middle bays
      // with one double-width entry while retaining the upper window rhythm.
      const paired=entries && tower && n%2===0 && f===0;
      if(paired && k===axis-1)continue;
      if (entries && centre && f === 0) {
        portal(e, p, paired ? {...cell,u,bay:width*2} : cell);
        continue;
      }
      const step = f + 1 - p.startFloor,
        bottom = portico && step === 0,
        cap = portico && step === p.porticoSpan,
        deck =
          bottom ||
          cap ||
          (stack &&
            step >= 0 &&
            step % p.interval === 0 &&
            f + 1 <= p.endFloor &&
            (!portico || step > p.porticoSpan)),
        shop = street && f === 0 && d.random(row + ".shop") < p.shopRate,
        splay =
          street &&
          !stack &&
          !portico &&
          !centre &&
          delta % p.baySpacing === 0 &&
          f + 1 >= p.bayStart &&
          !shop
            ? p.bayProjection
            : 0,
        hood =
          street &&
          p.hoodSpacing > 0 &&
          delta % p.hoodSpacing === 0 &&
          f + 1 >= p.hoodStart &&
          f + 1 <= p.hoodEnd;
      windowBay(e, p, cell, shop, deck, hood, splay);
      if (deck)
        balcony(
          e,
          p,
          bay,
          row + ".balcony",
          x,
          y,
          depth,
          width * p.balconyWidth,
          bottom ? p.porticoSpan : 0,
          bottom || cap,
        );
      if (splay && f === floors - 1)
        e.box(
          bay,
          bay + ".cap",
          "Cornice",
          "stone",
          x,
          top - 0.12,
          depth + splay / 2,
          width - 0.08,
          0.24,
          splay + 0.19,
        );
    }
    if (centre && street && !tower && period >= 3)
      attic(e, p, id, bay + ".attic", x - (period % 2 ? 0 : width / 2), period * width, top);
    if (depth)
      e.box(
        bay,
        bay + ".cap",
        "Cornice",
        "stone",
        x,
        top - 0.084,
        depth / 2 + p.cornice * 0.53,
        width - 0.01,
        0.23,
        depth + p.cornice,
      );
    if (street && k > 0 && p.orderSpacing && k % p.orderSpacing === 0 && last > 0) {
      const start = height(p, Math.max(0, last - p.orderHeight)),
        h = height(p, last) - start - 0.24;
      pilaster(
        e,
        p,
        id,
        bay + ".pier",
        x - width / 2,
        start,
        h,
        Math.min(p.pilaster, 0.25 * width),
      );
    }
    if (street && centre && d.level < 2 && d.random(bay + ".drain") < p.drainpipes) {
      e.box(
        id,
        bay + ".pipe",
        "Drainpipe",
        "metal",
        x + width / 2 - 0.15,
        top / 2 + 0.09,
        depth + 0.052,
        0.109,
        top - 0.3,
        0.109,
      );
    }
  }
  for (const [name, f, h] of [
    ["lower", p.baseFloors, p.belt],
    ["upper", floors - p.upperFloors, p.upperBelt],
  ] as const) {
    if (h && f > 0 && f < floors && !(name === "upper" && f === p.baseFloors && p.belt)) {
      const y = height(p, f),
        t = street && !tower ? p.projection : 0;
      e.box(
        id,
        id + "." + name,
        "BeltCourse",
        "stone",
        u,
        y - 0.039,
        t / 2 + 0.068,
        span + 0.02,
        h,
        t + 0.176,
      );
      if (!d.level)
        e.box(
          id,
          id + "." + name + "Lip",
          "Coping",
          "light",
          u,
          y - 0.039 + h / 2,
          t / 2 + 0.071,
          span + 0.04,
          0.061,
          t + 0.262,
        );
    }
  }
  if (street && !d.level && p.quoinWidth) {
    const count = Math.max(1, Math.round((top - p.plinth) / 0.52)),
      step = (top - p.plinth) / count;
    for (const s of [-1, 1])
      for (let i = 0; i < count; i++) {
        const w = Math.min(p.quoinWidth * (i % 2 ? 0.68 : 1), width * 0.195);
        e.box(
          id,
          id + ".q" + String(s) + "." + String(i),
          "Quoin",
          "stone",
          u + (s * (span - w)) / 2,
          p.plinth + step * (i + 0.5),
          0.019,
          w,
          step - 0.028,
          0.068,
        );
      }
  }
  cornice(e, p, id, u, span, top, tower);
}

/** @param p - Resolved request. @param seed - Unsigned variation.
 * @param level - 0, 1, 2. @param interactive - Record gallery controls.
 * @param signal - Optional worker cancellation between independent facade runs.
 * @returns Non-overlapping street, corner and wing volumes. The XZ origin is
 * the centre of the straight street block; the corner touches one end and
 * the return continues along -Z. No buried shop windows at party walls. */
export function surveyStalinka(
  p: Stalinka,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
): BuildingSurvey {
  const d = new Draft(level, seed, interactive),
    bearings: BuildingSurvey["bearings"][number][] = [];
  const bays = (2 * p.flankBays + 1) * p.sections,
    width = bays * p.bayWidth,
    depth = p.depth,
    s = p.corner === "left" ? -1 : p.corner === "right" ? 1 : 0,
    cornerWidth = p.pavilionBays * p.bayWidth,
    centre = (s * (width + cornerWidth)) / 2,
    leg = p.wingBays * p.bayWidth;
  let area = 0;
  // The occupied cores meet the back of the 28 cm masonry skin. At party
  // lines a separate wall closes the height difference including roof stock.
  function block(id: string, x: number, z: number, w: number, l: number, floors: number) {
    signal?.throwIfAborted();
    const top = height(p, floors),
      h = top - p.plinth;
    d.group(id, "ResidentialSection", [x, 0, z], "building");
    d.box(id + ".base", "Foundation", "floor", [x, p.plinth / 2, z], [w, p.plinth, l], {
      parent: id,
      solid: true,
    });
    if (!p.interior) d.box(
      id + ".core",
      "ExteriorWall",
      "panel",
      [x, p.plinth + h / 2, z],
      [w - 0.56, h, l - 0.56],
      { parent: id },
    );
    if (!p.interior) bearings.push({ id: id + ".core", center: [x, p.plinth + h / 2, z], size: [w, h, l] });
    roof(d, p, id, [x, top, z], w, l);
    area += w * l * floors;
  }
  function party(id: string, x: number, z: number, w: number, l: number, floors: number) {
    const h = height(p, floors) - p.plinth;
    d.box(id + ".party", "ExteriorWall", "wall", [x, p.plinth + h / 2, z], [w, h, l], {
      parent: id.split(".")[0] ?? id,
    });
  }
  function end(
    owner: string,
    sign: number,
    x: number,
    z: number,
    l: number,
    n: number,
    floors: number,
    front: boolean,
  ) {
    wall(
      new Elevation(d, (sign * Math.PI) / 2, sign * x),
      p,
      owner,
      sign < 0 ? "west" : "east",
      -sign * z,
      l - 0.56,
      n,
      floors,
      front,
    );
  }
  block("street", 0, 0, width, depth, p.floors);
  wall(new Elevation(d, 0, depth / 2), p, "street", "front", 0, width, bays, p.floors, true, true);
  signal?.throwIfAborted();
  wall(new Elevation(d, Math.PI, depth / 2), p, "street", "back", 0, width, bays, p.floors, false);
  for (const side of [-1, 1]) {
    if (side !== s) end("street", side, (side * width) / 2, 0, depth, p.endBays, p.floors, false);
    else party("street", side * (width / 2 - 0.14), 0, 0.28, depth - 0.56, p.floors);
  }
  if (s) {
    const high = p.floors + p.extraFloors;
    block("corner", centre, 0, cornerWidth, depth, high);
    wall(
      new Elevation(d, 0, depth / 2),
      p,
      "corner",
      "front",
      centre,
      cornerWidth,
      p.pavilionBays,
      high,
      true,
      p.interior,
    );
    end("corner", s, centre + (s * cornerWidth) / 2, 0, depth, p.endBays, high, true);
    party("corner", centre - s * (cornerWidth / 2 - 0.14), 0, 0.28, depth - 0.56, high);
    if (!leg)
      wall(
        new Elevation(d, Math.PI, depth / 2),
        p,
        "corner",
        "back",
        -centre,
        cornerWidth,
        p.pavilionBays,
        high,
        false,
      );
    else {
      const z = -(depth + leg) / 2;
      if (!p.interior) party("corner.rear", centre, -depth / 2 + 0.14, cornerWidth, 0.28, high);
      else if (p.extraFloors) {
        // Only the floors above the wing need a rear closure. The wing
        // itself continues the two flats on every common floor.
        const h=p.extraFloors*p.storeyHeight;
        d.box("corner.rear.party","ExteriorWall","wall",[centre,height(p,p.floors)+h/2,-depth/2+.14],[cornerWidth,h,.28],{parent:"corner",solid:true});
      }
      block("wing", centre, z, cornerWidth, leg, p.floors);
      if (!p.interior) party("wing", centre, -depth / 2 - 0.14, cornerWidth, 0.28, p.floors);
      for (const side of [-1, 1])
        end(
          "wing",
          side,
          centre + (side * cornerWidth) / 2,
          z,
          leg,
          p.wingBays,
          p.floors,
          side === s,
        );
      wall(
        new Elevation(d, Math.PI, depth / 2 + leg),
        p,
        "wing",
        "back",
        -centre,
        cornerWidth,
        p.pavilionBays,
        p.floors,
        false,
      );
    }
  }
  return { d, bearings, entries: p.interior ? occupy(d,p,centre,leg) : [], area };
}
