import { passage, junction, type Detail } from "./controls";
import { card } from "./gallery";
import { shell, web, oculus, observation, keypad, bulkhead, face } from "./shell";
import { Stock, overhead, Plane, skin } from "./stock";
export { venatorPassageSymbols } from "./identity";
export { passage, junction, type Detail } from "./controls";
export type PassageEdits = Partial<typeof passage.defaults>;
export type JunctionEdits = Partial<typeof junction.defaults>;

/** Straight, double-ended pressure passage in metres. Subdivide once, then
 * reuse those same stations for the deck, wall panels, glazing and ribs. */
export async function buildVenatorPassage(lod: Detail = 0, edits: PassageEdits = {}) {
  const c = passage.read(lod, edits),
    w = new Stock(c, lod);
  const run = c.length - 2 * skin,
    count = Math.max(1, Math.round(run / c.pitch)),
    step = run / count;
  return w.finishBay(() => {
    shell(w, c.tracks);
    bulkhead(w, "aft", true);
    bulkhead(w, "fore", true);
    for (let i = 0; i < count; i++) {
      const id = "baypanel." + String(i),
        z = (i + 0.5 - count / 2) * step;
      for (const wall of ["port", "starboard"] as const) {
        const panel = face(w, wall),
          p = panel.move((wall === "port" ? -1 : 1) * z, 0);
        const q = id + "." + wall;
        if (wall === "port" ? c.portGlass : c.starboardGlass) observation(w, p, q, step, c.sill);
        else {
          const f = p.move(0, c.height / 2, skin);
          w.pad(p.move(0, c.height / 2), q, "wall", "skin", step, c.height, skin, 0, true);
          if (lod !== 2) {
            w.pad(
              f,
              q + ".liner",
              "panel",
              "trim",
              step - 0.46,
              c.height - 0.48,
              0.029,
              c.chamfer * 0.49,
            );
            w.pad(
              f.move(0, 0, 0.029),
              q + ".liner.inner",
              "panel",
              "skin",
              step - 0.54,
              c.height - 0.58,
              0.012,
              c.chamfer * 0.44,
            );
            w.pad(
              p.move(0, 0.19, skin + 0.044),
              q + ".kick",
              "rail",
              "trim",
              step - 0.4,
              0.19,
              0.035,
            );
            // A projecting utility raceway, not an ambient-darkening gradient.
            const race = p.move(0, c.height - 0.47, skin + 0.041);
            w.pad(race, q + ".duct", "rail", "panel", step - 0.42, 0.4, 0.076, 0.05);
            if (!lod)
              for (let j = 0; j < 3; j++) {
                const vent = race.move((j - 1) * (step - 0.74) * 0.315, 0, 0.077);
                w.pad(
                  vent,
                  q + ".duct.grille." + String(j),
                  "blade",
                  "trim",
                  (step - 0.74) * 0.3,
                  0.275,
                  0.019,
                  0.05,
                );
                for (let k = 0; k < 3; k++)
                  w.pad(
                    vent.move(0, (k - 1) * 0.063, 0.097),
                    q + ".duct.vane." + String(j) + "." + String(k),
                    "blade",
                    "steel",
                    (step - 0.74) * 0.21,
                    0.016,
                  );
              }
          }
          if (c.frequency > 0 && i % c.frequency === 0)
            keypad(w, p.move(step * 0.23, 1.3, skin + 0.042), q + ".status");
          else
            for (let j = 0; j < 3; j++) {
              const long = j % 2 === 0;
              w.pad(
                f.move((j - 1) * 0.3, long ? 0.11 : -0.19, 0.046),
                q + ".bar." + String(j),
                "diffuser",
                "lens",
                0.135,
                long ? 0.96 : 0.52,
                0.012,
                lod ? 0 : 0.061,
              );
            }
        }
      }
      if (i)
        web(
          w,
          new Plane([0, 0, z - step * 0.5]),
          id + ".web",
          c.width - 2 * skin,
          c.height,
          0.3,
          c.rail,
          c.chamfer,
        );
      w.lid = true;
      const p = overhead([0, c.height, z]);
      // Half a metre margin prevents lenses from touching at short pitches.
      if (c.vaults) oculus(w, p, id + ".overhead", Math.min(c.iris, (step - 0.5) / 2));
      else {
        w.pad(p, id + ".tray", "lamp", "trim", 1.28, step - 0.38, 0.07, 0.16);
        w.pad(p.move(0, 0, 0.07), id + ".bar", "diffuser", "lens", 0.94, step - 0.69, 0.012, 0.12);
      }
      w.lid = false;
    }
  });
}
/** The same cell can turn left, right, split or cross. Its outside span is
 * subtracted when fitting adjoining runs, so corners never overlap a sweep. */
export async function buildVenatorJunction(lod: Detail = 0, edits: JunctionEdits = {}) {
  const c = junction.read(lod, edits),
    w = new Stock(c, lod);
  const faces = ["fore", "aft", "port", "starboard"] as const;
  if (faces.filter((id) => c[id]).length < 2)
    throw RangeError("A junction needs two or more open routes");
  return w.finishBay(() => {
    shell(w, 0);
    for (const f of faces) bulkhead(w, f, c[f]);
    w.lid = true;
    oculus(w, overhead([0, c.height, 0]), "junction.light", c.iris * 1.4);
    w.lid = false;
  });
}
export const venatorPassageCards = [
  card(
    "passage",
    "Crew Passage",
    "Ribbed passage with optional observation bays and flush pressure interfaces.",
    new URL("./passage.jpg", import.meta.url).href,
    passage,
    buildVenatorPassage,
    [
      ["Pressure gallery", "Grey lining, circular overheads and low return lights.", {}],
      [
        "Observation route",
        "Continuous port windows beside the command tower.",
        { portGlass: true, vaults: false, length: 22 },
      ],
      [
        "Service spine",
        "Narrower transfer run with repeating status banks.",
        { width: 5.2, pitch: 3.5, frequency: 1, enamel: 0xb9a793, tracks: 3 },
      ],
    ],
  ),
  card(
    "junction",
    "Deck Junction",
    "Independent fore, aft, port and starboard pressure openings.",
    new URL("./junction.jpg", import.meta.url).href,
    junction,
    buildVenatorJunction,
    [
      ["Cross passage", "Four real exits under an annular light.", {}],
      [
        "Quarter turn",
        "Starboard heading leaves from the aft entry.",
        { fore: false, port: false },
      ],
      [
        "Branch",
        "Sealed port hatch and three-way transfer.",
        { port: false, width: 8, iris: 1.23 },
      ],
    ],
  ),
];
