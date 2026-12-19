import { expect, it } from "vitest";
import { decodeBlock, panelEntrances, surveyKhrushchyovka } from "@scenurgy/russia-pack/urban";

it("retains all step supports and actual tread stations in the city Far projection", () => {
  for (const plinth of [0.36, 0.82, 1.4]) {
    const p = decodeBlock({ plinth, sections: 2 });
    const treads = (level: number) => surveyKhrushchyovka(p, 43, level).d.shapes
      .filter((s) => s.type === "StairTread");
    const low = treads(2), high = treads(0);
    expect(low).toEqual(high);
    expect(low.length).toBeGreaterThan(0);
    for (const e of panelEntrances({kind: "khrushchyovka", params: p})) {
      const stock = low.filter((s) => s.options.parent === e.id);
      expect(stock.every((s) => s.options.solid)).toBe(true);
      expect(Math.max(...stock.map((s) => s.center[2] + s.size[2] / 2)))
        .toBeCloseTo(e.approach[1] - 0.55);
    }
  }
});
