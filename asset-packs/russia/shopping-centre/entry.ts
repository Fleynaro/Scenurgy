import type { MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import { Elevation } from "../elevation";
import type { ShoppingCentre as P } from "./parameters";
import { glass, panel, type Patch } from "./facade";

/** Sliding pair behind a fixed sidelight on each side. The travelling and
 * stationary planes are offset by 12 cm, including the pull rails. The two
 * sides share one normalized output but retain their own semantic stock. */
export function portal(a: Patch) {
  const { e, p, id, parent, x, w, y, h, detail } = a,
    { d } = e;
  const z = -p.reveal,
    door = Math.min(w * 0.455, p.doorWidth),
    leaf = door / 2,
    side = (w - door) / 2;
  const dh = p.doorHeight;
  d.group(id, "Entrance", e.at(x, y, z), parent);
  // The overhead track has space for the telescoping leaves and a compact
  // sensor; the fitted head never displaces the storey above it.
  const lintel = dh + 0.19;
  const closed = new Elevation(d, 0, e.at(x, 0, z)[2]);
  panel(
    { ...a, e: closed, id: id + ".header", parent: id, y: y + (h + lintel) / 2, h: h - lintel },
    "dark",
  );
  e.box(id, id + ".track", "DoorLintel", "metal", x, y + dh + 0.095, z + 0.11, w, 0.19, 0.39);
  for (const s of [-1, 1]) {
    const u = x + (s * (w - 0.09)) / 2;
    e.box(
      id,
      id + ".return" + String(s + 2),
      "DoorJamb",
      "trim",
      u,
      y + h / 2,
      (z - 0.29) / 2,
      0.09,
      h,
      p.reveal + 0.29,
    );
  }
  const outputs: MechanismOutput[] = [];
  for (const s of [-1, 1]) {
    const key = id + (s < 0 ? ".left" : ".right");
    // Static schedules contain the parked leaves. Interactive schedules
    // retain both endpoints and start at the corresponding open state.
    const u = x + s * leaf * (p.interior ? 1.5 : 0.5);
    // Side panes occupy a separate layer; use a physical, unprojected chart.
    const face = new Elevation(d, 0, e.at(x, 0, z - Math.max(0.11, p.drumRibs - 0.14))[2]);
    glass(
      {
        ...a,
        parent: id,
        e: face,
        id: key + ".side",
        x: x + (s * (door + side)) / 2,
        y: y + dh / 2,
        w: side,
        h: dh,
      },
      true,
    );
    const from = d.shapes.length;
    e.box(
      id,
      key,
      "EntranceDoor",
      "tile",
      u,
      y + dh / 2,
      z + 0.24,
      leaf - 0.012,
      dh - 0.035,
      0.032,
    );
    for (const pside of [-1, 1]) {
      const n = String(pside + 2);
      e.box(
        key,
        key + ".rail" + n,
        "DoorRail",
        "trim",
        u + pside * (leaf / 2 - 0.032),
        y + dh / 2,
        z + 0.246,
        0.061,
        dh - 0.022,
        0.083,
      );
      e.box(
        key,
        key + ".cap" + n,
        "DoorRail",
        "trim",
        u,
        y + dh / 2 + pside * (dh / 2 - 0.062),
        z + 0.246,
        leaf - 0.072,
        0.099,
        0.086,
      );
    }
    if (d.level < 2)
      e.box(
        key,
        key + ".band",
        "SafetyStripe",
        "rail",
        u,
        y + 1.27,
        z + 0.257,
        leaf - 0.09,
        0.092,
        0.006,
      );
    if (detail >= 2 && d.level === 0)
      e.box(
        key,
        key + ".guide",
        "DoorGuide",
        "metal",
        u,
        y + 0.088,
        z + 0.293,
        leaf - 0.15,
        0.033,
        0.028,
      );
    if (d.interactive)
      for (let i = from; i < d.shapes.length; i++) {
        const shape = d.shapes[i];
        if (shape)
          outputs.push({
            kind: "translate",
            part: shape.id,
            delta: [(p.interior ? -1 : 1) * s * leaf, 0, 0],
          });
      }
  }
  if (d.level === 0 && detail > 0)
    e.box(
      id,
      id + ".sensor",
      "DoorSensor",
      "dark",
      x,
      y + dh + 0.088,
      z + 0.25,
      0.22,
      0.081,
      0.085,
    );
  if (d.interactive)
    d.galleryControls.push({
      path: [parent, id],
      id: p.interior ? "close" : "open",
      label: (p.interior ? "Close entrance " : "Entrance ") + id.slice(id.lastIndexOf(".") + 1),
      durationTicks: 43,
      initial: 0,
      outputs,
    });
}

/** Shade and light only the straight entry chord. Blade count depends on
 * stock pitch; hardware and diffuse source strips are not painted glows. */
export function shelter(e: Elevation, p: P, parent: string, x: number, w: number, detail: number) {
  if (!p.canopy) return;
  const y = p.plinth + p.doorHeight + 0.35,
    id = parent + ".canopy";
  const depth = p.canopy + p.reveal;
  const fall = Math.min(p.canopyFall, p.base - p.doorHeight - 0.4);
  e.box(parent, id, "Canopy", "dark", x, y + fall / 2, p.canopy - depth / 2, w, fall, depth);
  e.box(
    id,
    id + ".edge",
    "CanopyTrim",
    "beam",
    x,
    y + fall / 2,
    p.canopy + 0.036,
    w,
    fall * 0.88,
    0.08,
  );
  if (e.d.level === 2) return;
  const n = Math.min(35, Math.max(2, Math.floor(w / p.finPitch)));
  for (let i = 0; i < n; i++) {
    const u = x + w * ((i + 0.5) / n - 0.5);
    if (e.d.random(id + ".lamp" + String(i)) >= p.neglect)
      e.box(
        id,
        id + ".lit" + String(i),
        "CanopyLight",
        "floor",
        u,
        y - 0.016,
        p.canopy * 0.53,
        Math.min(0.27, (w / n) * 0.47),
        0.034,
        Math.min(0.34, p.canopy * 0.77),
      );
    if (e.d.level === 0 && detail >= 2)
      e.box(
        id,
        id + ".blade" + String(i),
        "CanopyBlade",
        "metal",
        u - (w / n) * 0.4,
        y - 0.044,
        p.canopy - depth / 2,
        0.049,
        0.09,
        depth,
      );
  }
}

/** Service bays are scaled to the available facade and open onto an
 * actual recessed loading pocket in front of the closed warehouse core.
 * Shutter compression is a compact approximation of winding at the head. */
export function delivery(e: Elevation, p: P, parent: string, x: number, w: number, detail: number) {
  const { d } = e;
  const n = Math.min(p.docks, Math.floor(w / 4.2));
  if (!n) return;
  const step = Math.min(6.5, w / n),
    h = Math.min(3.5, p.base - 0.79);
  for (let i = 0; i < n; i++) {
    const id = parent + ".dock" + String(i + 1),
      u = x + (i - (n - 1) / 2) * step,
      deck = 0.61;
    const width = Math.min(3.65, step - 0.49),
      t = p.dockDepth;
    d.group(id, "LoadingBay", e.at(u, deck), parent);
    e.box(
      id,
      id + ".deck",
      "Deck",
      "stone",
      u,
      deck / 2,
      t / 2 - 0.04,
      width + 0.39,
      deck,
      t + 0.08,
      true,
    );
    e.box(id, id + ".hood", "Canopy", "metal", u, deck + h + 0.15, 0.4, width + 0.39, 0.3, 1.12);
    for (const side of [-1, 1])
      e.box(
        id,
        id + ".post" + String(side + 2),
        "DoorJamb",
        "dark",
        u + (side * (width + 0.14)) / 2,
        deck + h / 2,
        0.19,
        0.23,
        h,
        0.51,
      );
    const door = id + ".roll";
    e.box(id, door, "RollShutter", "metal", u, deck + h / 2, 0.32, width, h, 0.064);
    if (d.level === 0 && detail > 0)
      for (let k = 1; k <= 12; k++)
        e.box(id, door, "RollShutter", "metal", u, deck + (h * k) / 13, 0.358, width, 0.034, 0.024);
    if (d.interactive)
      d.galleryControls.push({
        path: [parent, id],
        id: "open",
        label: "Loading bay " + String(i + 1),
        durationTicks: 110,
        initial: 0,
        outputs: [
          {
            kind: "axialScale",
            part: door,
            axis: [0, 1, 0],
            anchor: e.at(u, deck + h, 0.32),
            initialScale: 1,
            finalScale: 0.08,
          },
        ],
      });
  }
}
