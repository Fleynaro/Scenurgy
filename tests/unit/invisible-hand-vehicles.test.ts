import { createHash } from "node:crypto";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { bindMechanisms } from "../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../apps/client/gallery/interactions/player";
import { expect, it } from "vitest";
import { rotateVector, validateBuiltAsset } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";

import {
  buildVultureDroid,
  placeVultureDroid,
  vultureDroidSymbols,
  vultureDroidGallery,
  decodeVultureDroid,
} from "@scenurgy/star-wars-pack/spacecraft/vulture-droid";
import {
  buildMtt,
  placeMtt,
  mttSymbols,
  mttGallery,
  decodeMtt,
  inspectMttSurvey,
} from "@scenurgy/star-wars-pack/vehicles/mtt";

type Bank = Awaited<ReturnType<typeof buildMtt>>;

/** Project actual triangles into the front or deck plane. The probes
 * read neither labels nor declared bounds; a hidden physical blocker or
 * a visual cap over an empty collider has to fail separately. */
function probe(
  bank: Bank,
  mode: "contact" | "optics",
  floor = false,
  view: "front" | "stern" | "port" | "starboard" = "front",
) {
  const batches =
    mode === "optics" ? bank.meshes : [{ positions: bank.contact, indices: undefined }];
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
      const x = P[t] ?? NaN,
        y = P[t + 1] ?? NaN,
        d = -(P[t + 2] ?? NaN);
      if (view === "stern") return { x, y, d: -d };
      if (view === "starboard") return { x: -d, y, d: -x };
      if (view === "port") return { x: -d, y, d: x };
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
  return (x: number, y: number, start = -100, onNearest?: (part: string, slot: string) => void) => {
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
      provider: parseSymbol("star-wars:vehicle.fixture", ""),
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
      geometry: bank.meshes.map((m, i) => {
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
    { maxTriangles: 36000, maxBytes: 2600000, maxRecords: 4096 },
  );
}

/** Independently check positions and proxy vertices, not just their
 * advertised dimensions. A valid support has both streams on Y=0. */
function envelope(out: Bank, y = 0) {
  const { min, max } = out.construction.bounds;
  for (const arrays of [out.meshes.map((m) => m.positions), [out.contact]]) {
    let low = Infinity;
    for (const a of arrays)
      for (let i = 0; i < a.length; i++) {
        const v = a[i] ?? NaN,
          d = (i % 3) as 0 | 1 | 2;
        if (!Number.isFinite(v) || v < min[d] || v > max[d])
          throw Error("Invalid extent on axis " + String(d) + ": " + String(v));
        if (d === 1) low = Math.min(v, low);
      }
    expect(low).toBeCloseTo(y, 5);
  }
}

for (const [name, make, place, symbols, card] of [
  ["vulture", buildVultureDroid, placeVultureDroid, vultureDroidSymbols, vultureDroidGallery],
  ["mtt", buildMtt, placeMtt, mttSymbols, mttGallery],
] as const) {
  it(
    name + ": real draws, optical ranges, support mesh and SDK ports survive all LODs",
    async () => {
      const all = new Set(symbols.map((s) => s.id));
      const near = await make();
      let count = Infinity;
      for (const lod of [0, 1, 2] as const) {
        const out = await make(lod);
        envelope(out);
        const report = validate(out, lod);
        expect(report.triangles).toBe(out.facts.Triangles);
        expect(report.triangles).toBeLessThan(count);
        count = report.triangles;
        expect(out.meshes.length).toBeLessThanOrEqual(12);
        const { construction: c } = out;
        expect(c.attachments).toEqual([near.port]);
        expect(c.parts.every((p) => all.has(p.type))).toBe(true);
        expect(c.slots.every((s) => all.has(s.substance) && all.has(s.appearance))).toBe(true);
        expect(c.colliders).toEqual(near.construction.colliders);
        expect(out.contact.length % 9).toBe(0);
        const proxy = c.colliders[0];
        if (proxy?.response !== "solid") throw Error("Expected a solid hull");
        expect(proxy.shape).toEqual({
          kind: "mesh",
          digest: createHash("sha256").update(out.contact).digest("hex"),
        });
        expect(c.attachments[0]).toMatchObject({
          id: name + ".mount",
          part: name,
          required: true,
          version: 1,
          contract: "star-wars:hand.deckMount",
          pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
        });
      }
    },
  );
  it(
    name + ": position, scale and positive yaw apply once to both triangle streams and socket",
    async () => {
      const source = await make(1, { standHeight: 0.89 });
      const p = [6, 2.35, -16] as const;
      const root = "deck.right.2";
      const result = await place(root, p, Math.PI / 2, 1, { standHeight: 0.89, scale: 0.5 });
      envelope(result, p[1]);
      validate(result, 1);
      expect(result.port).toMatchObject({ id: root + ".mount", part: root, pose: { position: p } });
      const z = rotateVector([0, 0, 1], result.port.pose.rotation);
      expect(z[0]).toBeCloseTo(1, 10);
      expect(z[2]).toBeCloseTo(0, 10);
      expect(result.extent).toEqual(source.extent.map((n) => n / 2));
      expect(
        result.meshes.every((m) =>
          m.surfaces?.every((s) => s.part.startsWith(root + ".") && s.slot.startsWith(root + ".")),
        ),
      ).toBe(true);
      const base = [source.contact, ...source.meshes.map((m) => m.positions)];
      const posed = [result.contact, ...result.meshes.map((m) => m.positions)];
      let error = 0;
      for (const [i, a] of base.entries()) {
        const b = posed[i];
        if (!b) throw Error("Missing draw");
        expect(b.length).toBe(a.length);
        for (let j = 0; j < a.length; j += 3) {
          error = Math.max(
            error,
            Math.abs((b[j] ?? NaN) - p[0] - 0.5 * (a[j + 2] ?? NaN)),
            Math.abs((b[j + 1] ?? NaN) - p[1] - 0.5 * (a[j + 1] ?? NaN)),
            Math.abs((b[j + 2] ?? NaN) - p[2] + 0.5 * (a[j] ?? NaN)),
          );
        }
      }
      expect(error).toBeLessThan(2e-6);
    },
  );
  it(
    name + ": all editable examples and independent range extrema fit their measured envelope",
    async () => {
      const sets = card.presets.map((p) => p.values);
      for (const side of ["min", "max"] as const) {
        const patch = Object.fromEntries(
          card.fields.map((f) => {
            if (f.kind !== "range") throw Error("Expected independent numeric controls");
            return [f.key, f[side]];
          }),
        );
        sets.push(patch);
      }
      for (const patch of sets)
        for (const lod of [0, 1, 2] as const) {
          const model = await make(lod, patch);
          envelope(model);
          validate(model, lod);
          const gallery = await card.build({ ...patch, lod });
          expect(gallery.facts).toEqual(model.facts);
        }
    },
  );
  it(name + ": repainting the surface alone cannot distort the collision hull", async () => {
    const base = await make(),
      repaint = await make(0, {
        shellTint: 0x225389,
        lightTint: 0x2e2917,
        glow: 2.15,
        gloss: 1,
        wear: 0.9,
      });
    const digest = (bank: Bank) =>
      bank.meshes.map((m) =>
        createHash("sha256").update(m.positions).update(m.indices).digest("hex"),
      );
    expect(digest(base)).toEqual(digest(repaint));
    expect(base.meshes.map((m) => m.color)).not.toEqual(repaint.meshes.map((m) => m.color));
    expect(base.construction.colliders).toEqual(repaint.construction.colliders);
    const wide = await make(0, { padWidth: 1.31, padLength: 1.4 });
    expect(base.construction.colliders).not.toEqual(wide.construction.colliders);
  });
}

it("separates all four lobes and leaves the slot in front of each centre hub empty", async () => {
  for (const lod of [0, 1, 2] as const) {
    const ship = await buildVultureDroid(lod);
    expect(ship.extent).toEqual([5.75, 1.86, 6.96]);
    for (const mode of ["contact", "optics"] as const) {
      const ray = probe(ship, mode);
      for (const x of [-2.435, 2.435]) {
        expect(ray(x, 0.93)).toBeGreaterThan(-1.1);
        expect(ray(x, 0.93)).toBeLessThan(-0.3);
        expect(ray(x, 0.395)).toBeLessThan(-1.05);
        expect(ray(x, 1.465)).toBeLessThan(-1.05);
        expect(ray(x, 0.012)).toBeCloseTo(-0.365, 4);
      }
    }
    // The mirrored red lenses must actually be visible from above, not
    // only present as hidden triangles underneath the head.
    const upper = probe(ship, "optics", true);
    for (const k of [-1, 1]) {
      let owner = "",
        slot = "";
      upper(0.142 * k, -0.11, -10, (part, s) => {
        owner = part;
        slot = s;
      });
      expect(owner).toBe("vulture.dome." + (k < 0 ? "port" : "starboard"));
      expect(slot).toBe(owner + ".light");
    }
  }
});

it("preserves the measured source strip inventory and replaces only the sealed front fan", async () => {
  const report = await inspectMttSurvey();
  expect(report.digest).toBe(report.stockDigest);
  expect(report.stockDigest).toBe(
    "031637a0b4ac6999202e0ea78d7bfdfb55e042dcb0ebd6bd4394ec2d57aee528",
  );
  expect(report.vertexCount).toBe(4820);
  expect(report.triangles).toBe(4353 - 21);
  expect(report.hatchCorners).toBe(20);
  expect(report.apertureCorners).toBe(23);
  expect(report.bytes).toBe(141672);
});

it("keeps the moving relief, the measured cheek caps, actual recess and eight pads distinct", async () => {
  for (const lod of [0, 1, 2] as const) {
    const ship = await buildMtt(lod);
    expect(ship.extent[2]).toBe(35.94);
    expect(ship.extent[1]).toBeCloseTo(10.54, 8);
    const front = probe(ship, "optics"),
      hit = probe(ship, "contact");
    let owner = "";
    const pick = (name: string) => {
      owner = name;
    };
    expect(front(0.04, 5.37, -50, pick)).toBeCloseTo(-12.605, 1);
    expect(owner).toBe("mtt.nose.lid.crest");
    // Enter from behind the cover. Neither a duplicate cap nor an invisible
    // contact blocker may obscure the three metre deep service recess.
    expect(front(0.02, 4.54, -12, pick)).toBeCloseTo(-9.6, 4);
    expect(owner).toBe("mtt.nose.bay");
    expect(hit(0.02, 4.54, -12)).toBeCloseTo(-9.6, 4);
    for (const k of [-1, 1]) {
      expect(front(k * 3.9, 1.23, -50, pick)).toBeCloseTo(-14.12, 1);
      expect(owner).toBe("mtt." + (k < 0 ? "port" : "starboard") + ".cheek.cap");
      expect(hit(k * 3.9, 1.23)).toBeCloseTo(front(k * 3.9, 1.23), 5);
      for (const x of [1.92, 5.42]) expect(front(k * x, 0.045)).toBeCloseTo(hit(k * x, 0.045), 5);
    }
    const support = ship.construction.parts.filter((p) => p.type === "star-wars:mtt.part.landing");
    expect(support).toHaveLength(8);
  }
});

it("opens the bow before either telescopic stage, leaving its cradle stationary at every LOD", async () => {
  const p = { scale: 0.58, standHeight: 1.1, length: 29.4, riseRatio: 1.197, rackTravel: 3.32 };
  for (const lod of [0, 1, 2] as const) {
    const model = await mttGallery.build({ ...p, lod });
    const motion = model.mechanisms?.controls.find((c) => c.id === "cargo-bay");
    if (!motion) throw Error("Missing cargo mechanism");
    const rows = motion.outputs;
    const get = (part: string) => rows.find((o) => o.part === "mtt.nose." + part);
    const cover = get("lid"),
      carrier = get("rack"),
      guide = get("glide.port");
    if (cover?.kind !== "hinge" || guide?.kind !== "translate" || carrier?.kind !== "translate")
      throw Error("Missing ordered strokes");
    expect(get("lid.crest")).toEqual({ ...cover, part: "mtt.nose.lid.crest" });
    expect(cover.pivot[1]).toBeCloseTo((6.68 + p.standHeight) * p.riseRatio * p.scale, 7);
    expect(cover.radians).toBeLessThan(-1);
    expect(cover.phase?.[1]).toBe(carrier.phase?.[0]);
    expect(carrier.phase).toEqual(guide.phase);
    expect(carrier.delta[2]).toBeCloseTo(((p.rackTravel * p.length) / 35.94) * p.scale, 6);
    expect(guide.delta[2]).toBeCloseTo(carrier.delta[2] * 0.5, 6);
    expect(rows.every((x) => !x.part.includes(".bay") && !x.part.includes(".hinge"))).toBe(true);
  }
});

it("moves the painted cover as one complete piece and clears the loading path in Models", async () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    for (const [lod, patch] of [
      [0, { standHeight: 1.2, rackTravel: 4.1 }],
      [1, { length: 24, riseRatio: 1.36, lidWidth: 3.1 }],
      [2, { length: 42, riseRatio: 0.86, lidWidth: 4.81 }],
    ] as const) {
      const model = bindMechanisms(await mttGallery.build({ ...patch, lod }));
      const draws = model.meshes.map((source) => ({ source, mesh: new Mesh(source.part, scene) }));
      const player = createInteractionPlayer(model.mechanisms, draws, () => {});
      const control = player.controlForPart("mtt.nose.lid");
      if (!control) throw Error("No visible cover control");
      const find = (name: string) => {
        const row = draws.find(({ source }) =>
          source.surfaces?.some((r) => r.part === "mtt.nose." + name),
        );
        if (!row) throw Error("Missing displayed surface: " + name);
        return row.mesh;
      };
      const rack = find("rack"),
        slide = find("glide.port"),
        cover = find("lid");
      const p = decodeMtt({ ...patch, lod });
      const tip = new Vector3(0, (4.815 + p.standHeight) * p.riseRatio, (12.7 * p.length) / 35.94);
      const projected = () => Vector3.TransformCoordinates(tip, cover.computeWorldMatrix(true));
      player.target(control, 1);
      player.advance(1.35); // 81 of 150 ticks: fully open before translation.
      expect(projected().y).toBeGreaterThan(tip.y + 1.4);
      expect(rack.position.z).toBe(0);
      const rotation = cover.rotationQuaternion?.asArray();
      expect(rotation).toBeDefined();
      for (const name of ["lid.back", "lid.crest"]) {
        expect(find(name).rotationQuaternion?.asArray()).toEqual(rotation);
        expect(find(name).position.asArray()).toEqual(cover.position.asArray());
      }
      player.advance(2);
      expect(rack.position.z).toBeCloseTo((p.length * p.rackTravel) / 35.94, 5);
      expect(slide.position.z).toBeCloseTo(rack.position.z * 0.5, 5);
      expect(find("bay").position.lengthSquared()).toBe(0);
      expect(find("hinge").position.lengthSquared()).toBe(0);
      player.target(control, 0);
      player.advance(3);
      expect(player.atRest()).toBe(true);
      expect(Vector3.Distance(projected(), tip)).toBeLessThan(1e-5);
      expect(rack.position.lengthSquared()).toBe(0);
      player.dispose();
      for (const { mesh } of draws) mesh.dispose();
    }
  } finally {
    engine.dispose();
  }
});

