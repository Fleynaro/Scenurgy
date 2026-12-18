import { it, expect } from "vitest";
import { trafficSignalState, fixtures, streetscape } from "@scenurgy/streetscape-pack";
import cards from "@scenurgy/streetscape-pack/gallery";
import { createInteractionPlayer } from "../../../apps/client/gallery/interactions/player";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { exteriorProviders } from "@scenurgy/generation-pack/providers";
import { validateGalleryOverlays, type GalleryValues } from "@scenurgy/asset-sdk";

function card(id: string) {
  const b = cards.find((c) => c.id === id);
  if (!b || !b.presets[0]) throw Error("Missing traffic fixture");
  return b;
}

it("exports independent traffic fixtures without rewriting pinned street editions", () => {
  expect(streetscape.current.manifest.version).toBe("1.8.0");
  expect(streetscape.retained[7]?.manifest.version).toBe("1.7.0");
  expect(streetscape.retained[6]?.manifest.version).toBe("1.6.0");
  const street15 = streetscape.retained[5]?.manifest;
  expect(street15?.version).toBe("1.5.0");
  expect(street15?.symbols.some((s) => s.id === "streetscape:kind.tram-depot")).toBe(false);
  expect(
    streetscape.current.manifest.symbols.some((s) => s.id === "streetscape:kind.tram-depot"),
  ).toBe(true);
  const street14 = streetscape.retained[4]?.manifest;
  expect(street14?.version).toBe("1.4.0");
  expect(street14?.symbols.some((s) => s.id === "streetscape:kind.filling-station")).toBe(true);
  expect(street14?.symbols.some((s) => s.id === "streetscape:kind.beach")).toBe(false);
  expect(streetscape.current.manifest.symbols.some((s) => s.id === "streetscape:kind.beach")).toBe(
    true,
  );
  const prior = streetscape.retained[3]?.manifest;
  expect(prior?.version).toBe("1.3.0");
  expect(prior?.symbols.some((s) => s.id === "streetscape:kind.traffic-sign")).toBe(true);
  expect(prior?.symbols.some((s) => s.id === "streetscape:kind.filling-station")).toBe(false);
  expect(streetscape.retained[2]?.manifest.version).toBe("1.2.0");
  for (const old of streetscape.retained.slice(0, 3))
    expect(
      old.manifest.symbols.some(
        (s) => s.id.includes("traffic-") || s.id === "streetscape:finish.amber",
      ),
    ).toBe(false);
});

it.each(["traffic-sign", "traffic-signal"])(
  "fits %s around its pavement axis at every level",
  async (id) => {
    const c = card(id),
      provider = exteriorProviders.find((p) => p.id === "streetscape." + id);
    const fixture = fixtures.find((f) => f.id === id);
    if (!provider || !fixture) throw Error("Missing street provider");
    for (const p of c.presets) {
      const prepared = fixture.mechanical.survey(
        fixture.mechanical.parse(
          Object.fromEntries(Object.entries(p.values).filter(([k]) => k !== "lod")),
        ),
      ).construction;
      expect(prepared.supports[0]?.pose.position).toEqual([0, 0, 0]);
      expect(prepared.attachments.some((a) => a.id === "mount.face")).toBe(true);
      expect(prepared.colliders.some((a) => a.part.includes(".glyph."))).toBe(false);
      expect(prepared.lods[2]?.maxTriangles).toBeLessThan(480);
      for (const lod of [0, 1, 2] as const) {
        const params: GalleryValues = Object.fromEntries(
          Object.entries(p.values).filter(([k]) => k !== "lod"),
        );
        const result = await provider.build({
          id: "kerb",
          seed: 41,
          classId: id,
          lod,
          maxWidth: 0.8,
          maxDepth: 0.7,
          params,
        });
        if (!result.asset) throw Error(result.issue.message);
        const a = result.asset;
        expect(a.frontYaw).toBe(0);
        expect(a.min.y).toBeCloseTo(0, 5);
        expect(Math.max(a.max.x, -a.min.x)).toBeLessThan(0.401);
        expect(Math.max(a.max.z, -a.min.z)).toBeLessThan(0.351);
        expect(a.contact?.kind).toBe("breakaway");
      }
    }
    const bad = await provider.build({
      id: "thin",
      seed: 44,
      classId: id,
      lod: 0,
      maxWidth: 0.2,
      params: { size: 1.2 },
    });
    expect(bad.issue?.code).toBe("conflict");
  },
  12000,
);

it("changes speed glyphs without a new post or accidental backing ink", async () => {
  const c = card("traffic-sign");
  const draw = async (limit: number, lod: string) =>
    (await c.build({ ...c.presets[0]?.values, symbol: "speed", limit, lod })).meshes;
  const low = await draw(20, "near"),
    high = await draw(110, "near");
  const pigment = low.find((m) => m.material === "streetscape:finish.ink");
  if (!pigment) throw Error("Missing speed numeral");
  const panel = low.find((m) => m.material === "streetscape:finish.paint");
  if (!panel) throw Error("Missing enamel");
  const depths = (v: Float32Array) => v.filter((_, i) => i % 3 === 2);
  expect(Math.min(...depths(pigment.positions))).toBeGreaterThanOrEqual(
    Math.max(...depths(panel.positions)) - 0.0001,
  );
  expect(pigment.positions.length).not.toEqual(
    high.find((m) => m.material === pigment.material)?.positions.length,
  );
  expect(low.find((m) => m.material === "streetscape:finish.metal")?.positions).toEqual(
    high.find((m) => m.material === "streetscape:finish.metal")?.positions,
  );
  expect((await draw(20, "far")).some((m) => m.material === pigment.material)).toBe(false);
  await expect(c.build({ ...c.presets[0]?.values, symbol: "speed", limit: 47 })).rejects.toThrow();
});

it("keeps independent live, reversible lens circuits and an identical static indication across LOD", async () => {
  const c = card("traffic-signal");
  for (const phase of ["off", "green", "red-amber", "red", "amber"] as const) {
    const state = trafficSignalState(phase);
    for (const lod of ["near", "mid", "far"]) {
      const raw = await c.build({
        ...c.presets[0]?.values,
        lod,
        phase,
        direction: "right",
        emission: 2.3,
      });
      validateGalleryOverlays(raw);
      const m = bindMechanisms(raw);
      const controls = m.emissionControls ?? [];
      expect(controls).toHaveLength(3);
      const player = createInteractionPlayer(
        m.mechanisms,
        [],
        () => {},
        undefined,
        m.lightControls,
        undefined,
        m,
      );
      for (const color of ["red", "amber", "green"] as const) {
        const bank = controls.find((k) => k.path?.[1] === color);
        if (!bank) throw Error("Missing live lens");
        expect(bank.initial).toBe(state[color]);
        expect(bank.parts).toEqual(["head." + color + ".diffuser.lens"]);
        expect(
          raw.meshes.find((a) => a.material === "streetscape:finish." + color)?.emission,
        ).toBeCloseTo(2.3 * state[color]);
        player.target(bank, 0.45);
        player.advance(1);
        expect(player.read(bank).current).toBeCloseTo(0.45);
        for (const other of controls)
          if (other !== bank) expect(player.read(other).current).toBe(other.initial);
        player.initial();
        player.advance(1);
        expect(player.read(bank).current).toBe(bank.initial);
      }
    }
  }
  await expect(c.build({ ...c.presets[0]?.values, phase: "purple" })).rejects.toThrow();
  expect((await c.build({ ...c.presets[0]?.values, green: 0 })).emissionControls).toHaveLength(2);
}, 10000);
