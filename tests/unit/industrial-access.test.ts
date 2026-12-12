import { expect, it } from "vitest";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { halls } from "@scenurgy/buildings-pack/industrial/plan";
import { decodeIndustrial } from "@scenurgy/buildings-pack/industrial/parameters";
import { access } from "@scenurgy/buildings-pack/industrial/access";

it("covers the complete centre line across both handed elbows without a step", () => {
  for (const layout of ["parallel", "ell", "court", "comb"])
    for (const linkSkin of ["open", "glass", "truss", "panel"]) {
      const sections = halls(
        decodeIndustrial({ bodies: 3, layout, linkSkin, linkLevel: 3, floors: 4, escape: true }),
      );
      const d = new Draft(0);
      access(d, sections);
      expect(d.shapes.filter((s) => s.type === "StairTread").length).toBeGreaterThan(10);
      for (const [i, a] of sections.slice(0, -1).entries()) {
        const b = sections[i + 1];
        if (!b) throw Error("Missing destination");
        const start = a.x + a.p.width / 2,
          end = b.x - b.p.width / 2,
          mid = (start + end) / 2;
        const y = a.linkFloor * a.p.storeyHeight;
        const stock = d.shapes.filter(
          (s) => s.options.solid && s.options.parent === a.id + ".link",
        );
        const deck = stock.filter((s) => s.type === "BridgeDeck");
        for (let i = 0; i <= 100; i++) {
          const t = i / 100;
          for (const [x, z] of [
            [start + (mid - start) * t, a.z],
            [mid, a.z + (b.z - a.z) * t],
            [mid + (end - mid) * t, b.z],
          ] as const) {
            const contains = (s: (typeof stock)[number]) =>
              Math.abs(s.center[0] - x) <= s.size[0] / 2 + 1e-6 &&
              Math.abs(s.center[2] - z) <= s.size[2] / 2 + 1e-6;
            if (!deck.some((s) => contains(s) && Math.abs(s.center[1] + s.size[1] / 2 - y) < 1e-6))
              throw Error("Bridge unsupported");
            if (stock.some((s) => s.type === "BridgePost" && contains(s)))
              throw Error("Post blocks bridge");
          }
        }
      }
    }
});