it("gives the same archive independent near geometry budgets, without sharing transferable buffers", async () => {
  const entry = mttGallery.presets[0];
  if (!entry || !mttGallery.buildGeometry) throw Error("Missing inspection budgets");
  expect(entry.values.beam).toBe(15.17);
  expect(entry.values.riseRatio).toBe(1.293);
  let count = 0;
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const out = await mttGallery.buildGeometry(entry.values, { geometryQuality });
    const n = out.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
    expect(n).toBeGreaterThan(count);
    expect(n).toBeLessThan(36000);
    expect(out.meshes.every((m) => !m.skin && !m.surfaceMap)).toBe(true);
    count = n;
  }
  const a = await buildMtt(),
    b = await buildMtt();
  expect(a.meshes[0]?.positions.buffer).not.toBe(b.meshes[0]?.positions.buffer);
});

it("rejects malformed controls and impossible placements before drawing", async () => {
  expect(() => decodeMtt({ length: 12 })).toThrow();
  expect(() => decodeMtt({ grilleCount: 2.7 })).toThrow();
  expect(() => decodeVultureDroid({ span: NaN })).toThrow();
  expect(() => decodeVultureDroid({ eyeRun: 1.97 })).toThrow();
  expect(() => decodeVultureDroid({ span: 6, style: 2 } as { span: number })).toThrow();
  await expect(placeMtt("invalid", [NaN, 0, 0])).rejects.toThrow();
  await expect(placeVultureDroid("", [0, 0, 0])).rejects.toThrow();
  await expect(placeVultureDroid("v", [0, 0, 0], Infinity)).rejects.toThrow();
});

