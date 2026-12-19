import { bookGate } from "../../houses/gallery-motion";
import type { V } from "../../houses/draft";
import type { Access, Elevation } from "./frame";

/** @param e - Front elevation, positive n pointing into the loading yard.
 * @param id - Owning threshold.
 * @param a - Loading opening. The main grade entrance never has a dock.
 * Platform height H fixes the ramp run at seven times H. Start the slope at
 * the actual outer sill so the whole indoor aisle stays level. The exposed
 * end accepts a truck bed, with a bumper either side of the transfer lane. */
function platform(e: Elevation, id: string, a: Access): void {
  const {
    d,
    hall: { p },
  } = e;
  const { u, width } = a;
  const h = p.dockHeight,
    run = 7 * h,
    apron = 2.2,
    t = 0.1;
  // Leave the leading bay clear for an outward-folding leaf (at most
  // 1.20 m plus its 150 mm hinge setback). Other tracks project 132 mm.
  // Start every rail at the same station regardless of initial door pose.
  const toe = a.kind === "door" || p.gateSystem === "folding" ? 1.46 : 0.2;
  const parent = id + ".dock";
  d.group(parent, "LoadingDock", e.at(u, h, run), id);
  const pitch = Math.atan2(h, run);
  // A negative rotation about +u raises the long +n axis. Offset the
  // centre by HALF the stock thickness along the underside normal. This
  // puts the walking face exactly on (n,y)=(0,0) and (run,H). The shallow
  // toe embeds into the site, less than the thickness of the ground slab.
  e.box(
    parent,
    "slope",
    "DockRamp",
    "metal",
    [u, h / 2 - (t * Math.cos(pitch)) / 2, run / 2 + (t * Math.sin(pitch)) / 2],
    [width, t, Math.hypot(h, run)],
    true,
    -pitch,
  );
  e.box(parent, "apron", "Deck", "stone", [u, h / 2, run + apron / 2], [width, h, apron], true);
  for (const sign of [-1, 1]) {
    const x = u + (sign * width) / 2,
      key = sign < 0 ? "left" : "right";
    // A side web closes the narrow wedge under the sloping plate. The
    // structural slope, apron and both guard rails carry their own contacts.
    e.face(
      parent,
      key,
      "DockRamp",
      "stone",
      [
        [x, 0, 0],
        [x, 0, run],
        [x, h, run],
      ],
      [sign, 0, 0],
    );
    const side = x + sign * 0.05;
    const height = 0.98;
    e.line(
      parent,
      key + ".rail",
      "Handrail",
      "accent",
      [side, height + (h * toe) / run, toe],
      [side, h + height, run],
      0.07,
      0.07,
      true,
    );
    e.box(
      parent,
      key + ".cap",
      "Handrail",
      "accent",
      [side, h + height, run + apron / 2],
      [0.07, 0.07, apron],
      true,
    );
    // Keep the transfer edge open. Only the two rubber stops project into the yard.
    e.box(
      parent,
      key + ".pad",
      "DockBumper",
      "dark",
      [x - sign * 0.12, h * 0.55, run + apron + 0.08],
      [0.22, h * 0.72, 0.16],
      true,
    );
    const stops = Math.ceil((run - toe) / 1.65);
    for (let i = 0; i <= stops + 1; i++) {
      const end = i > stops;
      if (d.level === 2 && !end && i !== 0 && i !== stops) continue;
      const z = end ? run + apron : toe + ((run - toe) * i) / stops;
      const base = end ? h : (h * z) / run;
      // Mount through the side web with up to 120 mm of purchase,
      // shortening the first bracket so it terminates on grade.
      const foot = Math.min(0.12, base);
      e.box(
        parent,
        key + ".post" + String(i),
        "Baluster",
        "rail",
        [side, base + (height - foot) / 2, z],
        [0.1, height + foot, 0.07],
      );
    }
    if (d.level === 0)
      e.line(
        parent,
        key + ".curb",
        "WarningStripe",
        "accent",
        [x - sign * 0.045, 0.01, 0],
        [x - sign * 0.045, h + 0.01, run],
        0.016,
        0.08,
      );
  }
}

