import { describe, expect, it } from "vitest";
import {
  buildLevelCrossing,
  verifyLevelCrossing,
  levelCrossingBuilder,
} from "@scenurgy/routes-pack/rail/crossing";
import { checkJoin, routeFrame } from "@scenurgy/routes-pack/core";
import type { RoutePort } from "@scenurgy/routes-pack/core";
import {
  planRail,
  buildRail,
  railBuilder,
  verifyRailEdges,
  verifyRailJoin,
  railFields,
  railPorts,
  railPresets,
  railSection,
} from "@scenurgy/routes-pack/rail";

/** @param ports - Actual plan outputs. @param id - Required unique address.
 * @returns The exact end, not a fallback to a nearby junction. */
function at(ports: readonly RoutePort[], id: string) {
  const matches = ports.filter((p) => p.id === id);
  if (matches.length !== 1 || !matches[0]) throw new Error("Missing unique socket: " + id);
  return matches[0];
}
describe("Rail section and shared route planes", () => {
  it("admits every complete editable preset, without consulting its name", () => {
    for (const preset of railPresets) {
      expect(Object.keys(preset.values)).toHaveLength(railFields.length);
      const plan = planRail(preset.values);
      const n = plan.p.layout === "turnout" ? 3 : plan.p.layout === "line" ? 2 : 4;
      expect(plan.ports.filter((x) => x.surface === "rail")).toHaveLength(n);
      expect(plan.ports.filter((x) => x.surface === "deck")).toHaveLength(n);
    }
  });
  it.each([-1, 1])("lands both arcs in a reflected and rotated crossover (%s)", (sign) => {
    const plan = planRail(
      { layout: "crossover", gauge: 0.97, length: 27.1, spacing: sign * 6.71 },
      { origin: [-41, 1.3, 16], heading: 39.2 },
    );
    const chain = plan.runs.map(
      (run) => [routeFrame(run.path, 0), routeFrame(run.path, 1)] as const,
    );
    expect(chain[2]?.[0]).toEqual(chain[0]?.[0]);
    expect(chain[2]?.[1]).toEqual(chain[3]?.[0]);
    for (const j of [0, 1, 2]) {
      expect(chain[3]?.[1].center[j]).toBeCloseTo(chain[1]?.[1].center[j] ?? NaN, 8);
      expect(chain[3]?.[1].forward[j]).toBeCloseTo(chain[1]?.[1].forward[j] ?? NaN, 8);
    }
  });
  it("accepts non-stock gauge and paint changes but rejects a different inner gap at equal width", () => {
    const source = {
      length: 13.4,
      gauge: 0.97,
      bank: 2.3,
      bend: -24,
      rise: 0.67,
      sleeper: "steel",
    } as const;
    const a = railPorts(source),
      end = at(a, "main.end");
    const land = { origin: end.center, heading: -24 };
    const next = { ...source, bend: 7, bodyColor: 0x446688 };
    const b = railPorts(next, land);
    expect(checkJoin(end, at(b, "main.start")).ok).toBe(true);
    expect(checkJoin(at(a, "main.end.deck"), at(b, "main.start.deck")).ok).toBe(true);
    const wrong = { ...next, gauge: 1.07, overhang: 0.37 };
    expect(railSection(wrong).width).toBeCloseTo(end.width, 9);
    expect(checkJoin(end, at(railPorts(wrong, land), "main.start")).ok).toBe(false);
    expect(checkJoin(end, at(railPorts({ ...next, bank: 2.4 }, land), "main.start")).ok).toBe(
      false,
    );
  });
  it("rejects ambiguous, folding and incompatible requests rather than falling back to examples", () => {
    expect(() => planRail({ gauge: 1.23456 })).toThrow();
    expect(() => planRail({ layout: "turnout", angle: 0 })).toThrow();
    expect(() => planRail({ layout: "turnout", bend: 12 })).toThrow();
    expect(() => planRail({ layout: "crossover", spacing: 1 })).toThrow();
    expect(() => planRail({ layout: "diamond", angle: 6 })).toThrow();
    expect(() => planRail({ length: 4, bend: 150 })).toThrow();
    expect(() => planRail({ sleeperWidth: 0.55, pitch: 0.33 })).toThrow();
    expect(() => planRail({ infill: 4, rise: 1 })).toThrow();
    expect(() => planRail({ rise: 8, length: 5 })).toThrow();
  });
});
/** @param model - Actual resident draws. @param x - Lateral probe, m.
 * @param z - Longitudinal station, m. @returns First hit from above across
 * ALL indexed triangles, independently of builder offsets and slot order. */
