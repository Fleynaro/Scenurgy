import { describe, expect, it } from "vitest";
import { GallerySurfaceMapBudget } from "@scenurgy/asset-sdk";
import {
  buildSurfaceMap,
  finishFor,
  finishProperties,
  vertexColor,
} from "../../asset-packs/star-wars/characters/ahsoka-original/finish";
import {
  pigment,
  type Point,
} from "../../asset-packs/star-wars/characters/ahsoka-original/pigments";
const tri: readonly Point[] = [
  [-0.055, 6.248, 0.35],
  [-0.17, 6.253, 0.36],
  [-0.101, 6.287, 0.33],
];
describe("Ahsoka independently authored materials", () => {
  it("binds two original eye islands to separate charts with forward location and valid extent", () => {
    const right = buildSurfaceMap("head_mouth_eyes", 63, tri, tri, [0, 1, 2])!;
    const left = buildSurfaceMap(
      "head_mouth_eyes",
      57,
      tri.map((p) => [-p[0], p[1], p[2]]),
      tri,
      [0, 1, 2],
    )!;
    for (const map of [left, right])
      expect(new GallerySurfaceMapBudget().bytes(map, 3)).toBe(
        map.rgba.byteLength + map.uv.byteLength,
      );
    expect(right.uv[0]).toBeGreaterThan(right.uv[2]!);
    expect(left.uv[0]).toBeLessThan(left.uv[2]!);
    expect(right.rgba).not.toEqual(left.rgba);
  });
  it("preserves facial markings under changes in upstream UV, distinguishes face and crest", () => {
    const p: Point = [0.079, 6.43, 0.34];
    expect(vertexColor("head", 0, 0, p, 0)).toEqual(vertexColor("head", 999, -42, p, 0));
    expect(finishFor("head", 0, 0, p, 0)).toBe("skin");
    expect(finishFor("head", 0, 0, p, 18)).toBe("crest");
    const mark = pigment("head", 0, ...p);
    expect(mark[2]).toBeGreaterThan(150);
    expect(pigment("head", 0, p[0], p[1], -0.2)[2]).toBeLessThan(80);
  });
  it("rejects indexed/partial triangles, keeping deterministic independent maps", () => {
    expect(() => buildSurfaceMap("hips", 0, tri, tri, [0, 2, 1])).toThrow("sequential");
    expect(() => buildSurfaceMap("hips", 0, tri.slice(0, 2), tri, [0, 1])).toThrow("sequential");
    const a = buildSurfaceMap("hips", 0, tri, tri, [0, 1, 2])!,
      b = buildSurfaceMap("hips", 0, tri, tri, [0, 1, 2])!;
    expect(a.rgba).toEqual(b.rgba);
    expect(a.rgba).not.toBe(b.rgba);
    expect(buildSurfaceMap("hips", 0, [], [], [])).toBeUndefined();
  });
  it("keeps dynamic relief and physical response distinct from pigment", () => {
    expect(finishProperties("fabric").detail?.kind).toBe("weave");
    expect(finishProperties("hide").detail?.kind).toBe("grain");
    expect(finishProperties("skin").metallic).toBe(0);
    expect(finishProperties("metal").metallic).toBeGreaterThan(0.7);
    expect(finishProperties("fabric").roughness).toBeGreaterThan(finishProperties("eye").roughness);
  });
});
