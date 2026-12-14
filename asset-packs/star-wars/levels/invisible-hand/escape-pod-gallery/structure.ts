import type { Vec2 } from "@scenurgy/contracts";
import { Plane, across, along, up, down, type Stock } from "./stock";
import { sides } from "./plan";
import { station } from "./station";
import { endFrame } from "./thresholds";

/** @param w - Installed writer. @param r - Midpoint of longitudinal slab.
 * @param length - Range covered. Slabs meet exactly, including the much
 * shorter landings before the first and after the last repeating station. */
function deck(w: Stock, r: number, length: number, name: string, landing: boolean) {
  const { c, walk, apron, half } = w.p;
  const id = "escape.deck." + name;
  const aisle = new Plane(w, [0, 0, r], across, along, up);
  aisle.rect(id, "deck", "ink", 0, 0, 2 * walk, length, 0, undefined, true);
  const count = landing ? 1 : c.planks,
    pitch = length / count;
  const gap = w.lod === 2 ? 0.012 : 0.024;
  for (let j = 0; j < count; j++) {
    const key = id + ".plank." + String(j),
      y = (j + 0.5) * pitch - length / 2;
    aisle.rect(key, "plank", "floor", 0, y, 2 * walk - 0.078, pitch - gap, 0.004);
    if (w.lod < 2) {
      aisle.rect(
        key + ".joint",
        "joint",
        "steel",
        0,
        y - pitch / 2 + 0.023,
        2 * walk - 0.094,
        0.014,
        0.006,
      );
      if (w.lod === 0)
        for (const side of sides) {
          const x = side * (walk - 0.081);
          aisle.rect(
            key + ".edge" + String(side),
            "rail",
            "tread",
            x,
            y,
            0.059,
            pitch - 0.03,
            0.005,
          );
        }
    }
  }
  for (const side of sides) {
    const q = id + (side < 0 ? ".port" : ".starboard");
    const reach = apron - walk,
      span = Math.hypot(reach, c.lift);
    const ramp = new Plane(
      w,
      [side * walk, 0, r],
      along,
      [(side * reach) / span, c.lift / span, 0],
      [(-side * c.lift) / span, reach / span, 0],
    );
    // The inclined strip terminates at the raised heel; no stepped centre
    // seam and no horizontal invisible proxy underneath the upper landing.
    ramp.rect(q, "deck", "wall", 0, span / 2, length, span, 0, undefined, true);
    const heel = new Plane(w, [side * apron, c.lift, r], along, [side, 0, 0], up);
    heel.rect(
      q + ".landing",
      "deck",
      "frame",
      0,
      (half - apron) / 2,
      length,
      half - apron,
      0,
      undefined,
      true,
    );
    aisle.rect(q + ".edge", "rail", "steel", side * (walk - 0.024), 0, 0.037, length, 0.009);
    if (landing) continue;
    const g = length * 0.27;
    ramp.rect(q + ".grate", "grate", "iron", 0, span / 2, 2 * g, span - 0.075, 0.004);
    if (w.lod < 2)
      for (let i = 0; i < c.grating; i++) {
        const u = ((i + 0.5) / c.grating - 0.5) * 1.93 * g;
        ramp.rect(
          q + ".blade." + String(i),
          "louvre",
          "frame",
          u,
          span / 2,
          (0.79 * g) / c.grating,
          span - 0.1,
          0.006,
        );
      }
    for (const d of sides) {
      const panel = q + ".plate" + String(d),
        x = length * 0.369 * d;
      ramp.rect(panel, "inset", "tread", x, span / 2, length * 0.16, span - 0.074, 0.006);
      if (w.lod === 0)
        ramp.rect(
          panel + ".inlay",
          "inset",
          "wall",
          x,
          span / 2,
          length * 0.12,
          span - 0.13,
          0.009,
        );
      for (let i = 0; i < c.marks; i++) {
        const u = (i - (c.marks - 1) / 2) * 0.159;
        ramp.rect(
          q + ".tick" + String(d) + "." + String(i),
          "guide",
          "stripe",
          u,
          span / 2 + d * (span / 2 - 0.153),
          0.097,
          0.22,
          0.009,
        );
      }
    }
  }
}

/** @param w - Shared absolute frame. @param r - Range of the repeated
 * transverse web. @param n - Deterministic repeat number. The web has a
 * profiled inner arris rather than sealing the navigable width. */
