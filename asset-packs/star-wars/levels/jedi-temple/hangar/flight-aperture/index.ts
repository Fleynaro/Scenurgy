import { galleryLightRig, type GalleryPracticalHead, type GalleryModel } from "@scenurgy/asset-sdk";
import { hangarFitting } from "../../study";
import type { Vec3 } from "@scenurgy/contracts";
import { controls, type Controls, type Detail, type Edits } from "../controls";
import { port } from "../plan";
import { key } from "../identity";
import { aft, down, fore, Jig, signs, up } from "../stock";

/** Lens datum belongs to the real light fitting rather than the wall bounds. */
function locator(c: Controls, side: number): Vec3 {
  const cut = 1 - c.flattening;
  return [
    side * ((c.width * c.opening) / 2 + c.rim + 1.12),
    (c.height * c.rise * cut) / (1 + cut),
    -0.8,
  ];
}

/** A clipped ellipse rather than a round portal painted on a wall.
 * Parameterise its two halves from the deck to the crown. Adjacent wall
 * courses use the same points as the reveal, including the Y=0 cut. */
function throat(w: Jig) {
  const { width, height, opening, flattening, rise, rim } = w.c;
  const half = width / 2,
    rx = half * opening,
    top = height * rise,
    cut = 1 - flattening;
  const bottom = -Math.asin(cut),
    steps = 36;
  for (const s of signs) {
    const id = s < 0 ? "left" : "right";
    const angle = (i: number) => bottom + ((Math.PI / 2 - bottom) * i) / steps;
    const edge = (i: number, z: number, trim = 0): Vec3 => [
      i === steps ? 0 : s * (rx + trim) * Math.cos(angle(i)),
      i === 0 ? 0 : ((top + trim) * (cut + Math.sin(angle(i)))) / (1 + cut),
      z,
    ];
    const outer = (i: number, z: number): Vec3 => [s * half, edge(i, z)[1], z];
    for (let i = 0; i < steps; i++) {
      // Cut the full wall thickness; there is deliberately no pane or solid
      // plane across the flight path. The crew socket belongs to the other end.
      for (const z of [0, -0.55]) {
        const n = z === 0 ? fore : aft;
        w.patch(
          id,
          "panel",
          "wall",
          n,
          edge(i, z),
          outer(i, z),
          outer(i + 1, z),
          edge(i + 1, z),
          true,
        );
        const f = z + n[2] * 0.025;
        w.patch(
          id + ".rim",
          "edge",
          "frame",
          n,
          edge(i, f),
          edge(i + 1, f),
          edge(i + 1, f, rim),
          edge(i, f, rim),
        );
        w.patch(
          id + ".band",
          "trim",
          "guide",
          n,
          edge(i, f + n[2] * 0.01, rim * 0.52),
          edge(i + 1, f + n[2] * 0.01, rim * 0.52),
          edge(i + 1, f + n[2] * 0.01, rim * 0.8),
          edge(i, f + n[2] * 0.01, rim * 0.8),
        );
        if (w.lod < 2 && i % 6 === 2)
          w.patch(
            id + ".pilot" + String(i),
            "indicator",
            "light",
            n,
            edge(i, f + n[2] * 0.02, rim * 0.17),
            edge(i + 1, f + n[2] * 0.02, rim * 0.17),
            edge(i + 1, f + n[2] * 0.02, rim * 0.28),
            edge(i, f + n[2] * 0.02, rim * 0.28),
          );
      }
      const mid = angle(i + 0.5);
      w.patch(
        id + ".reveal",
        "bezel",
        "steel",
        [-s * Math.cos(mid), -Math.sin(mid), 0],
        edge(i, 0),
        edge(i + 1, 0),
        edge(i + 1, -0.55),
        edge(i, -0.55),
        true,
      );
    }
    const [x, y] = locator(w.c, s);
    w.box(id + ".locator", "bezel", "shadow", [x, y, -0.67], [1.55, 1.45, 0.24]);
    w.ring(id + ".locator.light", "indicator", "light", [x, y, -0.8], 0.22, 0, aft);
    w.ring(id + ".locator.frame", "trim", "steel", [x, y, -0.81], 0.42, 0.32, aft);
  }
  // An optional sub-deck projects below the platform only on the exterior,
  // preserving the through cut and global Y=0 at the crew connection.
  if (w.c.apronDrop > 0) {
    const level = -w.c.apronDrop / 2;
    w.box("fascia", "panel", "frame", [0, level, -0.28], [width, w.c.apronDrop, 0.54], true);
    for (const s of signs) {
      const x = (s * (half + w.c.tongueWidth / 2)) / 2,
        span = half - w.c.tongueWidth / 2;
      w.box(
        s < 0 ? "fascia.left" : "fascia.right",
        "trim",
        "shadow",
        [x, level, -0.6],
        [span, w.c.apronDrop * 0.44, 0.1],
      );
    }
  }
  w.box(
    "lintel",
    "plate",
    "wall",
    [0, (top + height) / 2, -0.275],
    [width, height - top, 0.55],
    true,
  );
  w.box(
    "lintel.centre",
    "bezel",
    "shadow",
    [0, top + (height - top) * 0.62, -0.67],
    [6, (height - top) * 0.64, 0.25],
  );
  for (const s of signs)
    w.ring(
      "lintel.pilot" + (s < 0 ? "L" : "R"),
      "indicator",
      "light",
      [s * 0.42, top + (height - top) * 0.62, -0.8],
      0.125,
      0,
      aft,
    );
}

