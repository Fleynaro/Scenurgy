import { expect, it } from "vitest";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { buildEquipmentBody } from "@scenurgy/characters-deprecated-pack/equipment";
import patrol from "@scenurgy/star-wars-pack/wearables";

it("transfers asymmetric instep weights to both boots, keeping the sole and toe box rigid", async () => {
  const provider = "star-wars.patrol.boots";
  for (const lod of ["near", "mid", "far"] as const) {
    const body = await buildEquipmentBody("species", { lod, saurian: 0.35, lynx: 0.3, reef: 0.35 });
    const rig = body.model.rig;
    const joints = new Map(rig.joints.map((j, i) => [j.id, i]));
    // This is an independent test body. Change its real rim channels before
    // composition so a constant captured from a stock mannequin cannot pass.
    for (const [side, blend] of [
      ["left", 0.25],
      ["right", 0.75],
    ] as const) {
      const foot = joints.get(side + "Foot"),
        shin = joints.get(side + "Shin");
      if (foot === undefined || shin === undefined) throw Error("Missing foot chain");
      const top = body.target.bodyRegions.find((r) => r.id === side + "Foot")?.bounds?.[4];
      const parts = new Set(body.regions[side + "Foot"]);
      for (const draw of body.model.meshes) {
        if (!draw.skin) throw Error("Missing test skin");
        for (const span of draw.surfaces ?? [
          { part: draw.part, firstIndex: 0, indexCount: draw.indices.length },
        ]) {
          if (!parts.has(span.part)) continue;
          for (const i of draw.indices.subarray(
            span.firstIndex,
            span.firstIndex + span.indexCount,
          )) {
            if (draw.positions[i * 3 + 1] !== top) continue;
            draw.skin.indices.set([foot, shin, 0, 0], 4 * i);
            draw.skin.weights.set([1 - blend, blend, 0, 0], 4 * i);
          }
        }
      }
    }
    const model = composeOutfit(body, patrol, [{ provider }]);
    expect(model.rig).toBe(rig);
    for (const [side, blend] of [
      ["left", 0.25],
      ["right", 0.75],
    ] as const) {
      const foot = joints.get(side + "Foot"),
        shin = joints.get(side + "Shin");
      const top = body.target.bodyRegions.find((r) => r.id === side + "Foot")?.bounds?.[4];
      if (top === undefined) throw Error("Missing ankle");
      let sole = 0,
        mixed = 0,
        upper = 0;
      for (const draw of model.meshes) {
        const skin = draw.skin;
        if (!skin) throw Error("Missing boot skin");
        for (const span of draw.surfaces ?? []) {
          if (!span.part.startsWith(provider + "/" + side + "Foot.")) continue;
          for (const i of new Set(
            draw.indices.subarray(span.firstIndex, span.firstIndex + span.indexCount),
          )) {
            const y = draw.positions[3 * i + 1] ?? NaN;
            const w = y < top ? 0 : y === top ? blend : 1;
            let actual = 0;
            for (let j = 4 * i; j < 4 * i + 4; j++) {
              const k = skin.indices[j],
                f = skin.weights[j] ?? NaN;
              if (k === shin) actual += f;
              else if (k !== foot && f !== 0) throw Error("Unexpected palette influence");
            }
            if (actual !== w) throw Error("Wrong seam weighting on " + span.part);
            if (w === 0) sole++;
            else if (w === 1) upper++;
            else mixed++;
          }
        }
      }
      expect(Math.min(sole, mixed, upper)).toBeGreaterThan(0);
    }
  }
});
