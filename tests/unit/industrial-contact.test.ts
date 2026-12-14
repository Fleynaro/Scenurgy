import { expect, it } from "vitest";
import { construction } from "@scenurgy/buildings-pack/industrial/construction";
import { decodeIndustrial } from "@scenurgy/buildings-pack/industrial/parameters";
import { survey } from "@scenurgy/buildings-pack/industrial/survey";
import { composePoses, rotateVector, type LocalPose } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

/** Independently reconstruct world-space contacts. Check the centre of
 * every individual roof patch, including small pieces cut around wells. */
it("carries sloped roof and glazing contacts without sealing the cowl shafts", () => {
  for (const roof of [
    "flat",
    "shed",
    "gable",
    "monitor",
    "sawtooth",
    "folded",
    "butterfly",
    "barrel",
    "cone",
    "dome",
  ]) {
    const p = decodeIndustrial({
      roof,
      profile: "oval",
      roofVents: 0.9,
      skylights: 0.8,
      transverseRoof: true,
    });
    const { d } = survey(p, 30, 0),
      c = construction(p, 30);
    const table = new Map(c.parts.map((a) => [String(a.id), a]));
    function pose(id: string): LocalPose {
      const owner = table.get(id);
      if (!owner) throw Error("Missing pose " + id);
      return owner.parent ? composePoses(pose(owner.parent), owner.pose) : owner.pose;
    }
    const proxies = c.colliders.flatMap((b) => {
      if (b.response !== "solid" || b.shape.kind !== "box") return [];
      const t = table.get(b.part)?.type;
      if (t !== "buildings:RoofDeck" && t !== "buildings:ShedLight") return [];
      const {
        position,
        rotation: [x, y, z, w],
      } = composePoses(pose(b.part), b.pose);
      const size = b.shape.size;
      return [
        {
          id: b.part,
          contains(point: Vec3) {
            const rel = rotateVector(
              [point[0] - position[0], point[1] - position[1], point[2] - position[2]],
              [-x, -y, -z, w],
            );
            return rel.every((v, i) => 2 * Math.abs(v) <= (size[i] ?? 0) + 1e-5);
          },
        },
      ];
    });
    expect(proxies.length).toBeGreaterThan(1);
    for (const s of d.shapes) {
      if ((s.type !== "RoofDeck" && s.type !== "ShedLight") || s.outward?.[1] !== 1) continue;
      const [x, y, z] = s.center;
      if (!proxies.some((b) => b.id === s.id && b.contains([x, y - 0.08, z])))
        throw Error("Unsupported " + s.id);
    }
    const vents = Array.from(d.groups.values()).filter((g) => g.type === "RoofVent");
    if (roof !== "cone" && roof !== "dome") expect(vents.length).toBeGreaterThan(0);
    for (const g of vents) expect(proxies.some((b) => b.contains(g.position))).toBe(false);
  }
});