function rib(w: Stock, r: number, n: number) {
  const { c, half, shoulder, crown } = w.p;
  const id = "escape.roof.arch." + String(n),
    z = c.rib / 2,
    h = c.height;
  const head = new Plane(w, [0, 0, r], across, up, along);
  const tail = new Plane(w, [0, 0, r], across, up, [0, 0, -1]);
  // Matching reverse fascia is essential for a view back at the bridge.
  const band = (name: string, contour: Vec2[]) => {
    head.plate(name, "arch", "frame", contour, z, -z, true);
    tail.plate(name, "arch", "frame", contour, z, undefined, true);
  };
  // A parabolic soffit leaves the centre high. Stop the haunch at the
  // specified clear height, even on a short roof above a tall square seam.
  // The continuous lower edge has no interior return faces along segments.
  const underside = (x: number) =>
    h - Math.min(h - c.mouthHeight - 0.025, 0.155 + 0.37 * (x / crown) ** 2);
  const pieces = 10;
  for (let k = 0; k < pieces; k++) {
    const x = crown * ((2 * k) / pieces - 1),
      y = crown * ((2 * (k + 1)) / pieces - 1);
    const arc: Vec2[] = [
      [x, h],
      [y, h],
      [y, underside(y)],
      [x, underside(x)],
    ];
    head.plate(id, "arch", "frame", arc, z, undefined, true);
    tail.plate(id, "arch", "frame", arc, z, undefined, true);
    w.patch(
      id,
      "arch",
      "frame",
      down,
      head.at(x, underside(x), z),
      head.at(y, underside(y), z),
      head.at(y, underside(y), -z),
      head.at(x, underside(x), -z),
      true,
    );
    if (w.lod === 0)
      for (const face of [head, tail]) {
        face.plate(
          id + ".spine",
          "joint",
          "steel",
          [
            [x, underside(x) + 0.012],
            [y, underside(y) + 0.012],
            [y, underside(y) + 0.029],
            [x, underside(x) + 0.029],
          ],
          z + 0.003,
        );
      }
  }
  for (const side of sides) {
    const q = (side < 0 ? "escape.port-" : "escape.starboard-") + "frame." + String(n);
    const x = side * half;
    const thick = Math.min(0.52, c.pitch * 0.16);
    // The tapered feet rise from the actual local deck. The two
    // flanges flare above the nearest hatch rather than through it.
    band(q, [
      [x, c.lift],
      [x, shoulder],
      [x - side * thick, shoulder - 0.2],
      [x - side * 0.29, c.lift + 0.51],
      [x - side * 0.65, c.lift],
    ]);
    band(id + ".bevel" + String(side), [
      [x, shoulder],
      [side * crown, h],
      [side * crown, underside(crown)],
      [x - side * thick, shoulder - 0.2],
    ]);
    const liner = new Plane(w, [x, c.lift, r], along, up, [-side, 0, 0]);
    if (w.lod < 2) liner.rect(q + ".foot", "brace", "iron", 0, 0.27, 0.26, 0.54, 0.426, 0.15);
    if (w.lod === 0) liner.rect(q + ".joint", "joint", "steel", 0, 0.43, 0.29, 0.06, 0.44, 0.18);
  }
}

/** @param r - Centre of bay in metres. @param span - Longitudinal coverage.
 * The chamfer and deckhead are separate sheets so they can be peeled
 * away without filtering the permanent body, apertures or mount frames. */