it("handles held-out proportions and finishes without learning the examples", async () => {
  // This sequence never reads an authored preset. Alternate boundary values
  // with interior samples and rotate the frame away from any principal axis.
  let seed = 0x82e9873;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const [card, place] of [
    [mttGallery, placeMtt],
    [vultureDroidGallery, placeVultureDroid],
  ] as const) {
    for (let i = 0; i < 16; i++) {
      const values = Object.fromEntries(
        card.fields.map((f) => {
          if (f.kind !== "range") throw Error("Expected numeric control");
          const t = next(),
            n = Math.round((f.max - f.min) / f.step);
          const tick = t < 0.3 ? 0 : t > 0.7 ? n : Math.floor(next() * n);
          return [f.key, Number((f.min + tick * f.step).toFixed(4))];
        }),
      );
      const lod = (i % 3) as 0 | 1 | 2;
      const sample = await place(
        "mixed." + String(i),
        [67.58, 1.355, -38.75],
        next() * Math.PI * 2,
        lod,
        values,
      );
      validate(sample, lod);
      envelope(sample, 1.355);
    }
  }
});

it("measures the MTT's raked bezel, recessed grate, slat valleys and four neighbouring panels", async () => {
  for (const patch of [
    {},
    {
      grateWidth: 3.34,
      grateInset: 0.49,
      grateBars: 6,
      sternRake: 0.12,
      standHeight: 0.35,
      skirtRise: 3.51,
    },
    {
      grateWidth: 5.12,
      grateInset: 0.14,
      grateBars: 31,
      sternRake: 0.38,
      standHeight: 2.71,
      skirtRise: 4.95,
    },
  ]) {
    const p = decodeMtt(patch),
      x = p.grateWidth / 2;
    for (const lod of [0, 1, 2] as const) {
      const body = await buildMtt(lod, patch);
      const rear = probe(body, "optics", false, "stern"),
        solid = probe(body, "contact", false, "stern");
      const centre = p.standHeight + 3.74 + 0.55 * (p.skirtRise - 4.17);
      const count = lod === 0 ? p.grateBars : Math.min(p.grateBars, lod === 1 ? 14 : 8);
      const pitch = p.grateWidth / count;
      let who = "",
        plate = "";
      const label = (id: string, slot: string) => {
        who = id;
        plate = slot;
      };
      for (const dy of [-0.35, 0, 0.52]) {
        const z = -16.22 + 0.94 * (p.sternRake - 0.29) + (0.48 + p.sternRake) * dy;
        const y = centre + dy;
        for (const sign of [-1, 1]) {
          const rim = (x + 0.11) * sign;
          expect(rear(rim, y, -50, label)).toBeCloseTo(z - p.grateInset, 4);
          expect(who).toBe("mtt.hull.stern.surround");
          expect(plate).toBe("mtt.hull.stern.surround.gloss");
          expect(solid(rim, y)).toBeCloseTo(z - p.grateInset, 4);
          const rib = sign * (x - pitch * 0.5);
          expect(rear(rib, y, -50, label)).toBeCloseTo(z - 0.068, 4);
          expect(who).toBe("mtt.hull.stern.grate");
          expect(solid(rib, y)).toBeCloseTo(z, 4);
          expect(rear(sign * (x - pitch), y)).toBeCloseTo(z, 4);
        }
      }
      for (const sign of [-1, 1]) {
        for (const i of [0, 1]) {
          const panel = sign * (3.44 + 1.45 * i);
          rear(panel, centre - 0.33, -50, label);
          expect(who).toBe(
            "mtt." + (sign < 0 ? "port" : "starboard") + ".skirt.stern." + String(i),
          );
          expect(plate).toBe(who + ".detail");
        }
      }
    }
  }
});