/** @param e - Front elevation.
 * @param id - Front gate assembly.
 * @param a - Lane centre and clear width.
 * @param head - Absolute head height in metres.
 * Build an open drum along the lintel. The circumference is divided in the
 * vertical plane, so all facets remain parallel to the gate axis. */
function drum(e: Elevation, id: string, a: Access, head: number): void {
  const { d } = e;
  const { u, width: w } = a;
  const count = [14, 8, 5][d.level] ?? 5;
  const center = head + 0.21,
    radius = 0.178;
  /** @param i - Circumference station. @param x - Signed lateral end.
   * @returns Cylindrical profile in (u,y,n) metres. */
  const rim = (i: number, x: number): V => {
    const angle = (2 * Math.PI * i) / count;
    return [u + (x * w) / 2, center + radius * Math.sin(angle), 0.18 + radius * Math.cos(angle)];
  };
  for (let i = 0; i < count; i++) {
    const mid = (2 * Math.PI * (i + 0.5)) / count;
    e.face(
      id,
      "roller",
      "ShutterDrum",
      "metal",
      [rim(i, -1), rim(i, 1), rim(i + 1, 1), rim(i + 1, -1)],
      [0, Math.sin(mid), Math.cos(mid)],
    );
  }
  for (const s of [-1, 1]) {
    const side = s < 0 ? "west" : "east";
    e.box(
      id,
      side + ".bearing",
      "GateTrack",
      "dark",
      [u + s * (w / 2 + 0.07), center, 0.18],
      [0.14, 0.4, 0.4],
    );
  }
}

/** @param e - Wall chart.
 * @param id - Door or gate.
 * @param a - Exact lane and admitted pose.
 * @param h - Clear door height, measured from grade.
 * A concertina leaf parks OUTSIDE each jamb. Splitting each half into
 * equal panels limits its folded projection to 1.2 m even for a hangar. */