function roof(w: Stock, r: number, span: number, name: string, landing: boolean) {
  const { c, half, shoulder, crown } = w.p,
    id = "escape.roof." + name;
  const top = new Plane(w, [0, c.height, r], across, along, down);
  top.rect(id, "soffit", "frame", 0, 0, 2 * crown, span, 0, undefined, true);
  const cap = new Plane(w, [0, c.height + 0.07, r], across, along, up);
  cap.rect(id, "soffit", "iron", 0, 0, 2 * crown, span);
  const slope = half - crown,
    rise = c.height - shoulder,
    length = Math.hypot(slope, rise);
  for (const side of sides) {
    const x = side * half,
      p = id + ".side" + String(side);
    const panel = new Plane(
      w,
      [x, shoulder, r],
      along,
      [(-side * slope) / length, rise / length, 0],
      [(-side * rise) / length, -slope / length, 0],
    );
    panel.rect(p, "soffit", "wall", 0, length / 2, span, length, 0, undefined, true);
    if (landing) {
      const id = (side < 0 ? "escape.port-" : "escape.starboard-") + name;
      const end = new Plane(w, [x, c.lift, r], along, up, [-side, 0, 0]);
      end.rect(
        id,
        "lining",
        "frame",
        0,
        (shoulder - c.lift) / 2,
        span,
        shoulder - c.lift,
        0,
        undefined,
        true,
      );
      if (w.lod !== 2)
        for (let i = 0; i < 7; i++)
          end.rect(
            id + ".vent." + String(i),
            "louvre",
            "iron",
            ((i - 3) * span) / 9,
            (shoulder - c.lift) / 2,
            0.047,
            shoulder - c.lift - 0.27,
            0.019,
          );
      continue;
    }
    const bayIndex = Math.round((r - c.margin) / c.pitch - 0.5);
    const lit = bayIndex % c.lampPeriod === 0;
    const width = crown * c.panelSpan,
      x0 = side * (width / 2 + 0.119);
    if (lit) {
      top.rect(
        p + ".housing",
        "bezel",
        "iron",
        x0,
        0,
        width + 0.166,
        span * c.panelReach + 0.13,
        0.079,
        0,
      );
      top.rect(p + ".lamp", "lamp", "ice", x0, 0, width, span * c.panelReach, 0.09);
      if (w.lod === 0)
        for (const d of sides) {
          top.rect(
            p + ".edge" + String(d),
            "rim",
            "steel",
            x0 + d * (width / 2 + 0.035),
            0,
            0.034,
            span * c.panelReach,
            0.098,
            0.079,
          );
        }
    }
    panel.rect(p + ".well", "inset", "iron", 0, length * 0.52, span * 0.79, length * 0.86, 0.013);
    if (w.lod !== 2) {
      panel.rect(
        p + ".plate",
        "lining",
        "frame",
        0,
        length * 0.53,
        span * 0.7,
        length * 0.77,
        0.021,
      );
      for (const s of sides) {
        const u = s * span * 0.36;
        panel.rect(
          p + ".rib" + String(s),
          "beam",
          "steel",
          u,
          length * 0.5,
          0.084,
          length * 0.91,
          0.098,
          0.016,
        );
      }
      if (w.lod === 0) {
        // A separate recessed longitudinal maintenance rail stays dark.
        panel.rect(p + ".lightwell", "inset", "iron", 0, length * 0.828, span * 0.44, 0.051, 0.027);
      }
    }
  }
  if (!landing && Math.round((r - c.margin) / c.pitch - 0.5) % c.lampPeriod !== 0) {
    top.rect(id + ".duct", "beam", "iron", 0, 0, crown * 0.72, span - 0.16, 0.082, 0);
    if (w.lod !== 2)
      for (const s of sides)
        top.rect(
          id + ".pipe" + String(s),
          "rail",
          "tread",
          s * crown * 0.28,
          0,
          0.108,
          span - 0.16,
          0.142,
          0.082,
        );
    if (w.lod === 0)
      for (let i = 0; i < 7; i++)
        top.rect(
          id + ".filter." + String(i),
          "louvre",
          "ink",
          0,
          (i - 3) * span * 0.094,
          crown * 0.41,
          0.079,
          0.092,
        );
  }
}

/** @returns One continuous sequence. Joints are emitted exactly once,
 * not once per adjacent bay, so independent station counts never z-fight. */
export function structure(w: Stock) {
  const { c, length, stations } = w.p;
  for (const seat of stations) station(w, seat);
  for (const end of sides) {
    const r = end < 0 ? c.margin / 2 : length - c.margin / 2,
      name = end < 0 ? "fore" : "aft";
    deck(w, r, c.margin, name, true);
    roof(w, r, c.margin, name, true);
    endFrame(w, end);
  }
  for (let i = 0; i < c.bays; i++) {
    const r = c.margin + (i + 0.5) * c.pitch;
    const name = "bay." + String(i);
    deck(w, r, c.pitch, name, false);
    roof(w, r, c.pitch, name, false);
  }
  for (let i = 0; i <= c.bays; i++) rib(w, c.margin + i * c.pitch, i);
}
