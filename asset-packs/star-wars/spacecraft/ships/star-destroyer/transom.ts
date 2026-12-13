import type { Vec3 } from "@scenurgy/contracts";
import { aft, down, up } from "../cruiser/mesh";
import { sample } from "../../shared/paint";
import type { ImperialMesh } from "./mesh";
import { stern, beam, skin } from "./layout";

/** @param m - Stern job. @param seed - Hydraulic fitting variation.
 * A projecting double lip frames a recessed engine room. The long central
 * segment ends before the nozzle lips, preserving the ship's measured length.
 */
export function transom(m: ImperialMesh, seed: number) {
  for (const side of [-1, 1]) {
    m.use(side < 0 ? "portButtress" : "starboardButtress");
    const w = beam(stern);
    for (const sign of [-1, 1]) {
      // Cant the rim forward near each wingtip. Its outboard depth is 12 m,
      // against 44 m at the keel, as seen in the low rear photograph.
      const edge = (x: number, d: number, thickness = 0): Vec3 => [
        side * x,
        sign * (skin(x, stern) - thickness),
        stern - d * (44 - (32 * x) / w),
      ];
      const normal = sign === 1 ? up : down;
      const outside = edge(w, 1);
      m.face("plate", normal, edge(0, 0), edge(w, 0), outside, edge(0, 1));
      m.face("ash", aft, edge(0, 1), outside, edge(w, 1, 4), edge(0, 1, 4));
      m.face(
        "slate",
        sign === 1 ? down : up,
        edge(0, 1, 4),
        edge(w, 1, 4),
        edge(w, 0, 4),
        edge(0, 0, 4),
      );
      m.face("pearl", [side, 0, 0], edge(w, 0), edge(w, 1), edge(w, 1, 4), edge(w, 0, 4));
      // The shallow bays outboard of the three primary engines contain
      // triangular buttresses and a receding stack of armoured bulkheads.
      for (const x of [263, 352, 412]) {
        const y = sign * (skin(x, stern) - 4);
        m.face("pearl", [side, 0, 0], [side * x, 0, stern], [side * x, y, stern], edge(x, 1, 4));
        m.face("ash", [-side, 0, 0], [side * x, 0, stern], [side * x, y, stern], edge(x, 1, 4));
        m.block("ash", [side * x, y / 2, stern - 4], [4, Math.abs(y), 8]);
      }
      if (m.level === 2) continue;
      // Place the small fittings in bands outside the circular nacelle
      // envelopes. Z relief is limited by the short wingtip projection.
      // Concentrate high-detail fabrication on the command bar and the
      // trench. The inspection stern still keeps 28 boxes per quadrant.
      for (let i = 0; i < (m.level === 0 ? (m.refit ? 28 : 50) : 17); i++) {
        const r = (k: number) => sample(seed, 4100000 + i * 12 + k + (sign < 0 ? 2000 : 0));
        const x = 265 + r(0) * 172;
        const y = (skin(x, stern) - 10) * r(1);
        m.block(
          r(2) < 0.45 ? "slate" : "ash",
          [side * x, sign * y, stern - 3],
          [3 + r(3) * 9, 2 + r(4) * 4, 6 + 9 * r(5)],
        );
      }
    }
    m.use("transom");
    // Tie the circular sockets into the transom with ribs in the empty
    // corridors between the main and auxiliary banks.
    for (const x of [60, 145]) {
      const h = skin(x, stern) - 10;
      m.block("slate", [side * x, 0, stern - 7], [9, 2 * h, 14]);
      if (m.level === 2) continue;
      for (let i = -4; i <= 4; i++) {
        m.block("ash", [side * x, (h * i) / 5, stern - 16], [12, 5, 6]);
        m.block("dark", [side * x, (h * i) / 5, stern - 20], [7, 2, 2]);
      }
    }
  }
}