function topHit(
  model: Pick<Awaited<ReturnType<typeof buildRail>>, "meshes">,
  x: number,
  z: number,
) {
  let best = -Infinity;
  let part = "";
  for (const mesh of model.meshes) {
    const at = (i: number, k: number) => mesh.positions[3 * (mesh.indices[i] ?? NaN) + k] ?? NaN;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const u = at(i, 0),
        v = at(i, 2),
        ax = at(i + 1, 0) - u,
        az = at(i + 1, 2) - v,
        bx = at(i + 2, 0) - u,
        bz = at(i + 2, 2) - v;
      const det = ax * bz - az * bx;
      if (Math.abs(det) < 1e-10) continue;
      const p = ((x - u) * bz - (z - v) * bx) / det,
        q = (ax * (z - v) - az * (x - u)) / det;
      if (p < 0 || q < 0 || p + q > 1) continue;
      const y = at(i, 1) * (1 - p - q) + p * at(i + 1, 1) + q * at(i + 2, 1);
      if (y > best) {
        best = y;
        part =
          mesh.surfaces?.find((s) => s.firstIndex <= i && i < s.firstIndex + s.indexCount)?.part ??
          "";
      }
    }
  }
  return { part, y: best };
}

describe("Resident rail surfaces", () => {
  it.each(railPresets)(
    "validates $name at all three levels, preserving physical contacts",
    async ({ values }) => {
      const product = await buildRail(values);
      let last = Infinity,
        bytes = Infinity;
      for (const lod of [0, 1, 2]) {
        const current = lod ? await buildRail({ ...values, lod }) : product;
        expect(current.ports).toEqual(product.ports);
        expect(current.digest).toBe(product.digest);
        expect(current.gaugeError).toBeLessThan(0.0001);
        expect(current.stats.triangles).toBeLessThan(last);
        expect(current.stats.bytes).toBeLessThan(bytes);
        expect(current.construction.attachments).toHaveLength(product.ports.length);
        expect(current.construction.colliders[0]).toMatchObject({
          response: "solid",
          shape: { kind: "mesh", digest: product.digest },
        });
        expect(current.meshes.length).toBeLessThan(18);
        // Independently recompute bytes, including the actual index width.
        expect(
          current.meshes.reduce(
            (sum, m) =>
              sum + m.positions.byteLength + (m.normals?.byteLength ?? 0) + m.indices.byteLength,
            0,
          ),
        ).toBe(current.stats.bytes);
        const slots = new Map<string, string>(
          current.construction.slots.map((s) => [s.id, s.part]),
        );
        for (const mesh of current.meshes) {
          expect(mesh.surfaces?.every((s) => slots.get(s.slot) === s.part)).toBe(true);
        }
        last = current.stats.triangles;
        bytes = current.stats.bytes;
      }
    },
  );
  it("picks individual ties, heads, a bolt and exposed ballast through material batching", async () => {
    const props = {
      length: 9,
      pitch: 0.6,
      headWidth: 0.08,
      gauge: 1.02,
      footRatio: 2,
      grit: 0,
      vegetation: 0,
    };
    const base = await buildRail(props);
    expect(topHit(base, 0.55, 0.3).part).toBe("rail.main.right.head");
    expect(topHit(base, -0.55, 0.3).part).toBe("rail.main.left.head");
    expect(topHit(base, 0.648, 0.3).part).toBe("rail.main.right.0.b.bolt");
    expect(topHit(base, 0.1, 0.3).part).toBe("rail.main.0.sleeper");
    expect(topHit(base, 0.1, 0.9).part).toBe("rail.main.1.sleeper");
    expect(topHit(base, 0.1, 0.6).part).toBe("rail.main.formation");
    expect(topHit(base, 0.1, 0.6).y).toBeCloseTo(-0.31, 6);
    const far = await buildRail({ ...props, lod: 2 });
    expect(topHit(far, 0.648, 0.3).part).toBe("rail.main.0.sleeper");
    expect(topHit(far, 0.55, 0.3).part).toBe("rail.main.right.head");
    const boarded = await buildRail({ ...props, infill: 2.4, plank: 0.3 });
    expect(topHit(boarded, 0, 4.55).part).toMatch(/centre\.\d+\.board/u);
    expect(topHit(boarded, 0.55, 4.55).part).toBe("rail.main.right.head");
  });
  it("joins a rotated, rising, banked, non-preset line to a different material across LODs", async () => {
    const props = {
      length: 14.6,
      rise: 0.73,
      bank: -3.7,
      gauge: 0.97,
      bend: 17.5,
      lighting: 1.65,
      grit: 0.35,
    };
    const a = await buildRail(props, { origin: [31.5, -1.2, 17.25], heading: 83 });
    const placement = { origin: at(a.ports, "main.end").center, heading: 100.5 };
    const b = await buildRail({ ...props, bend: -43, sleeper: "steel", lod: 2 }, placement);
    expect(verifyRailJoin(a, "main.end", b, "main.start").maxError).toBeLessThan(1e-4);
    const bad = await buildRail({ ...props, gauge: 1.07, overhang: 0.37 }, placement);
    expect(() => verifyRailJoin(a, "main.end", bad, "main.start")).toThrow(/gauge/u);
  });
  it("rejects real optical and contact seam errors despite intact declarations and caps", async () => {
    const model = await buildRail({ length: 8, grit: 0 });
    const changed = structuredClone(model.meshes);
    const heads = changed.find((m) => m.material === "routes:polish");
    if (!heads) throw new Error("Missing treads");
    // Alter only upward-facing triangles at the entrance, leaving all
    // coplanar cap edges and every claimed port and slot intact.
    for (let i = 1; i < heads.positions.length; i += 3)
      if ((heads.normals?.[i] ?? 0) > 0.9 && heads.positions[i + 1] === 0)
        heads.positions[i] = 0.003;
    expect(() => verifyRailEdges({ ...model, meshes: changed }, model.ports)).toThrow(
      /Unwitnessed/u,
    );
    const changedBed = model.contact.slice();
    for (let i = 1; i < changedBed.length; i += 3)
      if ((changedBed[i] ?? 0) < -0.6) changedBed[i] = -0.65;
    expect(() => verifyRailEdges({ ...model, contact: changedBed }, model.ports)).toThrow(
      /formation/u,
    );
    expect(() =>
      verifyRailEdges(
        model,
        model.ports.filter((p) => p.id !== "main.end.deck"),
      ),
    ).toThrow();
  });
  it("trims secondary heads at a right-angle diamond, retaining genuine flange gaps", async () => {
    const r = await buildRail({
      layout: "diamond",
      angle: -90,
      length: 16,
      gauge: 1.1,
      headWidth: 0.08,
      flangeway: 0.055,
    });
    expect(topHit(r, 0.59, 8.59).part).toBe("rail.main.right.head");
    expect(topHit(r, 0.66, 8.59).y).toBeLessThan(-0.01);
    expect(topHit(r, 0.76, 8.59).part).toMatch(/^rail\.cross\..+\.head$/u);
  });
  it("admits a left branch into an independently sampled line and reproduces retained geometry", async () => {
    const input = {
      layout: "turnout",
      length: 22,
      angle: -31,
      seed: 6407,
      sleeper: "steel",
      lighting: 0.95,
      gauge: 1.067,
    } as const;
    const a = await buildRail(input);
    const b = await buildRail(
      { length: 9, bend: 11, gauge: 1.067 },
      { origin: at(a.ports, "branch.end").center, heading: -31 },
    );
    expect(verifyRailJoin(a, "branch.end", b, "main.start").maxError).toBeLessThan(1e-4);
    const gallery = await railBuilder.build({
      ...railPresets[0]?.values,
      ...input,
      bank: 0,
      bend: 0,
      rise: 0,
      wear: 0.2,
    });
    expect(gallery.meshes.length).toBe(a.meshes.length);
    for (const [i, m] of a.meshes.entries()) {
      const actual = gallery.meshes[i];
      if (!actual) throw new Error("Missing Gallery batch");
      expect(Buffer.from(actual.positions.buffer).equals(Buffer.from(m.positions.buffer))).toBe(
        true,
      );
      expect(Buffer.from(actual.indices.buffer).equals(Buffer.from(m.indices.buffer))).toBe(true);
    }
  });
  it("honours cancellation, incompatible spans and impossible trestle seats", async () => {
    await expect(buildRail({}, {}, AbortSignal.abort())).rejects.toThrow();
    await expect(buildRail({ layout: "turnout", trestle: 8 })).rejects.toThrow(/bridge/u);
    await expect(buildRail({ trestle: 0.25 })).rejects.toThrow();
  });
});

