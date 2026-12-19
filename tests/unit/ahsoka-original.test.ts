import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { neutralHumanoidJoints } from "@scenurgy/characters-pack/native";
import { rigBuffers } from "@scenurgy/asset-sdk";
import { buildAhsoka } from "../../asset-packs/star-wars/characters/ahsoka-original/builder";
import * as finish from "../../asset-packs/star-wars/characters/ahsoka-original/finish";
import starWarsCards from "../../asset-packs/star-wars/gallery";
import source from "../../asset-packs/star-wars/characters/ahsoka-original/geometry";
describe("published Ahsoka original mesh", () => {
  it("registers both original mesh characters without opting into local development", () => {
    const ids = starWarsCards.filter((c) => c.category === "Characters").map((c) => c.id);
    expect(ids).toEqual(
      expect.arrayContaining(["ahsoka-tano-original-mesh", "clone-trooper-phase-i-draa"]),
    );
    expect(JSON.stringify(source)).not.toMatch(
      /"(uv|images|textures|materials|animations|TEXCOORD_0)"/,
    );
  });
  it("rejects foreign meshes before palette binding", () =>
    expect(() =>
      buildAhsoka(
        { version: 1, sourcePin: "wrong", stock: [], binds: {}, joints: [] },
        1.75,
        0,
        finish,
      ),
    ).toThrow(/geometry version/));
  it(
    "retains every exact triangle at neutral and binds the live Ara hierarchy",
    { timeout: 20_000 },
    async () => {
      const s = source,
        card = starWarsCards.find((c) => c.id === "ahsoka-tano-original-mesh")!,
        m = await card.build({ height: 1.75, armDrop: 0 }),
        rig = m.rig!;
      expect(rig.joints.map((j) => [j.id, j.parent])).toEqual(
        neutralHumanoidJoints().map((j) => [j.id, j.parent]),
      );
      expect(rigBuffers(rig, m.meshes, 16_000_000).size).toBeGreaterThan(30);
      expect(s.stock.map((r) => r.id).some((id) => id.includes("cap"))).toBe(false);
      const ys = s.stock.flatMap((r) => r.positions.map((p) => p[1])),
        floor = Math.min(...ys),
        scale = 1.75 / (Math.max(...ys) - floor);
      // A sorted multiset of oriented triangle coordinates catches swapped vertices,
      // dropped draws and changed contours even if the triangle count stays the same.
      const key = (x: number, y: number, z: number) =>
        [x, y, z].map((n) => Math.fround(n) || 0).join("/");
      const expected = s.stock
        .flatMap((r) =>
          r.sections.flatMap((ids) =>
            Array.from({ length: ids.length / 3 }, (_, i) =>
              [0, 1, 2]
                .map((j) => {
                  const [x, y, z] = r.positions[ids[3 * i + j]!]!;
                  return key(x * scale, (y - floor) * scale, z * scale);
                })
                .join(":"),
            ),
          ),
        )
        .sort();
      const actual = m.meshes
        .flatMap((draw) =>
          Array.from({ length: draw.indices.length / 3 }, (_, i) =>
            [0, 1, 2]
              .map((j) => {
                const off = 3 * draw.indices[3 * i + j]!;
                return key(
                  draw.positions[off]!,
                  draw.positions[off + 1]!,
                  draw.positions[off + 2]!,
                );
              })
              .join(":"),
          ),
        )
        .sort();
      expect(actual).toHaveLength(3077);
      expect(actual).toEqual(expected);
      expect(createHash("sha256").update(actual.join("\n")).digest("hex")).toBe(
        "1d7a1c78962a4c2d2cb5718735d09a5027d5d78722fa69e9ecf85d366c9b7611",
      );
      expect(rig.clips.map((c) => c.id)).toEqual(
        expect.arrayContaining(["walk", "run", "nod", "speech"]),
      );
    },
  );
  it(
    "refuses nonphysical height and keeps the gait-only shoulder control bit-identical in bind",
    { timeout: 20_000 },
    () => {
      const s = source;
      expect(() => buildAhsoka(s, 0, 0, finish)).toThrow(/controls/);
      const original = buildAhsoka(s, 1.6, 0, finish);
      const corrected = buildAhsoka(s, 1.6, 35, finish),
        rig = corrected.rig!;
      expect(corrected.meshes.length).toBe(original.meshes.length);
      for (const [i, draw] of corrected.meshes.entries()) {
        const before = original.meshes[i]!;
        expect(new Uint8Array(draw.positions.buffer)).toEqual(
          new Uint8Array(before.positions.buffer),
        );
        expect(new Uint8Array(draw.indices.buffer)).toEqual(new Uint8Array(before.indices.buffer));
        expect(draw.frontFacesOnly).toBe(true);
      }
      expect(rig.joints).toEqual(original.rig!.joints);
      expect(rig.stature).toBe(1.6);
      expect(rig.joints.every((j) => j.at.every(Number.isFinite))).toBe(true);
    },
  );
});
