import { describe, expect, it } from "vitest";
import { FinishFrame } from "../../apps/client/rendering/finish-frame";

/** @param f - Current frame. @returns Phases in complete turns, including
 * the wave argument (radians) and the sediment periodicity (one layer). */
function turns(f: FinishFrame): number[] {
  const lattice = [f.earth, f.wood, f.grain, f.vein].flatMap((p) => p.asArray());
  lattice.push(f.water.x, f.water.y);
  return [...lattice.map((n) => n / 2048), f.water.z / (2 * Math.PI), f.layer];
}

describe("surface projection in signed lattice space", () => {
  it("commutes with 256 independent signed handoffs including decimal pitch", () => {
    const a = new FinishFrame(),
      move = new FinishFrame(),
      b = new FinishFrame();
    for (let i = 0; i < 256; i++) {
      const pitch = [1, 1.371, 3.25, 4.3, 8.75][i % 5] ?? 1;
      const sign = i % 2 === 0 ? -1 : 1;
      const x = sign * (2 ** 31 - 4 - 31 * i) * pitch * 8;
      const z = -sign * (3900003 + 1021 * i) * pitch * 8;
      const dx = ((i % 3) - 1) * pitch * 8;
      const dz = ((i % 7) - 3) * pitch * 8;
      a.move([x, z]);
      b.move([x + dx, z + dz]);
      move.move([dx, dz]);
      const first = turns(a),
        second = turns(b),
        shift = turns(move);
      for (const [i, end] of second.entries()) {
        // No raw world coordinates should reach a GPU float. Compare modulo
        // a complete turn, allowing for cancellation at a 10^11 m origin.
        const delta = end - Number(first[i]) - Number(shift[i]);
        if (!(Math.abs(end) <= 1 && Math.abs(delta - Math.round(delta)) < 0.00005))
          throw Error("Unbounded or unstable material phase");
      }
    }
  });

  it("returns to the original survey without resetting another viewport", () => {
    const a = new FinishFrame(),
      b = new FinishFrame();
    const survey = turns(a);
    a.move([0.71, -31.08]);
    b.move([-4631, 3921]);
    const elsewhere = turns(b);
    expect(turns(a)).not.toEqual(survey);
    a.move();
    expect(turns(a)).toEqual(survey);
    expect(turns(b)).toEqual(elsewhere);
  });
});
