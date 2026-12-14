import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { rotateVector, validateBuiltAsset } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { profiles, section, type Socket } from "@scenurgy/levels-pack";
import {
  buildTurboliftCabin,
  buildTurboliftLobby,
  buildTurboliftShaft,
  planTurboliftLobby,
  planTurboliftShaft,
  turboliftBudget,
  turboliftGallery,
  turboliftSymbols,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/turbolifts";

type Bank = Awaited<ReturnType<typeof buildTurboliftLobby>>;
const seam: Socket = {
  at: [15.48, 2.63, -24.8],
  yaw: 0.725,
  width: 4.208,
  height: 3.812,
  profile: "chamfer",
  via: "transfer",
};

/** Project actual triangles into the approach or deck plane. The probes
 * read neither labels nor declared bounds; a hidden physical blocker or
 * a visual cap over an empty collider has to fail separately. */
function probe(bank: Bank, mode: "contact" | "optics", floor = false) {
  const socket = bank.entry.socket,
    c = Math.cos(socket.yaw),
    s = Math.sin(socket.yaw);
  const batches =
    mode === "optics" ? bank.complete : [{ positions: bank.contact, indices: undefined }];
  const spans: {
    a: { x: number; y: number; d: number };
    u: number;
    v: number;
    l: number;
    h: number;
    det: number;
    db: number;
    de: number;
    part: string;
    slot: string;
  }[] = [];
  for (const batch of batches) {
    const { positions: P, indices: I } = batch;
    const ranges = "surfaces" in batch ? batch.surfaces : undefined;
    let cursor = 0;
    const corner = (i: number) => {
      const t = (I?.[i] ?? i) * 3;
      const dx = (P[t] ?? NaN) - socket.at[0],
        y = (P[t + 1] ?? NaN) - socket.at[1],
        dz = (P[t + 2] ?? NaN) - socket.at[2];
      const x = s * dx - c * dz,
        d = -c * dx - s * dz;
      return floor ? { x, y: d, d: -y } : { x, y, d };
    };
    for (let i = 0; i < (I?.length ?? P.length / 3); i += 3) {
      const a = corner(i),
        b = corner(i + 1),
        e = corner(i + 2);
      const u = b.x - a.x,
        v = b.y - a.y,
        l = e.x - a.x,
        h = e.y - a.y;
      const det = u * h - l * v;
      while (ranges && i >= (ranges[cursor + 1]?.firstIndex ?? Infinity)) cursor++;
      const part = ranges?.[cursor]?.part ?? "",
        slot = ranges?.[cursor]?.slot ?? "";
      if (Math.abs(det) > 1e-9)
        spans.push({ a, u, v, l, h, det, db: b.d - a.d, de: e.d - a.d, part, slot });
    }
  }
  return (x: number, y: number, start = -0.2, onNearest?: (part: string, slot: string) => void) => {
    let hit = Infinity;
    for (const { a, u, v, l, h, det, db, de, part, slot } of spans) {
      const q = x - a.x,
        t = y - a.y;
      const k = (q * h - l * t) / det,
        j = (u * t - q * v) / det;
      if (k < -0.000001 || j < -0.000001 || k + j > 1.000001) continue;
      const d = a.d + k * db + j * de;
      if (d >= start && d < hit) {
        hit = d;
        onNearest?.(part, slot);
      }
    }
    return hit;
  };
}

/** Exercise the real SDK validation instead of trusting the preset counters. */
function validate(bank: Bank, level: number) {
  const digest = "4".repeat(64);
  return validateBuiltAsset(
    {
      provider: parseSymbol("star-wars:lift.fixture", ""),
      digest,
      recipeVersion: 1,
      catalog: digest,
      packageDigest: digest,
      dependencyFingerprint: digest,
      construction: bank.construction,
    },
    {
      recipe: digest,
      level,
      schemaVersion: 1,
      geometry: bank.complete.map((m, i) => {
        if (!m.normals || !m.surfaces) throw Error("Incomplete map");
        return {
          id: parseLocalId("draw." + String(i), ""),
          positions: m.positions,
          indices: m.indices,
          normals: m.normals,
          mapping: { kind: "triplanar", metresPerUnit: 1 },
          surfaces: m.surfaces,
        };
      }),
    },
    turboliftBudget,
  );
}

it("has two solid leaves and one continuous walkable route into a real, roofed car", async () => {
  const bank = await buildTurboliftLobby();
  expect(bank.bays.map((b) => b.open)).toEqual([false, false, true]);
  expect(bank.entry.socket).toMatchObject({
    width: 4.2,
    height: 3.8,
    profile: "chamfer",
    at: [0, 0, 0],
  });
  for (const mode of ["contact", "optics"] as const) {
    const hit = probe(bank, mode);
    for (const base of [-5.09, 0, 5.09])
      for (const x of [-0.83, 0, 0.79])
        for (const y of [0.071, 1.47, 2.52]) {
          const depth = hit(base + x, y, 5.8);
          if (base === 5.09) {
            expect(depth).toBeGreaterThan(11.37);
            expect(depth).toBeLessThan(11.46);
          } else {
            expect(depth).toBeGreaterThan(6.93);
            expect(depth).toBeLessThan(7.0);
          }
        }
  }
  const floor = probe(bank, "contact", true);
  for (const d of [0, 0.15, 5.2, 6.799, 6.801, 6.97, 7.138, 7.141, 9.1, 11.4])
    for (const x of [-0.92, 0, 0.93]) expect(floor(5.09 + x, d, -1.5)).toBeCloseTo(0, 5);
});

for (const profile of profiles)
  it(
    "fits a rotated, unquantized Levels " + profile + " aperture without clipping its contour",
    async () => {
      const origin = { ...seam, profile };
      const bank = await buildTurboliftLobby(1, {}, origin);
      expect(bank.entry.socket).toEqual(origin);
      expect(planTurboliftLobby(bank.c, origin).entry.socket).toEqual(origin);
      const axis = rotateVector([1, 0, 0], bank.entry.port.pose.rotation);
      expect(axis[0]).toBeCloseTo(Math.cos(seam.yaw), 10);
      expect(axis[2]).toBeCloseTo(Math.sin(seam.yaw), 10);
      const points = section(origin);
      for (const mode of ["contact", "optics"] as const) {
        const ray = probe(bank, mode);
        for (const [x, y] of points.slice(1, points.length / 2 - 1)) {
          expect(ray(x * 0.94, y)).toBeGreaterThan(1);
          expect(ray(x - 0.123, y)).toBeCloseTo(0, 4);
        }
        expect(ray(0.29, origin.height + 0.082)).toBeCloseTo(0, 4);
      }
      const floor = probe(bank, "contact", true);
      expect(floor(0.45, 0.015, -1)).toBeCloseTo(0, 4);
    },
  );

it("builds continuous wells with one cabin and real, separately attachable storey openings", async () => {
  const stack = await buildTurboliftShaft(
    0,
    { bays: 2, landingCount: 3, dockedLevel: 2, dockedBay: 1, deckRise: 9.8, tail: 5 },
    seam,
  );
  expect(stack.mouths).toHaveLength(3);
  expect(stack.bays.filter((b) => b.docked).map((b) => b.id)).toEqual(["landing.2.bay.1"]);
  expect(stack.construction.attachments).toEqual(stack.mouths.map((m) => m.port));
  const wall = probe(stack, "contact"),
    floor = probe(stack, "contact", true);
  for (let l = 0; l < 3; l++) {
    const h = l * 9.8;
    expect(stack.mouths[l]?.port).toMatchObject({
      id: "landing." + String(l + 1) + ".entry",
      required: true,
      contract: "levels:Passage",
      version: 1,
      pose: { position: [seam.at[0], seam.at[1] + h, seam.at[2]] },
    });
    expect(wall(0, h + 1.6)).toBeGreaterThan(5);
    expect(wall(-2.545, h + 1.6, 1)).toBeCloseTo(l === 1 ? 11.44 : 6.9768, 4);
    expect(wall(2.545, h + 1.6, 1)).toBeCloseTo(6.9768, 4);
    expect(floor(0.512, 0.04, -h - 1)).toBeCloseTo(-h, 4);
  }
  // The unoccupied second shaft has no pasted duplicate cabin floors.
  expect(floor(2.545, 9, -22)).toBeCloseTo(5.24, 4);
  expect(wall(1, 7.946)).toBeCloseTo(6.8, 4);
});

it("seals a docked car when requested, and never opens a missing car", async () => {
  for (const c of [{ dockedBay: 0 }, { dockedBay: 2, dockedOpen: false }]) {
    const bank = await buildTurboliftLobby(1, c);
    expect(bank.bays.some((b) => b.open)).toBe(false);
    expect(bank.bays.some((b) => b.docked)).toBe(c.dockedBay !== 0);
    for (const mode of ["contact", "optics"] as const) {
      const ray = probe(bank, mode);
      for (const x of [-5.09, 0, 5.09]) expect(ray(x, 0.935, 5)).toBeCloseTo(6.977, 2);
    }
  }
});
it("exposes true standalone cabin controls and a real Levels portal, not a fake backing wall", async () => {
  const cabin = await buildTurboliftCabin();
  const parts = new Set<string>(cabin.construction.parts.map((x) => x.id));
  for (const id of [
    "level.legend",
    "activate.legend",
    "wall.0.light.2.blades",
    "overhead.oval",
    "ring",
  ])
    expect(parts.has("landing.1.bay.1.car." + id)).toBe(true);
  for (const mode of ["contact", "optics"] as const) {
    const ray = probe(cabin, mode);
    expect(ray(0.24, 0.985)).toBeGreaterThan(4.2);
    expect(ray(1.74, 1.42)).toBeLessThan(0.114);
  }
  const bare = await buildTurboliftCabin(0, { legends: false, rows: 2, slats: 2 });
  expect(bare.construction.parts.some((p) => p.id.endsWith(".legend"))).toBe(false);
  expect(bare.contact).toEqual(cabin.contact);
  expect(bare.facts["Intact triangles"]).toBeLessThan(cabin.facts["Intact triangles"]);
});

for (const build of [buildTurboliftCabin, buildTurboliftLobby, buildTurboliftShaft]) {
  it(
    "validates the full SDK mesh, semantic vocabulary and invariant contact at all LODs for " +
      build.name,
    async () => {
      const bank = await build(),
        known = new Set(turboliftSymbols.map((k) => k.id));
      expect(bank.construction.parts.every((k) => known.has(k.type))).toBe(true);
      expect(
        bank.construction.slots.every(
          (k) => known.has(k.substance) && known.has(k.appearance) && k.optical.kind === "opaque",
        ),
      ).toBe(true);
      const digest = createHash("sha256").update(bank.contact).digest("hex");
      expect(bank.construction.colliders).toMatchObject([
        { response: "solid", shape: { kind: "mesh", digest } },
      ]);
      let triangles = Infinity,
        bytes = Infinity;
      for (const lod of [0, 1, 2] as const) {
        const art = lod === 0 ? bank : await build(lod);
        const report = validate(art, lod);
        expect(report.bytes).toBeLessThan(bytes);
        expect(report.triangles).toBeLessThan(triangles);
        ({ bytes, triangles } = report);
        expect(art.contact).toEqual(bank.contact);
        expect(art.construction.attachments).toEqual(bank.construction.attachments);
      }
      const peeled = await build(0, { cutaway: true });
      expect(peeled.complete).toEqual(bank.meshes);
      expect(peeled.meshes.length).toBeLessThan(bank.meshes.length);
      expect(peeled.contact).toEqual(bank.contact);
    },
  );
}

it("bounds extreme width, station count and detailed ornament independently of the example set", async () => {
  const huge = await buildTurboliftShaft(0, {
    bays: 5,
    landingCount: 3,
    doorWidth: 3.2,
    doorHeight: 3.7,
    doorRadius: 0.24,
    portalWidth: 9,
    portalHeight: 7,
    rows: 4,
    slats: 8,
    grilleCount: 14,
    arrows: 8,
    pitch: 0.7,
    strokes: 42,
    lobbyDepth: 12,
    carDepth: 7,
    returnWidth: 1.4,
    spacing: 1.8,
    deckRise: 24,
    dockedBay: 4,
    dockedLevel: 3,
    headroom: 4,
    tail: 14,
  });
  expect(validate(huge, 0).triangles).toBeLessThan(turboliftBudget.maxTriangles);
  expect(huge.bays).toHaveLength(15);
  const small = await buildTurboliftShaft(0, {
    landingCount: 3,
    bays: 1,
    deckRise: 8.4,
    headroom: 1.9,
    returnWidth: 0.8,
    doorHeight: 2.3,
    doorWidth: 3.2,
    portalWidth: 2,
    portalHeight: 2.3,
    doorRadius: 0.24,
    carDepth: 3.4,
    lobbyDepth: 4,
    rows: 4,
  });
  expect(validate(small, 0).triangles).toBeLessThan(huge.facts["Intact triangles"]);
});
it("rejects incompatible seams and unresolved car addresses before emitting contact", () => {
  expect(() => planTurboliftLobby({ profile: "round" }, seam)).toThrow(/adapter/);
  expect(() => planTurboliftLobby({ portalWidth: 4.2 }, seam)).toThrow(/adapter/);
  expect(() => planTurboliftLobby({}, { ...seam, yaw: NaN })).toThrow(/adapter/);
  expect(() => planTurboliftShaft({ bays: 2, dockedBay: 3 })).toThrow(/existing/);
  expect(() => planTurboliftShaft({ landingCount: 1, dockedLevel: 3 })).toThrow(/existing/);
  expect(() => planTurboliftLobby({ bays: 1.5 })).toThrow();
});
it("builds every browser preset through its own checked controls", async () => {
  expect(turboliftGallery.map((c) => c.id)).toEqual([
    "invisible-hand-turbolift-lobby",
    "invisible-hand-turbolift-cabin",
    "invisible-hand-turbolift-shaft",
  ]);
  for (const card of turboliftGallery) {
    expect(card.presets.length).toBeGreaterThanOrEqual(3);
    for (const example of card.presets) {
      const built = await card.build(example.values);
      expect(built.meshes.length).toBeGreaterThan(0);
    }
  }
});

it("distinguishes open-car, call-button and repeated header hits without peeking through a shut hatch", async () => {
  for (const lod of [0, 1, 2] as const) {
    const bank = await buildTurboliftLobby(lod);
    const hit = probe(bank, "optics");
    const pick = (x: number, y: number) => {
      let best = { part: "", slot: "" };
      hit(x, y, 2, (part, slot) => {
        best = { part, slot };
      });
      return best;
    };
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 5.09,
        id = "landing.1.bay." + String(i + 1);
      expect(pick(x - 1.635, 1.379)).toEqual({ part: id + ".call.2", slot: id + ".call.2.red" });
      expect(pick(x, 4.28).part).toBe(id + ".arrow");
    }
    expect(pick(-5.09 - 0.31, 0.371).part).toBe("landing.1.bay.1.left");
    expect(pick(5.09 + 0.08, 1.12).part).toMatch(/^landing\.1\.bay\.3\.car\.wall\.2/);
    const sealed = probe(await buildTurboliftLobby(lod, { dockedOpen: false }), "optics");
    let hidden = "";
    sealed(5.09 + 0.08, 1.12, 2, (part) => {
      hidden = part;
    });
    expect(hidden).toMatch(/^landing\.1\.bay\.3\.(left|right|lock)$/);
  }
});
