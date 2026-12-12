import type { Car, Paint, V } from "../mesh";
import { boxVan } from "./van";
import { bin } from "./mineral";
import { vessel } from "./tank";
import { loadFlat, logRack } from "./platform";
import { intermodal } from "./intermodal";
import { autoRack } from "./autorack";
import { sides, flank } from "./stock";

/** @param t - Admitted wagon. @param finish - Top and edge finish.
 * @param pockets - Number of open stake sockets along each side.
 * @returns The loading plane in unscaled car metres. All wagons have the
 * same 80 mm floor cassette, so switching bodies never changes the mount. */
function deck(t: Car, finish: Paint, pockets: number) {
  const { width, length, deck: y } = t.d,
    at: V = [0, y + 0.04, 0],
    size: V = [width, 0.08, length];
  t.add("body.floor", "Deck", at, [finish], (m) => {
    m.box(finish, at, size);
  });
  t.proxy("body.floor", at, size);
  if (finish === "wood") {
    // Nine individually hit-testable strips evoking board joints. A slight
    // proud inlay shows the seams without changing the nominal contact plane.
    for (let i = 1; i <= 9; i++)
      t.box(
        "body.floor.joint" + String(i),
        "FloorStrip",
        "bark",
        [(i / 10 - 0.5) * width, y + 0.08, 0],
        [0.011, 0.004, length - 0.04],
        0,
      );
  }
  for (const s of sides) {
    for (let i = 0; i < pockets; i++) {
      // Place sockets half a pitch from the ends to clear the corner posts.
      const z = ((i + 0.5) / pockets - 0.5) * length,
        x = s * (width / 2 - 0.04);
      t.add(
        "body.floor." + flank(s) + String(i),
        "Pocket",
        [x, y + 0.062, z],
        ["gear", "void"],
        (m) => {
          m.box("gear", [x, y + 0.064, z], [0.078, 0.064, 0.177]);
          if (m.level === 0) m.box("void", [x, y + 0.096, z], [0.041, 0.004, 0.104]);
        },
        1,
      );
    }
  }
  return y + 0.08;
}

/** Install one body on the common underframe. The root carries the interface
 * at the centre of the loading deck. All geometry below it uses the same
 * right-handed car frame (+Z front, +Y up) for every level. The caller owns
 * placement and scale, chassis, running gear, adjacent cars and couplers.
 * @param t - Worker-local plan for a freight role. No buffers are built here.
 * @throws If a passenger or traction assignment reaches this entry point. */
export function freight(t: Car) {
  const { kind, deck: y } = t.d,
    at: V = [0, y, 0],
    { p } = t;
  t.add("body", "FreightBody", at, [], () => {}, -1);
  t.port("body", "mount", at);
  const platform =
    kind === "flatbed" || kind === "log" || kind === "container" || kind === "autorack";
  const floor = deck(
    t,
    platform ? p.deckFinish : kind === "boxcar" ? "wood" : "frame",
    platform ? p.deckPockets : 0,
  );
  switch (kind) {
    case "boxcar":
    case "reefer":
      boxVan(t, floor);
      return;
    case "gondola":
    case "hopper":
      bin(t, floor);
      return;
    case "tank":
      vessel(t, floor);
      return;
    case "flatbed":
      loadFlat(t, floor);
      return;
    case "log":
      logRack(t, floor);
      return;
    case "container":
      intermodal(t, floor);
      return;
    case "autorack":
      autoRack(t, floor);
      return;
    default:
      throw Error("Expected a freight wagon");
  }
}