describe("Real transverse landings and open flange recesses", () => {
  it.each(levelCrossingBuilder.presets)(
    "shows $name from its four residents, not a proxy",
    async ({ values }) => {
      expect(Object.keys(values)).toHaveLength(levelCrossingBuilder.fields.length);
      let previous = Infinity;
      for (const lod of [0, 1, 2]) {
        const m = await levelCrossingBuilder.build({ ...values, lod });
        const parts = new Set(
          m.meshes.flatMap((x) => x.surfaces?.map((s) => s.part.split(".")[0]) ?? []),
        );
        expect(parts).toEqual(new Set(["through", "deck", "east", "west"]));
        const triangles = m.meshes.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0);
        expect(triangles).toBeLessThan(previous);
        previous = triangles;
      }
    },
  );
  it.each([
    { kind: "road", section: { walkLeft: 1.8, walkRight: 0.6, lanes: 2, laneWidth: 3.3 } },
    {
      kind: "road",
      section: { walkLeft: 0, walkRight: 2.2, lanes: 1, laneWidth: 3.85, holes: 0.39 },
    },
    { kind: "walk", section: { width: 2.39, bond: 0.37, lift: 9, missing: 0.33 } },
    { kind: "walk", section: { width: 2.51, tiled: false, stock: "earth" } },
  ] as const)("reads back both emitted edges for $kind away from the origin", async (approach) => {
    const input = {
      approach,
      placement: { origin: [41, 5, -37], heading: -39.2 },
      station: 9.27,
      lengths: [9.11, 10.22],
      panel: "steel",
    } as const;
    let contacts: string[] | undefined;
    for (const lod of [0, 1, 2]) {
      const r = await buildLevelCrossing({
        ...input,
        rail: { length: 18.9, lod, seed: 58791, vegetation: 0.99, lighting: 2.35 },
      });
      const digests = Object.values(r.members).map((m) => m.digest);
      contacts ??= digests;
      expect(digests).toEqual(contacts);
      let bytes = 0;
      for (const piece of Object.values(r.members)) {
        expect(piece.construction.attachments).toHaveLength(piece.ports.length);
        const slots = new Map<string, string>(piece.construction.slots.map((s) => [s.id, s.part]));
        for (const mesh of piece.meshes) {
          expect(mesh.surfaces?.every((s) => slots.get(s.slot) === s.part)).toBe(true);
          bytes +=
            mesh.positions.byteLength + mesh.indices.byteLength + (mesh.normals?.byteLength ?? 0);
        }
      }
      expect(bytes).toBe(r.cost.bytes);
      expect(new Set(r.ports.map((p) => p.id)).size).toBe(r.ports.length);
      expect(r.report.edgeGap).toBeLessThan(0.0001);
      expect(r.report.railError).toBeLessThan(0.0001);
      expect(at(r.ports, "west.start").surface).toBe(approach.kind);
      expect(at(r.ports, "east.end").surface).toBe(approach.kind);
      expect(r.ports.filter((p) => p.surface === "walk")).toHaveLength(
        approach.kind === "road" && approach.section.walkLeft ? 4 : 2,
      );
      const half =
        approach.kind === "road"
          ? (approach.section.lanes * approach.section.laneWidth) / 2 + 0.25
          : approach.section.width / 2;
      expect(r.survey.lo).toBeCloseTo(
        -half - (approach.kind === "road" ? approach.section.walkRight : 0),
        8,
      );
      expect(r.survey.hi).toBeCloseTo(
        half + (approach.kind === "road" ? approach.section.walkLeft : 0),
        8,
      );
    }
  });
  it.each([0, 1, 2])(
    "preserves both head ribbons and all four grooves even at LOD %s",
    async (lod) => {
      const { members, survey, report } = await buildLevelCrossing({
        rail: { length: 16, gauge: 1.1, headWidth: 0.08, footRatio: 1.75, flangeway: 0.045, lod },
        station: 8,
        approach: { kind: "walk", section: { width: 2.6 } },
      });
      const { deck, west, through } = members;
      const geometry = { meshes: Object.values(members).flatMap((m) => m.meshes) };
      expect(topHit(geometry, 0, 8.07).part).toBe("insert.between.walk.panel");
      for (const sign of [-1, 1]) {
        expect(topHit(geometry, sign * 0.59, 8.07).part).toBe(
          sign < 0 ? "rail.main.left.head" : "rail.main.right.head",
        );
        for (const x of [0.53, 0.65]) {
          const floor = topHit(geometry, sign * x, 8.07).y;
          expect(Number.isFinite(floor)).toBe(true);
          expect(floor).toBeLessThan(-0.032);
        }
      }
      expect(report.clearance).toBeCloseTo(0.045, 7);
      expect(report.clearDepth).toBeCloseTo(0.032, 7);
      // A small closed box hides below the insert top. All its vertices
      // miss both grooves. Only clipping the full faces to the reserved
      // volume, not sparse picks or a regenerated recipe, detects it.
      const box = new Float32Array([
        0.24, -0.01, 7.7, 0.24, -0.01, 8.3, 0.92, -0.01, 8.3, 0.92, -0.01, 7.7, 0.24, -0.08, 7.7,
        0.24, -0.08, 8.3, 0.92, -0.08, 8.3, 0.92, -0.08, 7.7,
      ]);
      const faces = new Uint16Array([
        0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 3, 7, 0, 7, 4, 1, 0, 4, 1, 4, 5, 2, 1, 5, 2, 5, 6, 3,
        2, 6, 3, 6, 7,
      ]);
      const obstructed = new Float32Array(deck.contact.length + faces.length * 3);
      obstructed.set(deck.contact);
      faces.forEach((f, i) => {
        obstructed.set(box.subarray(3 * f, 3 * f + 3), deck.contact.length + 3 * i);
      });
      expect(() =>
        verifyLevelCrossing({ ...members, deck: { ...deck, contact: obstructed } }, survey),
      ).toThrow(/Blocked flangeway/u);
      const original = deck.meshes[0];
      if (!original) throw new Error("No optical crossing");
      const extra = { ...original, positions: box, indices: faces };
      expect(() =>
        verifyLevelCrossing(
          { ...members, deck: { ...deck, meshes: [...deck.meshes, extra] } },
          survey,
        ),
      ).toThrow(/Blocked flangeway/u);
      // Correct outer sockets cannot certify missing road contact or a
      // vanished internal rail span. Break only the resident, not its port.
      expect(() =>
        verifyLevelCrossing({ ...members, west: { ...west, meshes: [] } }, survey),
      ).toThrow(/Missing top edge/u);
      const subsidence = through.contact.slice();
      for (let i = 0; i < subsidence.length; i += 3) {
        if (
          Math.abs((subsidence[i + 2] ?? NaN) - 8) < 1 &&
          Math.abs((subsidence[i] ?? NaN) - 0.59) < 0.05 &&
          subsidence[i + 1] === 0
        )
          subsidence[i + 1] = -0.03;
      }
      expect(() =>
        verifyLevelCrossing({ ...members, through: { ...through, contact: subsidence } }, survey),
      ).toThrow(/Incomplete running head/u);
      expect(() => verifyLevelCrossing(members, { ...survey, depth: Number.NaN })).toThrow(
        /Invalid crossing survey/u,
      );
    },
  );
  it("charges two otherwise admissible detailed walks to one crossing budget", async () => {
    const input = {
      lengths: [25, 25],
      approach: { kind: "walk", section: { width: 2.85, block: 0.18, course: 0.19 } },
    } as const;
    await expect(buildLevelCrossing(input)).rejects.toThrow(
      /Combined crossing exceeds route budget/u,
    );
    const far = await buildLevelCrossing({ ...input, rail: { lod: 2 } });
    expect(far.cost.triangles).toBeLessThan(150000);
  }, 12000);
  it("rejects incomplete fits, missing seats, raised landings and cancelled builds", async () => {
    for (const rail of [
      { rise: 0.18 },
      { bend: -12 },
      { bank: 3 },
      { infill: 4 },
      { trestle: 4 },
      { layout: "turnout" as const },
      { flangeway: 0.02 },
    ]) {
      await expect(buildLevelCrossing({ rail })).rejects.toThrow();
    }
    await expect(buildLevelCrossing({ lengths: [7, 0.01] })).rejects.toThrow(/lengths/u);
    await expect(buildLevelCrossing({ station: 1 })).rejects.toThrow(/landing/u);
    await expect(
      buildLevelCrossing({ approach: { kind: "road", section: { curb: 0.14 } } }),
    ).rejects.toThrow(/flush/u);
    await expect(
      buildLevelCrossing({ approach: { kind: "walk", section: { width: 0.51 } } }),
    ).rejects.toThrow(/sleeper/u);
    await expect(
      buildLevelCrossing({ approach: { kind: "walk", section: { endWidth: 2.7 } } }),
    ).rejects.toThrow(/constant-width/u);
    await expect(
      buildLevelCrossing({ approach: { kind: "walk", section: { steps: 3, rise: 0.6 } } }),
    ).rejects.toThrow();
    await expect(buildLevelCrossing({}, AbortSignal.abort())).rejects.toThrow();
  });
});