it("keeps paired roof openings, two side light panes and both slotted banks on the MTT's raised spine", async () => {
  for (const lod of [0, 1, 2] as const) {
    const body = await buildMtt(lod, { spineVents: 3, grilleCount: 5 });
    const fromTop = probe(body, "optics", true),
      fromPort = probe(body, "optics", false, "port");
    let part = "",
      slot = "";
    const hit = (p: string, s: string) => {
      part = p;
      slot = s;
    };
    for (const k of [-1, 1]) {
      fromTop(k * 1.26, 9.515, -50, hit);
      expect(part).toBe("mtt.hull.spine." + (k === 1 ? "starboard" : "port") + ".1.upper");
      fromTop(k * 3.42, 9.515, -50, hit);
      expect(part).toBe("mtt.hull.spine." + (k === 1 ? "starboard" : "port") + ".1.lower");
    }
    const fromStarboard = probe(body, "optics", false, "starboard");
    for (const [id, pick] of [
      ["port", fromPort],
      ["starboard", fromStarboard],
    ] as const) {
      for (const i of [0, 1]) {
        pick(-13.12 + 1.36 * i, 3.43, -50, hit);
        expect(slot).toBe("mtt." + id + ".signal." + String(i) + ".light");
        pick((i === 0 ? -12.36 : -7.4) + (lod === 2 ? 0.74 : 0), 4.25, -50, hit);
        expect(slot).toBe(
          "mtt." + id + ".skirt.vent." + String(i) + (lod === 2 ? ".1.joint" : ".2.joint"),
        );
      }
    }
  }
  const closed = await buildMtt(0, { spineVents: 0 });
  expect(
    closed.construction.parts.some(
      (p) => p.id.startsWith("mtt.hull.spine.") && p.id.endsWith(".upper"),
    ),
  ).toBe(false);
});

it("retains complete legacy MTT controls and decouples the silver rim finish from front panels", async () => {
  const old = mttGallery.previousSettings?.[0];
  expect(old?.fields).toHaveLength(41);
  expect(old?.additions.crestTail).toBe(0);
  expect(Object.keys(old?.additions ?? {})).toHaveLength(mttGallery.fields.length - 41);
  const base = await buildMtt(),
    repaint = await buildMtt(0, { rimTint: 0xcba827 });
  const changed = base.meshes.filter((m, i) =>
    m.color.some((c, j) => c !== repaint.meshes[i]?.color[j]),
  );
  expect(changed.map((m) => m.material)).toEqual(["star-wars:mtt.finish.gloss"]);
  expect(base.construction.colliders).toEqual(repaint.construction.colliders);
  expect(base.port).toEqual(repaint.port);
});