/** The external tongue is a single six-sided tread. Its two clipped
 * corners, underside and returns participate in collision, unlike paint. */
function tongue(w: Jig) {
  const { catwalk: L, tongueWidth: span } = w.c;
  const b = span / 2;
  const tread: Vec3[] = [
    [-b, 0, 0],
    [b, 0, 0],
    [b, 0, -L * 0.76],
    [b * 0.58, 0, -L],
    [-b * 0.58, 0, -L],
    [-b, 0, -L * 0.76],
  ];
  const base = (v: Vec3): Vec3 => [v[0], -0.55, v[2]];
  const centre: Vec3 = [0, 0, -L * 0.5];
  w.partAt("tongue", "tongue", centre);
  tread.forEach((v, i) => {
    const end = tread[(i + 1) % tread.length];
    if (!end) throw Error("Unclosed tongue");
    w.patch("tongue", "tongue", "deck", up, centre, v, end, undefined, true);
    w.patch("tongue", "tongue", "frame", down, base(centre), base(v), base(end), undefined, true);
    const n: Vec3 = [v[2] - end[2], 0, end[0] - v[0]];
    w.patch("tongue.skirt", "edge", "frame", n, v, end, base(end), base(v), true);
  });
  for (const s of signs) {
    const id = s < 0 ? "tongue.left" : "tongue.right";
    w.box(id, "track", "steel", [s * b * 0.41, 0.045, -L * 0.33], [0.19, 0.09, L * 0.66], true);
    w.box(
      id + ".guide",
      "stripe",
      "guide",
      [s * b * 0.83, 0.008, -L * 0.39],
      [0.084, 0.016, L * 0.73],
    );
  }
  for (let i = -1; i <= 1; i++)
    w.box(
      "tongue.beacon" + String(i + 1),
      "indicator",
      "light",
      [b * 0.33 * i, -0.265, -L - 0.03],
      [b * 0.245, 0.135, 0.06],
    );
}
/** Standalone wall cartridge. Rear face at local Z=0; −Z is outside.
 * The flight mouth is NOT a pedestrian Levels passage. */
export function buildTempleFlightAperture(lod: Detail = 0, edits: Edits = {}) {
  const c = controls({ ...edits, lod });
  const w = new Jig(c, lod, "flightGate");
  return w.make(() => {
    throat(w);
    tongue(w);
  }, [
    port("plug", "apertureSeat", [0, 0, 0], "front"),
    port("mouth", "flightMouth", [0, (c.height * c.rise) / 2, -0.55], "back"),
  ]);
}

/** Survey the actual retained lens faces, not casing or optical guide paint.
 * Two independent approach banks use the surveyed locator heads. Other
 * luminous surfaces are fed by those banks without adding dozens of lights. */
export async function buildTempleFlightApertureInspection(
  lod: Detail = 0,
  edits: Edits = {},
): Promise<GalleryModel> {
  const c = controls({ ...edits, lod });
  const native = await buildTempleFlightAperture(lod, edits);
  const stage = hangarFitting(edits);
  if (c.lamp === 0) return { meshes: native.meshes, facts: native.facts, stage };
  const emitters = native.meshes
    .filter((mesh) => mesh.material === key("finish.light"))
    .flatMap((mesh) => mesh.surfaces?.map(({ part }) => part) ?? []);
  const banks: readonly GalleryPracticalHead[] = signs.map((side) => {
    const id = side < 0 ? "left" : "right";
    const lens = id + ".locator.light";
    if (!emitters.includes(lens)) throw Error("Missing physical flight locator " + id);
    const [x, y, z] = locator(c, side);
    return {
      id,
      lens,
      label: side < 0 ? "Port approach lights" : "Starboard approach lights",
      linkedLenses: emitters.filter(
        (part) =>
          part !== lens &&
          (part.startsWith(id + ".") ||
            part === (side < 0 ? "lintel.pilotL" : "lintel.pilotR") ||
            (side < 0
              ? part === "tongue.beacon0" || part === "tongue.beacon1"
              : part === "tongue.beacon2")),
      ),
      at: [x, y, z - 0.08],
      color: c.lamp,
      range: 5,
      intensity: (c.gain || 0.45) * 2,
      emission: c.gain || 0.45,
      on: c.gain > 0,
    };
  });
  const rig = galleryLightRig(banks);
  return {
    meshes: native.meshes,
    facts: native.facts,
    stage: { ...stage, lights: rig.lights },
    lightControls: rig.lightControls,
  };
}
