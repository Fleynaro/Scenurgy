import { checkedGalleryValues, rotateVector } from "@scenurgy/asset-sdk";
import { hasFloorContact } from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar-scene/contact";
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

describe("Two-level command watch", () => {
  it("seats every mount on physical stock, not a fictitious flat floor, at all three LODs", async () => {
    const rows = [];
    for (const lod of [0, 1, 2] as const) {
      const scene = await buildCommandBridgeScene(lod);
      const deck = scene.occurrences.find((o) => o.id === "room")?.localContact;
      if (!deck) throw Error("Missing bridge physical stock");
      expect(scene.facts["Deck rise (m)"]).toBe(0.86);
      expect(scene.aft?.socket.at).toEqual([0, 0, -9]);
      const marks = scene.mounts.map((m) => m.host.pose.position);
      rows.push(marks);
      expect(marks.filter(([, y]) => y === 0)).toHaveLength(11);
      expect(marks.filter(([, y]) => y === -0.86)).toHaveLength(10);
      expect(marks.filter(([, y]) => y === 5.04)).toHaveLength(4);
      for (const [x, y, z] of marks) {
        expect(hasFloorContact(deck, [x, y, z])).toBe(true);
        if (y < 0) {
          expect(z).toBeGreaterThan(-1.4);
          expect(hasFloorContact(deck, [x, 0, z])).toBe(false);
        } else if (y === 0) expect(z).toBeLessThan(-1.4);
      }
      expect(scene.layout.command?.position[2]).toBeCloseTo(-3.4062);
      for (const b of scene.layout.banks) {
        const seat = scene.mounts.find((m) => m.host.id === b.id + ".seat")?.placement;
        const terminal = scene.mounts.find((m) => m.host.id === b.id + ".terminal")?.placement;
        if (!seat || !terminal) throw Error("Station missing");
        const gaze = rotateVector([0, 0, 1], seat.rotation);
        const screen = rotateVector([0, 0, 1], terminal.rotation);
        expect(gaze[0] * screen[0] + gaze[2] * screen[2]).toBeCloseTo(-1);
        expect(
          gaze[0] * (terminal.position[0] - seat.position[0]) +
            gaze[2] * (terminal.position[2] - seat.position[2]),
        ).toBeGreaterThan(0);
        expect(gaze[2] > 0).toBe(b.position[1] < 0);
      }
    }
    expect(rows[0]).toEqual(rows[1]);
    expect(rows[0]).toEqual(rows[2]);
  });
  it("keeps the deck grain, console pigment and contacts independent of the lamps", async () => {
    const blue = await buildCommandBridgeScene(0, { console: { signal: 0x3366ff } });
    const dark = await buildCommandBridgeScene(0, { console: { emission: 0 } });
    const far = await buildCommandBridgeScene(2);
    const carpet = (scene: typeof blue) =>
      scene.complete.find((m) => m.material.endsWith(".deck"))?.surfaceMap;
    const grain = carpet(blue);
    if (!grain) throw Error("Missing intrinsic deck grain");
    expect(Buffer.from(grain.rgba).equals(carpet(dark)?.rgba ?? new Uint8Array())).toBe(true);
    expect(grain.rgba.every((v, i) => i % 4 === 3 || v === grain.rgba[i - (i % 4)])).toBe(true);
    expect(blue.complete.find((m) => m.material.endsWith(".inlay"))?.surfaceMap?.rgba).toBe(
      grain.rgba,
    );
    expect(carpet(far)).toBeUndefined();
    expect(blue.contact).toEqual(dark.contact);
    const finish = (scene: typeof blue, suffix: string) =>
      scene.complete.find(
        (f) => f.part === "bank.port.1.bridge-console" && f.material.endsWith(suffix),
      );
    expect(finish(blue, ".signal")?.emission).toBeGreaterThan(0);
    expect(finish(dark, ".signal")?.emission).toBe(0);
    for (const scene of [blue, dark, far]) {
      const skin = finish(scene, ".skin");
      expect(skin).toBeDefined();
      expect(skin?.surfaceMap).toBeUndefined();
    }
  });
  it("admits a changed grade and mixed controls, and rejects real returns/headroom conflicts", async () => {
    const alternate = await buildCommandBridgeScene(1, {
      shell: {
        width: 25,
        height: 6.2,
        depth: 23,
        landing: 10,
        rise: 1.2,
        rampWidth: 3.1,
        rampRun: 3.4,
      },
      layout: { bankYaw: 0.22, overhead: false },
      upperReturn: false,
      approach: {},
    });
    expect(alternate.mounts).toHaveLength(21);
    expect(alternate.aft?.socket.at).toEqual([0, 0, -11.5]);
    expect(alternate.layout.banks.map((b) => b.position[1])).toEqual([0, 0, -1.2, -1.2]);
    expect(alternate.layout.banks.every((b) => Math.cos(b.yaw) > 0)).toBe(true);
    expect(alternate.joint).toBeDefined();
    await expect(buildCommandBridgeScene(2, { shell: { landing: 3.5 } })).rejects.toThrow(
      /command landing/,
    );
    await expect(buildCommandBridgeScene(2, { pendant: { drop: 3.25 } })).rejects.toThrow(
      /headroom/,
    );
    await expect(
      buildCommandBridgeScene(2, { console: { width: 1.2 }, terminal: { width: 1.8 } }),
    ).rejects.toThrow(/returns/);
  });
  it("checks editable preset grids and imports old complete controls as a flush deck", async () => {
    const card = commandBridgeSceneGallery;
    for (const p of card.presets) expect(checkedGalleryValues(card, p.values)).toEqual(p.values);
    const previous = card.previousSettings?.[0],
      values = card.presets[0]?.values;
    if (!previous || !values) throw Error("Missing gallery migration");
    const saved = Object.fromEntries(previous.fields.map((f) => [f.key, values[f.key]]));
    const old = checkedGalleryValues(previous, {
      ...saved,
      wingTurn: -32,
      wingWidth: 1.24,
      consoleBays: 3,
      setback: 0.16,
      pendantDrop: 2.24,
    });
    const migrated = checkedGalleryValues(card, { ...old, ...previous.additions });
    const model = await card.build(migrated);
    expect(model.facts?.["Deck rise (m)"]).toBe(0);
    expect(model.facts?.["Verified fitting mounts"]).toBe(25);
  });
});