function leaves(e: Elevation, id: string, a: Access, h: number): void {
  const {
    d,
    hall: { p },
  } = e;
  const { u, width: w } = a;
  const walk = a.kind === "door";
  const hinged = walk || p.gateSystem === "folding";
  const leaf = Math.max(p.vernacular, p.medieval) > 0.48 ? "wood" : "panel";
  if (!hinged) {
    if (p.gateSystem === "roller") drum(e, id, a, h);
    else if (a.open) {
      // A sectional leaf travels horizontally above the opening. The
      // projecting guide hood is outside the throat and below the tie.
      e.box(id, "stack", "DoorLeaf", leaf, [u, h + 0.15, 0.34], [w, 0.24, 0.68], true);
      if (d.level < 2)
        for (const s of [-1, 1])
          e.box(
            id,
            s < 0 ? "slideA" : "slideB",
            "GateTrack",
            "metal",
            [u + s * (w / 2 - 0.08), h + 0.055, 0.36],
            [0.07, 0.08, 0.73],
          );
    }
    if (!a.open) {
      const shutter = id + ".shutter";
      e.box(id, "shutter", "DoorLeaf", leaf, [u, h / 2, -0.06], [w, h, 0.09], true);
      // Closed sectional doors have tall insulated panels. A rolled sheet
      // reads through its finer horizontal interlocks and rubber bottom edge.
      const panel = p.gateSystem === "sectional";
      const rows = Math.max(2, Math.round(h / (panel ? 0.64 : 0.23)));
      if (d.level < 2)
        for (let j = 1; j < rows; j += d.level ? 2 : 1) {
          e.box(
            shutter,
            "seam" + String(j),
            panel ? "DoorPanel" : "ShutterSlat",
            panel ? "trim" : "metal",
            [u, (h * j) / rows, 0.004],
            [w, panel ? 0.055 : 0.027, 0.04],
          );
        }
      e.box(shutter, "shoe", "DoorPanel", "dark", [u, 0.08, 0], [w, 0.16, 0.13]);
      if (d.level === 0)
        e.box(shutter, "grip", "DoorHandle", "accent", [u, 0.86, 0.055], [0.58, 0.076, 0.15]);
    }
    return;
  }
  // Tall roller/sectional and multi-link stacks need their own articulated
  // tracks; only paired rigid stock receives this ordinary hinge.
  const canSwing = d.interactive && (walk || Math.ceil(w / 2 / 1.2) === 1);
  const builtOpen = a.open && !canSwing;
  // Personnel leaves swing into the open hall rather than obstructing the
  // sheltered exterior approach. Freight hinges keep their original sign.
  const direction = a.staff ? -1 : 1;
  const hinge = a.staff ? -0.04 : 0.077;
  const motions: Parameters<typeof bookGate>[4][number][] = [];
  for (const s of [-1, 1]) {
    const key = s < 0 ? "left" : "right";
    const count = walk ? 1 : Math.ceil(w / 2 / 1.2),
      span = w / (2 * count);
    // Each leaf has its own contact, even when the concertina is represented
    // by the enclosing folded stack. Hardware follows the actual parked face.
    const start = d.shapes.length;
    const x = u + s * (builtOpen ? w / 2 + 0.076 : w / 4);
    const depth = Math.min(0.136, 0.052 + 0.018 * count);
    const n = builtOpen ? direction * (span / 2 + 0.15) : -0.052;
    const parent = id + "." + key;
    e.box(
      id,
      key,
      "DoorLeaf",
      leaf,
      [x, h / 2, n],
      builtOpen ? [depth, h, span] : [w / 2, h, depth],
      true,
    );
    const recordLeaf = () => {
      if (!canSwing) return;
      const parts = new Set(
        d.shapes
          .slice(start)
          .filter((v) => v.type !== "DoorHinge")
          .map((v) => v.id),
      );
      motions.push({
        from: start,
        parts,
        pivot: e.at(u + s * (w / 2 + 0.075), 0, hinge),
        radians: (direction * s * 93 * Math.PI) / 180,
      });
    };
    if (d.level === 2) {
      recordLeaf();
      continue;
    }
    for (const k of [0.16, 0.84]) {
      const pivot = u + s * (w / 2 + 0.075);
      e.box(
        parent,
        k < 0.5 ? "heel" : "crown",
        "DoorHinge",
        "metal",
        [pivot, k * h, hinge],
        [0.094, 0.18, 0.18],
      );
    }
    const grip: V = builtOpen
      ? [x + s * (depth / 2 + 0.015), 1, direction * (span + 0.018)]
      : [u + s * 0.13, 1, 0.022];
    e.box(
      parent,
      "grip",
      "DoorHandle",
      "accent",
      grip,
      builtOpen ? [0.052, 0.22, 0.055] : [0.06, 0.22, 0.086],
    );
    if (d.level === 0 && count > 1)
      for (let j = 1; j < count; j++) {
        const f = j / count;
        e.box(
          parent,
          "fold" + String(j),
          "DoorPanel",
          "trim",
          builtOpen
            ? [x + (f - 0.5) * depth, h / 2, n + span / 2]
            : [u + (s * f * w) / 2, h / 2, 0.02],
          builtOpen ? [0.012, h, 0.03] : [0.05, h, 0.05],
        );
      }
    recordLeaf();
  }
  if (canSwing)
    bookGate(
      d,
      [id],
      walk ? "Personnel entrance" : "Hinged loading doors",
      Number(a.open),
      motions,
    );
}

/** @param e - Frontage.
 * @param id - Door or gate.
 * @param a - Fitted lane dimensions.
 * @param h - Head height at grade.
 * Applied warning bands lie in a plane just proud of their posts. The
 * jamb stays dark between bands without adding a stack of opaque boxes. */
