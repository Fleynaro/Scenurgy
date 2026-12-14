import { expect, it } from "vitest";
import { halls } from "@scenurgy/buildings-pack/industrial/plan";
import {
  decodeIndustrial,
  defaults,
  industrialFields,
} from "@scenurgy/buildings-pack/industrial/parameters";
import { checkedValues } from "../../apps/client/gallery/catalog";

it("shares the typed industrial domain with the editor, including mixed fractional styles", () => {
  expect(checkedValues({ fields: industrialFields }, defaults)).toEqual(defaults);
  expect(industrialFields.length).toEqual(Object.keys(defaults).length);
  expect(decodeIndustrial({ steampunk: 0.827, scifi: 0.83 })).toMatchObject({
    steampunk: 0.827,
    scifi: 0.83,
  });
  for (const bad of [
    { floors: 2.4 },
    { width: 0 },
    { interior: "false" },
    { facets: Infinity },
    { victorian: 1.1 },
    { roof: "unregistered" },
    { pipes: NaN },
    { thirdParty: true },
  ])
    expect(() => decodeIndustrial(bad)).toThrow();
});

it("protects the service core and aligns every landing under profile, scale and compound changes", () => {
  for (let i = 0; i < 150; i++) {
    const p = decodeIndustrial({
      width: 16 + ((i * 13) % 81),
      depth: 18 + ((i * 17) % 127),
      profile: ["rect", "soft", "round", "oval", "chamfer"][i % 5],
      corner: (i % 7) / 6,
      facets: 1 + (i % 6),
      layout: ["parallel", "ell", "court", "comb", "cascade"][Math.floor(i / 5) % 5],
      bodies: 1 + (i % 4),
      floors: 1 + (i % 10),
      linkLevel: 10,
      interior: i % 3 !== 1,
      escape: i % 4 !== 0,
    });
    const all = halls(p);
    expect(all.length).toBe(p.bodies);
    for (const [index, h] of all.entries()) {
      expect(h.linkFloor).toBeLessThan(h.p.floors);
      expect(h.coreWidth / h.p.width).toBeGreaterThanOrEqual(0.68);
      expect(h.coreDepth / h.p.depth).toBeGreaterThanOrEqual(0.68);
      if (!p.interior) expect(h.linkFloor).toBe(0);
      const prev = all[index - 1];
      if (prev) {
        expect(h.x - prev.x - (prev.p.width + h.p.width) / 2).toBeGreaterThanOrEqual(p.gap);
        expect(prev.right && h.left && prev.linkFloor === h.linkFloor).toBe(true);
      }
      // Independent signed cross products on the actual station list prove
      // containment of all four corners, including facets of non-unit aspect ratio.
      for (const [j, [x, z]] of h.ring.entries()) {
        const next = h.ring[(j + 1) % h.ring.length];
        if (!next) throw Error("Missing corner");
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) {
            const rx = h.x + (sx * h.coreWidth) / 2 - x,
              rz = h.z + (sz * h.coreDepth) / 2 - z;
            if ((next[0] - x) * rz - (next[1] - z) * rx > 1e-7)
              throw Error("Core escaped at " + String(i));
          }
      }
    }
  }
});
