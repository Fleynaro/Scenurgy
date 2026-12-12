import { describe, expect, it } from "vitest";
import { buildModule, decodeLevel, planLevel } from "@scenurgy/levels-pack";
import { levelExamples } from "@scenurgy/levels-pack/examples";
import { discover, readSettings } from "../../../apps/client/gallery/catalog";

type Output = Awaited<ReturnType<typeof buildModule>>;

/** Cast a +Z ray, independently against the actual Float32 optical stream
 * and the dense collider, not the builder's parametric wall equation.
 * @param out - Validated resident result. @param x - World station.
 * @param y - Eye height. @returns Surface addresses and physical distances. */
function survey(out: Output, x: number, y: number) {
  const optical = new Set<string>(),
    physical = new Set<number>();
  const intersect = (p: Float32Array, a: number, b: number, c: number) => {
    const X = (i: number) => p[i] ?? NaN,
      Y = (i: number) => p[i + 1] ?? NaN,
      Z = (i: number) => p[i + 2] ?? NaN;
    const ux = X(b) - X(a),
      uy = Y(b) - Y(a),
      vx = X(c) - X(a),
      vy = Y(c) - Y(a);
    const det = ux * vy - vx * uy;
    if (Math.abs(det) < 1e-9) return;
    const u = ((x - X(a)) * vy - (y - Y(a)) * vx) / det,
      v = ((y - Y(a)) * ux - (x - X(a)) * uy) / det;
    if (u < 0 || v < 0 || u + v > 1) return;
    const z = Z(a) + (Z(b) - Z(a)) * u + (Z(c) - Z(a)) * v;
    if (z > 0) return z;
    return undefined;
  };
  for (const draw of out.mesh)
    for (const s of draw.surfaces ?? []) {
      const pointer = (i: number) => 3 * (draw.indices[i] ?? -1);
      for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i += 3)
        if (intersect(draw.positions, pointer(i), pointer(i + 1), pointer(i + 2)) !== undefined)
          optical.add(s.part);
    }
  for (let i = 0; i < out.contact.length; i += 9) {
    const z = intersect(out.contact, i, i + 3, i + 6);
    if (z !== undefined) physical.add(z);
  }
  return { optical: [...optical], physical: [...physical] };
}

/** @param unglazed - Remove panes without removing the surrounds. @returns A
 * straight unit with its first sweep from X=5 to X=7 and a two-metre bay. */
function probe(unglazed: number) {
  const plan = planLevel({
    rooms: [{ id: "a", at: [0, 0, 0], width: 10, shape: "box" }, { id: "z" }],
    links: [
      {
        id: "transit",
        from: "a",
        to: "z",
        bearing: 0,
        run: 6,
        width: 4,
        height: 4,
        profile: "square",
        endProfile: "square",
      },
    ],
    finish: {
      bay: 2,
      passageWindows: 1,
      windowBias: 1,
      windowSpan: 0.9,
      windowTaper: 0.5,
      windowSill: 0.25,
      windowHead: 0.75,
      alternateTaper: 1,
      unglazed,
      glass: 0.14,
    },
  });
  const r = plan.links[0];
  if (!r) throw Error("No test passage");
  return r;
}

describe("exterior sightlines", () => {
  it("removes both paint and contact at a through opening, with opposite tapers on successive bays", async () => {
    for (const unglazed of [0, 1]) {
      let digest = "";
      for (const lod of [0, 1, 2] as const) {
        const out = await buildModule(probe(unglazed), 61, lod);
        if (digest) expect(out.digest).toBe(digest);
        digest = out.digest;
        // No backplate, opaque service panel, or extra collider in the centre.
        const a = survey(out, 6.04, 1.94);
        expect(a.optical).toEqual(unglazed ? [] : ["link.transit.bay.0.right.pane.0.0"]);
        expect(a.physical).toEqual(unglazed ? [] : [2]);
        expect(survey(out, 6.6, 2.8).optical).toContain("link.transit.bay.0.right.right");
        expect(survey(out, 8.6, 1.2).optical).toContain("link.transit.bay.1.right.right");
        expect(survey(out, 6.6, 1.2).physical).toEqual(a.physical);
        expect(survey(out, 8.6, 2.8).physical).toEqual(a.physical);
        expect(survey(out, 6.04, 0.7).physical).toEqual([2]);
        expect(out.construction.parts.some((p) => p.id.includes(".left.pane."))).toBe(false);
        const pane = out.construction.slots.find((s) => s.part.endsWith("right.pane.0.0"));
        expect(pane?.optical).toEqual(
          unglazed ? undefined : { kind: "transmissive", transmittance: 0.86 },
        );
      }
    }
  });
  it("preserves reveal stations on a rising arch-to-square flight and checks each glazed light", async () => {
    const request = decodeLevel(
      JSON.stringify({
        rooms: [{ id: "start" }, { id: "end" }],
        links: [
          {
            id: "arc",
            from: "start",
            to: "end",
            rise: 2.42,
            run: 13,
            turn: -43.5,
            stairs: true,
            profile: "arch",
            endProfile: "square",
            finish: {
              windowBias: -1,
              passageWindows: 1,
              windowTaper: -0.4,
              transoms: 2,
              mullions: 1,
              overgrowth: 0.63,
            },
          },
        ],
      }),
    );
    const r = planLevel(request, 613).links[0];
    if (!r) throw Error();
    const low = await buildModule(r, 613, 2),
      near = await buildModule(r, 613, 0);
    expect(near.digest).toBe(low.digest);
    expect(near.construction.attachments).toEqual(low.construction.attachments);
    expect(low.construction.slots.filter((s) => s.substance === "levels:glass")).toHaveLength(
      6 * r.steps,
    );
    expect(low.construction.parts.some((p) => p.id.includes("right.pane."))).toBe(false);
    expect(near.stats.triangles).toBeGreaterThan(low.stats.triangles);
    for (const x of [
      { mullions: 1.2 },
      { transoms: 5 },
      { windowSill: 0.51 },
      { windowBias: 1.1 },
      { unglazed: -1 },
    ])
      expect(() => decodeLevel(JSON.stringify({ finish: x }))).toThrow();
  });
  it("keeps both historical v1 resident digests and the exact Models file schema readable", async () => {
    const sample = levelExamples[0];
    if (!sample) throw Error();
    const plan = planLevel(sample.intent),
      room = plan.rooms[0],
      link = plan.links[0];
    if (!room || !link) throw Error();
    expect((await buildModule(room, plan.seed, 0)).recipe.digest).toBe(
      "596bb7c13c177bb1f668f61779438917239653ec9fa012e8662c723db73a1498",
    );
    expect((await buildModule(link, plan.seed, 0)).recipe.digest).toBe(
      "a9e3b34a6bb5bf4e29082d6207d616b28a1524c9598a10edcbba0ece717a8a68",
    );
    const { catalog } = await discover({
      "asset-packs/levels/gallery.ts": () => import("@scenurgy/levels-pack/gallery"),
    });
    const card = catalog.items.find((c) => c.id === "corridor");
    const current = card?.presets[0]?.values,
      prior = card?.previousSettings?.[0];
    if (!card || !current || !prior) throw Error();
    const original = Object.fromEntries(prior.fields.map((f) => [f.key, current[f.key]]));
    const file = { builder: card.key, version: 1, values: original };
    expect(readSettings(card, file)).toEqual(current);
    expect(() => readSettings(card, { ...file, values: { ...original, extra: 7 } })).toThrow();
  });
});
