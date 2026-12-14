import { describe, expect, it } from "vitest";
import { buildModule, decodeLevel, planLevel } from "@scenurgy/levels-pack";
import { discover, readSettings } from "../../../apps/client/gallery/catalog";
import type { Vec3 } from "@scenurgy/contracts";

/** A cross-section of the actual collider, not a fixture picked by name.
 * @param data - World-aligned, indexed contact coordinates flattened into triangles.
 * @returns Its unique packed vertices, de-duplicated without rounding. */
function vertices(data: Float32Array) {
  const unique = new Map<string, Vec3>();
  for (let i = 0; i < data.length; i += 3) {
    const v: Vec3 = [data[i] ?? NaN, data[i + 1] ?? NaN, data[i + 2] ?? NaN];
    if (!v.every(Number.isFinite)) throw Error("Nonfinite structural point");
    unique.set(v.join(","), v);
  }
  return [...unique.values()];
}

describe("interior fabric", () => {
  it("keeps opposing socket landmarks on an asymmetric glazed flight between a built room and a grotto", async () => {
    const intent = decodeLevel(
      JSON.stringify({
        seed: 2137,
        rooms: [
          {
            id: "in",
            shape: "box",
            width: 11.7,
            depth: 8.2,
            height: 5.2,
            finish: { dado: 0.38, chairRail: 0.075 },
          },
          {
            id: "out",
            shape: "round",
            width: 12.3,
            height: 6.7,
            finish: { grain: 1.4, drips: 1, erosion: 0.91, windows: 0 },
          },
        ],
        links: [
          {
            id: "join",
            from: "in",
            to: "out",
            bearing: 33.8,
            run: 15.8,
            turn: -57.6,
            rise: 2.9,
            stairs: true,
            profile: "arch",
            endProfile: "square",
            width: 3.45,
            endWidth: 4.4,
            finish: {
              erosion: 0.73,
              passageWindows: 1,
              windowBias: -1,
              windowTaper: 0.46,
              overgrowth: 0.58,
              drips: 0.89,
              deckJoints: 0,
              wetness: 0.62,
            },
          },
        ],
        finish: {
          panels: 0,
          pipes: 0,
          overhead: 0,
          ribs: 0,
          lamps: 0,
          edgeTrim: 0,
          portalLight: 0,
        },
      }),
    );
    const plan = planLevel(intent),
      out = plan.rooms.find((c) => c.id === "out"),
      link = plan.links[0];
    if (!out || !link) throw Error();
    let contact = "",
      prior = Infinity;
    for (const lod of [0, 1, 2] as const) {
      const cell = await buildModule(out, plan.seed, lod),
        sweep = await buildModule(link, plan.seed, lod);
      const root = cell.construction.attachments[0],
        end = sweep.construction.attachments[1];
      expect(root?.pose.position).toEqual(end?.pose.position);
      expect(sweep.construction.parts.some((p) => p.id.includes("left.pane."))).toBe(true);
      expect(sweep.construction.parts.some((p) => p.id.includes("right.bed."))).toBe(true);
      expect(cell.construction.slots.some((s) => s.substance === "levels:stone")).toBe(true);
      expect(cell.construction.parts.some((s) => s.id.includes(".stalactite"))).toBe(true);
      const tag = cell.digest + sweep.digest;
      if (contact) expect(tag).toBe(contact);
      contact = tag;
      expect(sweep.stats.triangles).toBeLessThan(prior);
      prior = sweep.stats.triangles;
      // Both builders must actually meet at the rectangle's *four*
      // extremities. Contact metadata equality alone cannot establish it.
      const a = vertices(cell.contact),
        b = vertices(sweep.contact);
      for (const x of [-1, 1])
        for (const dy of [0, link.b.height]) {
          const px = link.b.at[0] - (Math.sin(link.b.yaw) * x * link.b.width) / 2;
          const pz = link.b.at[2] + (Math.cos(link.b.yaw) * x * link.b.width) / 2;
          for (const points of [a, b])
            expect(
              points.some(
                ([X, Y, Z]) => Math.hypot(px - X, pz - Z, Y - link.b.at[1] - dy) < 0.0001,
              ),
            ).toBe(true);
        }
    }
    const unchanged = await buildModule(
      { ...out, finish: { ...out.finish, calcite: 0xffffff, wetness: 0.13 } },
      plan.seed,
      2,
    );
    expect(contact.startsWith(unchanged.digest)).toBe(true);
    const flat = await buildModule(
      { ...out, finish: { ...out.finish, erosion: 0, drips: 0 } },
      plan.seed,
      2,
    );
    expect(contact.startsWith(flat.digest)).toBe(false);
  });
  it("displaces real wall and roof contact inward without consuming the walked core", async () => {
    const room = planLevel({
      rooms: [{ id: "r", shape: "box", at: [0, 0, 0], width: 10, depth: 8, height: 4 }],
      finish: {
        windows: 0,
        erosion: 1,
        grain: 0.65,
        strata: 0.93,
        scree: 0.8,
        drips: 1,
        dripLength: 2.5,
      },
    }).rooms[0];
    if (!room) throw Error();
    const output = await buildModule(room, 75, 0);
    const points = vertices(output.contact);
    expect(
      points.some(([x, y, z]) => Math.abs(x) < 2.5 && Math.abs(z) < 2.1 && y > 2.1 && y < 3.8),
    ).toBe(true);
    expect(
      points.some(([x, y, z]) => x > 4.4 && x < 4.95 && Math.abs(z) < 3 && y > 1 && y < 2),
    ).toBe(true);
    expect(
      points.every(([x, y, z]) => y === 0 || y >= 2.1 || Math.abs(x) > 4 || Math.abs(z) > 3),
    ).toBe(true);
    expect(
      points.every(([x, y, z]) => y >= 0 && y <= 4 && Math.abs(x) <= 5 && Math.abs(z) <= 4),
    ).toBe(true);
    expect((await buildModule(room, 75, 2)).digest).toEqual(output.digest);
    expect((await buildModule(room, 97, 2)).digest).not.toEqual(output.digest);
  });
  it("separates packed floor relief from visual rock smoothing and preserves flat terminal sills", async () => {
    const p = planLevel({
      rooms: [{ id: "a", shape: "box", at: [0, 0, 0], width: 10 }, { id: "b" }],
      links: [
        {
          id: "j",
          from: "a",
          to: "b",
          run: 8,
          bearing: 0,
          width: 4,
          profile: "square",
          endProfile: "square",
        },
      ],
      finish: { bay: 2, erosion: 0.74, grain: 0.64, floorRelief: 0.09, rockSoftness: 0.8 },
    }).links[0];
    if (!p) throw Error();
    const r = await buildModule(p, 57, 0),
      flat = await buildModule({ ...p, finish: { ...p.finish, rockSoftness: 0 } }, 57, 0);
    const inside = vertices(r.contact).filter(([, y, z]) => Math.abs(z) < 1 && y < 1);
    expect(inside.some(([, y]) => y > 0.018)).toBe(true);
    expect(inside.every(([, y]) => y >= 0 && y <= 0.090001)).toBe(true);
    expect(inside.filter(([x]) => x === 5 || x === 13).every(([, y]) => y === 0)).toBe(true);
    expect(r.digest).toBe(flat.digest);
    expect((await buildModule(p, 57, 2)).digest).toBe(r.digest);
    const smooth = r.mesh.find((m) => m.material === "levels:deck")?.normals;
    const hard = flat.mesh.find((m) => m.material === "levels:deck")?.normals;
    if (!smooth || !hard) throw Error("Missing floor normals");
    expect(smooth.some((v, i) => Math.abs(v - (hard[i] ?? NaN)) > 0.005)).toBe(true);
    for (let i = 0; i < smooth.length; i += 3) {
      const m = Math.hypot(smooth[i] ?? 0, smooth[i + 1] ?? 0, smooth[i + 2] ?? 0);
      if (Math.abs(m - 1) > 0.0001) throw Error("Unnormalized normal");
    }
  });
  it("can turn off mineral bands without turning off the eroded collision surface", async () => {
    const plan = planLevel({
      seed: 1996,
      rooms: [{ id: "u", shape: "box", width: 7, height: 4, depth: 6 }],
      finish: { erosion: 0.74, windows: 0, strata: 0, panels: 0, pipes: 0, ribs: 0 },
    });
    const room = plan.rooms[0];
    if (!room) throw Error();
    for (const lod of [0, 2] as const) {
      const a = await buildModule(room, plan.seed, lod);
      const b = await buildModule(
        { ...room, finish: { ...room.finish, strata: 1 } },
        plan.seed,
        lod,
      );
      const pigments = (mesh: typeof a.mesh) =>
        mesh.filter((m) => m.material === "levels:basalt" || m.material === "levels:calcite");
      expect(pigments(a.mesh)).toHaveLength(0);
      expect(pigments(b.mesh)).toHaveLength(2);
      expect(a.digest).toBe(b.digest);
    }
  });
  it("migrates all three exact historical files; arbitrary style tokens and fractional counts stay rejected", async () => {
    const { catalog } = await discover({
      "asset-packs/levels/gallery.ts": () => import("@scenurgy/levels-pack/gallery"),
    });
    for (const card of catalog.items.filter((c) => c.id !== "layout")) {
      const values = card.presets[0]?.values;
      if (!values || !card.previousSettings) throw Error();
      expect(card.previousSettings).toHaveLength(3);
      expect(card.previousSettings[2]?.additions).toEqual({ destructible: false });
      for (const old of card.previousSettings) {
        const original = Object.fromEntries(old.fields.map((f) => [f.key, values[f.key]]));
        const file = { builder: card.key, version: 1, values: original };
        expect(readSettings(card, file)).toEqual(values);
        expect(() =>
          readSettings(card, { ...file, values: { ...original, windows: -1 } }),
        ).toThrow();
      }
    }
    for (const f of [
      { hospital: true },
      { style: "dungeon" },
      { courses: 2.3 },
      { grain: 0 },
      { wetness: 1.2 },
      { cofferCount: -1 },
      { erosion: -0.1 },
      { recessRows: 4 },
    ])
      expect(() => decodeLevel(JSON.stringify({ finish: f }))).toThrow();
  });
});
