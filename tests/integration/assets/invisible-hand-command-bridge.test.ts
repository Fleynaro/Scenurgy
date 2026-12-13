import { describe, expect, it } from "vitest";
import { buildCommandBridgeScene } from "@scenurgy/star-wars-pack/levels/invisible-hand/command-bridge/scene";
import { auditCommandBridge } from "@scenurgy/star-wars-pack/levels/invisible-hand/command-bridge/scene/audit";
import { commandBridgeSceneGallery } from "@scenurgy/star-wars-pack/levels/invisible-hand/command-bridge/scene/gallery";

describe("Invisible Hand forward command bridge", () => {
  it("fits independent floor and roof assets to the exact same physical room at every LOD", async () => {
    const results = await Promise.all(
      ([0, 1, 2] as const).map((lod) => buildCommandBridgeScene(lod)),
    );
    const [a, b, c] = results;
    if (!a || !b || !c) throw new Error("Missing bridge LOD");
    expect(a.layout.banks).toHaveLength(4);
    const sky = a.meshes.find((m) => m.background);
    const atlas = sky?.surfaceMap;
    if (!atlas || sky.indices.length <= 6) throw Error("Missing panoramic atlas");
    for (let row = 0; row < atlas.height; row += 19) {
      const lo = 4 * row * atlas.width,
        hi = lo + 4 * (atlas.width - 1);
      expect([...atlas.rgba.subarray(lo, lo + 3)]).toEqual([...atlas.rgba.subarray(hi, hi + 3)]);
    }
    expect(a.mounts).toHaveLength(25);
    expect(a.construction.attachments.filter((p) => p.id.startsWith("room.seat."))).toHaveLength(
      25,
    );
    expect(
      a.mounts.filter((m) => m.host.contract === "star-wars:bridgeFit.ceilingMount"),
    ).toHaveLength(4);
    expect(a.mounts.filter((m) => m.host.contract === "star-wars:hand.deckMount")).toHaveLength(21);
    expect(a.complete.every((draw) => draw.surfaces?.length)).toBe(true);
    await expect(auditCommandBridge(a)).resolves.toBeDefined();
    expect(a.contact).toEqual(b.contact);
    expect(b.contact).toEqual(c.contact);
    expect(a.triangles).toBeGreaterThan(b.triangles);
    expect(b.triangles).toBeGreaterThan(c.triangles);
  });

  it("admits the actual open seam, retains contact in inspection and refuses a false sealed route", async () => {
    const open = await buildCommandBridgeScene(1, { approach: {} });
    const survey = await buildCommandBridgeScene(1, { shell: { cutaway: true }, approach: {} });
    expect(open.joint).toBeDefined();
    expect(survey.contact).toEqual(open.contact);
    expect(survey.meshes.length).toBeLessThan(open.meshes.length);
    await expect(
      buildCommandBridgeScene(1, { shell: { sealed: true }, approach: {} }),
    ).rejects.toThrow(/sealed/);
  });

  it("admits all three editable Models presets and recalculates independent combinations", async () => {
    for (const preset of commandBridgeSceneGallery.presets) {
      const value = await commandBridgeSceneGallery.build(preset.values);
      expect(value.meshes.length).toBeGreaterThan(0);
    }
    const alternate = await buildCommandBridgeScene(2, {
      layout: { rows: 1, overhead: false, bankYaw: -0.26 },
      console: { bays: 5, width: 3.4, signal: 0x4bcffd },
      terminals: false,
      wingTurn: 0,
      shell: { width: 25, height: 5.8, depth: 19 },
    });
    expect(alternate.mounts).toHaveLength(3);
    expect(alternate.layout.banks).toHaveLength(2);
  });
});