function trim(e: Elevation, id: string, a: Access, h: number): void {
  const {
    d,
    hall: { p },
  } = e;
  const { u, width: w } = a;
  const projection = 0.48 + 1.85 * p.canopy;
  if (p.canopy > 0) {
    const extent = w + 0.38;
    e.box(
      id,
      "hood",
      "EntranceCanopy",
      "roof",
      [u, h + 0.47, projection / 2],
      [extent, 0.12, projection],
    );
    if (d.level < 2) {
      e.box(id, "edge", "StringCourse", "accent", [u, h + 0.46, projection], [extent, 0.17, 0.08]);
      if (a.kind === "gate" && p.hazardStripes > 0) {
        // Mirror the chevrons on the hood about the vehicle centreline.
        // Keep the paint film outside the lip and inside its 170 mm face.
        const pairs = Math.floor((w / 0.64) * p.hazardStripes);
        const z = projection + 0.042;
        for (const s of [-1, 1])
          for (let j = 0; j < pairs; j++) {
            const x = u + s * (w / 2 - j * 0.32);
            e.face(id, "fascia", "WarningStripe", "dark", [
              [x, h + 0.39, z],
              [x + s * 0.12, h + 0.39, z],
              [x, h + 0.53, z],
              [x - s * 0.12, h + 0.53, z],
            ]);
          }
      }
      for (const s of [-1, 1])
        e.line(
          id,
          s < 0 ? "kneeA" : "kneeB",
          "Corbel",
          "trim",
          [u + s * (w / 2 + 0.14), h - 0.39, 0.11],
          [u + s * (w / 2 + 0.14), h + 0.41, projection * 0.84],
          0.09,
        );
    }
  }
  for (const s of [-1, 1]) {
    const x = u + s * (w / 2 + 0.1),
      side = s < 0 ? "a" : "b";
    // A folded leaf occupies the first 1.35 m outside the jamb. Keep
    // its guard beyond the folded stack and off the flanks of a dock.
    if (p.bollards && a.kind === "gate" && !a.dock) {
      const n = p.gateSystem === "folding" ? 1.6 : 0.65;
      e.box(id, side + ".guard", "Bollard", "accent", [x, 0.49, n], [0.18, 0.98, 0.18], true);
      if (d.level < 2)
        for (const k of [0.58, 0.81])
          e.box(
            id,
            side + (k < 0.7 ? ".low" : ".high"),
            "WarningStripe",
            "dark",
            [x, k, n],
            [0.19, 0.105, 0.19],
          );
    }
    if (d.level === 2) continue;
    if (p.lighting > 0 && d.random(id + side + ".loss") >= p.abandonment) {
      e.box(id, side + ".signal", "EntranceLamp", "light", [x, h - 0.24, 0.15], [0.12, 0.29, 0.11]);
    }
    if (!p.hazardStripes || a.kind !== "gate") continue;
    const count = Math.ceil(6 * p.hazardStripes);
    for (let j = 0; j < count; j++) {
      const y = 0.18 + j * 0.235;
      e.face(id, side + ".stripe" + String(j), "WarningStripe", "accent", [
        [x - 0.085, y, 0.123],
        [x + 0.085, y + 0.092 * s, 0.123],
        [x + 0.085, y + 0.114 + 0.092 * s, 0.123],
        [x - 0.085, y + 0.114, 0.123],
      ]);
    }
  }
}

/** @param e - Shared elevation.
 * @param key - Stable bay address including the floor.
 * @param a - Access obligation in the wall partition.
 * @param head - Top of the requested clear rectangle, in absolute metres.
 * The bridge has a weather frame only. No leaf, bumper or cosmetic hood
 * can occupy its transfer volume or the primary grade entry. */
export function portal(e: Elevation, key: string, a: Access, head: number): void {
  const {
    d,
    id: wall,
    hall: { p },
  } = e;
  const { u, width: w } = a;
  const y = a.floor * p.storeyHeight,
    h = head - y;
  const id = key + ".entry";
  const link = a.kind === "link";
  d.group(id, a.kind === "gate" ? "LoadingGate" : "ExteriorDoor", e.at(u, y, 0), wall);
  for (const sign of [-1, 1]) {
    const x = u + sign * (w / 2 + 0.1);
    const name = sign < 0 ? "jambA" : "jambB";
    e.box(id, name, "DoorFrame", "dark", [x, y + h / 2, 0.055], [0.19, h, 0.132], true);
    if (!link && d.level < 2)
      e.box(
        id,
        name + ".guide",
        "GateTrack",
        "metal",
        [x + sign * 0.091, y + h / 2, 0.124],
        [0.016, h, 0.034],
      );
  }
  e.box(id, "header", "DoorFrame", "trim", [u, head + 0.09, 0.024], [w + 0.39, 0.18, 0.14], true);
  if (link) return;
  leaves(e, id, a, head);
  trim(e, id, a, head);
  if (a.dock) platform(e, id, a);
}
