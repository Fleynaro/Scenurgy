import { expect, it } from "vitest";
import {
  verifyLiteralRoadSeam,
  type LiteralRim,
} from "@scenurgy/settlement-pack/transport/literal-seam";

function rim(
  station: number,
  y: number,
  left: number,
  mid: number,
  right: number,
  axes: boolean,
): LiteralRim {
  const tap = (n: number) => (axes ? ([n, y, station] as const) : ([station, y, n] as const));
  return [tap(left), tap(mid), tap(right)];
}
const whole = (value: LiteralRim) => ({ geometry: value, collision: value });

it.each([false, true])(
  "accepts only the real narrower opening on a non-lattice rim (transposed=%s)",
  (transposed) => {
    const station = Math.fround(-11.313),
      y = Math.fround(1.765);
    const old = rim(station, y, Math.fround(-1.482), 0, Math.fround(1.482), transposed);
    const next = rim(station, y, -1.25, 0, 1.25, transposed);
    const along = transposed ? 2 : 0;
    expect(verifyLiteralRoadSeam(whole(old), whole(next), along, 2.5)).toEqual({
      kind: "Verified",
      widthMetres: 2.5,
    });
    expect(
      verifyLiteralRoadSeam(
        { geometry: old, collision: rim(station, y, -1.2, 0, 1.4, transposed) },
        whole(next),
        along,
        2.5,
      ),
    ).toEqual({ kind: "Rejected", reason: "Gap", stream: "collision" });
  },
);

it("fails closed when two separately valid streams meet at different elevations", () => {
  const old = rim(0, 0, -2, 0, 2, false),
    next = rim(0, 0, -1, 0, 1, false);
  const elevatedOld = rim(0, 0.125, -2, 0, 2, false),
    elevatedNext = rim(0, 0.125, -1, 0, 1, false);
  expect(
    verifyLiteralRoadSeam(
      { geometry: old, collision: elevatedOld },
      { geometry: next, collision: elevatedNext },
      0,
      2,
    ),
  ).toEqual({ kind: "Rejected", reason: "Scope", stream: "collision" });
});

it("does not round an exactly insufficient shoulder width back up to a nominal width", () => {
  const tiny = 2 ** -70;
  expect(2.5 - tiny).toBe(2.5);
  const old = rim(0, 0, -1, 1.25, 3, false),
    next = rim(0, 0, tiny, 1.25, 2.5, false);
  expect(verifyLiteralRoadSeam(whole(old), whole(next), 0, 2.5)).toEqual({
    kind: "Rejected",
    reason: "Gap",
    stream: "geometry",
  });
});
