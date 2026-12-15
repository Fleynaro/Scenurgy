import { describe, expect, it } from "vitest";
import {
  chooseIndustry,
  type IndustryLease,
} from "@scenurgy/generation-pack/urban";

const good: IndustryLease = {
  id: "regional-district/east-yard",
  width: 198,
  depth: 151,
  dry: true,
  terrainRelief: 1.2,
  access: "collector",
  use: "industrial",
  settlementArea: 2_050_000,
  distanceFromHomes: 142,
  industry: 0.92,
};
const samples = (s: IndustryLease) =>
  Array.from({ length: 80 }, (_, seed) =>
    chooseIndustry(s, seed, { era: "modern" }),
  );

describe("Separate industrial programmes over a surveyed lease", () => {
  it("never assigns a refinery to a small town and permits omissions in a large city", () => {
    expect(
      samples({ ...good, settlementArea: 110_000 }).every(
        (p) => p === undefined,
      ),
    ).toBe(true);
    expect(samples(good)).toEqual(samples(good));
    expect(new Set(samples(good))).toEqual(
      new Set(["refinery", "thermal", undefined]),
    );
    expect(samples({ ...good, settlementArea: 610_000 })).not.toContain(
      "refinery",
    );
    expect(samples({ ...good, industry: 0 })).not.toContain("thermal");
  });

  it("keeps independent fit and access for directed plants", () => {
    for (const miss of [
      { dry: false },
      { access: "none" },
      { use: "other" },
      { terrainRelief: 9 },
    ] as const) {
      expect(
        chooseIndustry({ ...good, ...miss }, 1, {}, "thermal"),
      ).toBeUndefined();
      expect(
        chooseIndustry({ ...good, ...miss }, 1, {}, "refinery"),
      ).toBeUndefined();
    }
    const compact = {
      ...good,
      width: 90,
      depth: 84,
      access: "local-service",
    } as const;
    expect(chooseIndustry(compact, 84, {}, "thermal")).toBe("thermal");
    expect(chooseIndustry(compact, 84, {}, "refinery")).toBeUndefined();
    expect(
      chooseIndustry(good, 84, { era: "medieval" }, "refinery"),
    ).toBeUndefined();
    expect(chooseIndustry(good, 84, { era: "modern" }, "refinery")).toBe(
      "refinery",
    );
  });
});
