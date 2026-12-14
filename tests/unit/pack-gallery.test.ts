import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { GalleryBuilder, GalleryModel } from "@scenurgy/asset-sdk";
import { checkedValues, discover, measure } from "../../apps/client/gallery/catalog";
import { measureModel } from "../../apps/client/gallery/rendering/bounds";
import atlas from "@scenurgy/atlas-pack/gallery";
import base from "@scenurgy/base-pack/gallery";
import interior from "@scenurgy/interior-pack/gallery";
import meridian from "@scenurgy/meridian-pack/gallery";
import nature from "@scenurgy/nature-pack/gallery";
import starWars from "@scenurgy/star-wars-pack/gallery";

const builders: readonly GalleryBuilder[] = [
  ...atlas,
  ...base,
  ...interior,
  ...meridian,
  ...nature,
  ...starWars,
];

/** @param model - Production output. @param part - Optional owner to inspect in isolation.
 * @returns A digest of visible geometry, part attribution and finish (excluding descriptive metadata).
 */
function visible(model: GalleryModel, part?: string): string {
  const digest = createHash("sha256");
  for (const mesh of model.meshes) {
    if (part !== undefined && mesh.part !== part) continue;
    digest.update(JSON.stringify([mesh.part, mesh.material, mesh.color]));
    if (mesh.surfaces) digest.update(JSON.stringify(mesh.surfaces));
    digest.update(
      new Uint8Array(mesh.positions.buffer, mesh.positions.byteOffset, mesh.positions.byteLength),
    );
    digest.update(
      new Uint8Array(mesh.indices.buffer, mesh.indices.byteOffset, mesh.indices.byteLength),
    );
  }
  return digest.digest("hex");
}

/** A preset can place the viewer in a cockpit or light the same skyline at night.
 * Keep the geometry-only oracle above for independent part comparisons. Here
 * compare render inputs, never names, descriptions, control IDs or facts.
 * @param model - Actual built preview. @returns Repeatable first-frame digest. */
function previewDigest(model: GalleryModel): string {
  const stage = model.stage;
  return createHash("sha256")
    .update(visible(model))
    .update(
      JSON.stringify([
        stage?.profile,
        stage?.camera ?? stage?.elevation,
        stage?.floor,
        stage?.sky,
        stage?.intensity ?? 1,
        stage?.atmosphere?.phase,
        stage?.atmosphere?.visibility,
        stage?.lights?.map(({ at, color, range, intensity }) => [at, color, range, intensity]),
        model.meshes.map(({ emission }) => emission ?? 0),
      ]),
    )
    .digest("hex");
}

beforeAll(() => {
  // Node fetch does not serve local GLBs. Production pack loaders still validate source length and digest.
  const sources = new Map<string, URL>();
  for (const [pack, model] of [
    ["atlas", "kestrel"],
    ["meridian", "tidemark"],
  ] as const)
    for (const level of ["near", "far"]) {
      const name = `${model}-${level}.glb`;
      sources.set(name, new URL(`../../asset-packs/${pack}/courier/${name}`, import.meta.url));
    }
  vi.stubGlobal("fetch", async (url: URL) => {
    const file = sources.get(url.pathname.split("/").at(-1) ?? "");
    if (!file) throw new Error("Unexpected gallery dependency " + String(url));
    return new Response(new Uint8Array(await readFile(file)));
  });
});
afterAll(() => vi.unstubAllGlobals());

// Field bounds describe individual controls, not a Cartesian product of
// buildable shapes. A constrained corner must fail for its *specific* reason
// and then build with only the named companion controls changed.
interface CoupledCorner {
  rejection: Readonly<Record<string, string>>;
  edits: Readonly<Record<string, number | boolean>>;
}
function clearance(message: string, edits: CoupledCorner["edits"]): CoupledCorner {
  return { rejection: { name: "RangeError", message }, edits };
}

const towerBay = clearance("Insufficient space in the tower bay", { bays: 10, seats: 16 });
const centredPassage = clearance("Increase the wall bay or reduce the crew aperture", {
  doorShift: 0,
});
const lowerCorners: Readonly<Record<string, CoupledCorner>> = {
  // Turning off both independently removable assemblies leaves no ship.
  lucrehulk: {
    rejection: {
      name: "ContractFault",
      code: "InvalidRequirement",
      path: "/lucrehulk/core",
      message: "Invalid Lucrehulk control",
    },
    edits: { core: true },
  },
  // 40 west and 60 east steps must clear the lower hall by at least 16.2 m.
  "jedi-temple-assembly": clearance("Overlapping hall slabs: increase east or west risers", {
    westRiser: 0.18,
  }),
  "venator-junction": clearance("A junction needs two or more open routes", {
    fore: true,
    aft: true,
  }),
  "invisible-hand-main-hangar": clearance("A hangar must have a crew passage", { port: true }),
  // An 8 m descent through a 150° bend needs more than a 1 m walk.
  "invisible-hand-transfer-corridor": clearance(
    "No verified level layout in the supported search",
    {
      length: 32,
      stairs: true,
    },
  ),
  "invisible-hand-transfer-junction": clearance("A transfer junction requires a side arm", {
    right: true,
  }),
};
const upperCorners: Readonly<Record<string, CoupledCorner>> = {
  "theed-power-core": clearance("Adjacent rings need clear space for their link", {
    shaftCount: 10,
  }),
  "invisible-hand-command-bridge": clearance(
    "Bridge ramp requires a longer hull or a gentler grade",
    {
      // Keep the maximum incline, but fit the bank and aisle on the fixed 18 m deck.
      landing: 8,
      rows: 1,
      wingWidth: 1.7,
      bankYaw: 7,
      consoleWidth: 3.5,
    },
  ),
  "jedi-temple-high-council-chamber": towerBay,
  "jedi-temple-star-map-rotunda": towerBay,
  "invisible-hand-broadside-canisters": clearance("Side cases need their own deck contact", {
    tiers: 1,
  }),
  "invisible-hand-main-hangar": centredPassage,
  "invisible-hand-main-hangar-wall": centredPassage,
  // Allocate 3 doors and 5 windows to the 8 side bays; the throne and rear
  // window use the end wall that the stair and exit would otherwise cut.
  "theed-palace-interiors": clearance("The selected bays cannot share doors and windows", {
    sideWindows: 5,
    rearExit: false,
    stairs: false,
  }),
  "theed-palace-hangar": clearance("Match the boarding stair width and height to the royal hatch", {
    stairWidth: 1.65,
    stairHeight: 3,
  }),
};

describe("isolated pack gallery", () => {
  // One case builds *every* preset twice, transferring real buffers in between.
  // Cold city and full-level builds under coverage can exceed the runner's 5 s
  // per case. Keep a finite local deadline; do not change performance gates.
  it.each(builders)(
    "builds reproducible, visibly distinct examples for $id",
    async (builder) => {
      expect(builder.presets.length).toBeGreaterThanOrEqual(2);
      const seen = new Set<string>();
      for (const preset of builder.presets) {
        expect(preset.description.length).toBeGreaterThan(8);
        const params = checkedValues(builder, preset.values);
        const model = await builder.build(params);
        expect(measure(model).triangles).toBeGreaterThan(0);
        for (const mesh of model.meshes) {
          expect(mesh.part).toBeTruthy();
          expect(mesh.material).toBeTruthy();
          expect(mesh.color.every((c) => c >= 0 && c <= 1)).toBe(true);
        }
        const actual = previewDigest(model);
        seen.add(actual);
        const buffers = new Set(
          model.meshes.flatMap((m) => [
            m.positions.buffer,
            m.indices.buffer,
            ...(m.normals ? [m.normals.buffer] : []),
          ]),
        );
        structuredClone(model, { transfer: [...buffers] });
        expect(previewDigest(await builder.build(params))).toBe(actual);
      }
      expect(seen.size).toBe(builder.presets.length);
    },
    60_000,
  );
  it.each(builders)(
    "builds new assignments at both control boundaries for $id",
    async (builder) => {
      // Exercise every field, including dimensions which cannot be recovered by comparing two presets.
      for (const upper of [false, true]) {
        const edited: Record<string, string | number | boolean> = {};
        for (const field of builder.fields) {
          if (field.kind === "range") edited[field.key] = upper ? field.max : field.min;
          else if (field.kind === "toggle") edited[field.key] = upper;
          else if (field.kind === "json") {
            const prior = builder.presets[0]?.values[field.key];
            if (typeof prior !== "string") throw Error("Missing JSON fixture");
            edited[field.key] = prior;
          } else {
            const selected = field.options.at(upper ? -1 : 0);
            if (!selected) throw Error("Empty gallery option domain");
            edited[field.key] = selected.value;
          }
        }
        const bounds = checkedValues(builder, edited);
        const coupled = (upper ? upperCorners : lowerCorners)[builder.id];
        if (coupled) {
          // Unify synchronous throws and async provider rejections. The SDK
          // must first accept every control, including the conflicting ones.
          await expect(Promise.resolve().then(() => builder.build(bounds))).rejects.toMatchObject(
            coupled.rejection,
          );
        }
        const params = coupled ? checkedValues(builder, { ...edited, ...coupled.edits }) : bounds;
        const model = await builder.build(params);
        expect(measure(model).triangles).toBeGreaterThan(0);
      }
    },
    // Two complete multi-room assemblies, with V8 coverage, exceed the 5 s default.
    30_000,
  );
  it.each([...atlas, ...meridian])(
    "keeps the authored hull fixed across a paint change for $id",
    async (builder) => {
      const first = builder.presets[0],
        next = builder.presets[1],
        lod = first?.values.lod;
      if (!first || !next || lod === undefined) throw Error("Missing livery or geometry LOD");
      const a = await builder.build(first.values),
        b = await builder.build({ ...next.values, lod });
      expect(a.meshes.map((m) => m.part)).toEqual(b.meshes.map((m) => m.part));
      expect(a.meshes.map((m) => m.positions)).toEqual(b.meshes.map((m) => m.positions));
      expect(a.meshes.map((m) => m.material)).not.toEqual(b.meshes.map((m) => m.material));
      expect(measure(await builder.build({ ...first.values, lod: "far" })).triangles).toBeLessThan(
        measure(a).triangles,
      );
    },
  );
  it("measures a modified chair outside the examples and rejects an invalid width", async () => {
    const chair = interior[0],
      first = chair?.presets[0];
    if (!chair || !first) throw Error("Missing chair");
    const values = { ...first.values, width: 0.584, wood: "walnut", lod: "far" };
    const model = await chair.build(checkedValues(chair, values));
    expect(measure(model).size[0]).toBeCloseTo(0.584, 5);
    expect(model.meshes.some((m) => m.material === "interior:walnutOil")).toBe(true);
    expect(() => checkedValues(chair, { ...values, width: 9 })).toThrow();
  });
  it("resizes Munificent wings and fins without moving the split bow or changing the drive", async () => {
    const { builders: installed, catalog } = await discover({
      "/asset-packs/star-wars/gallery.ts": () => import("@scenurgy/star-wars-pack/gallery"),
    });
    expect(catalog.warnings).toEqual([]);
    const ship = installed.get("star-wars/munificent");
    const standard = ship?.presets[0];
    if (!ship || !standard) throw Error("Missing Munificent preview");
    expect(ship.presets.map((preset) => preset.name)).toEqual([
      "Munificent-class star frigate",
      "Banking Clan",
      "Silent picket",
    ]);
    // A new palette / aspect ratio combination exercises the editable schema.
    // In particular, a dark window must not force an unpowered engine.
    const edited = {
      ...standard.values,
      length: 947,
      beam: 89,
      wingSpan: 117,
      finHeight: 72,
      livery: "banking",
      insignia: false,
      runningLights: false,
      weathering: 0,
      engineGlow: 40,
      seed: 3947,
      lod: "mid",
    };
    const model = await ship.build(checkedValues(ship, edited));
    expect(model.facts).toMatchObject({ Provider: "star-wars:munificentFrigate", LOD: 1 });
    const [width, height, length] = measure(model).size;
    // Two 380-unit wings scale with beam and span. Here the shorter upper fin
    // ends below the 142-unit mast, so only the lower fin determines the depth.
    expect(width).toBeCloseTo(0.76 * edited.length * 0.89 * 1.17, 3);
    expect(height).toBeCloseTo(((142 + 54 + 83 * 0.72) * edited.length) / 1000, 3);
    expect(length).toBeCloseTo(edited.length, 3);
    const materials = new Set(model.meshes.map((mesh) => mesh.material));
    expect(materials).toContain("star-wars:mun-banking");
    expect(materials).toContain("star-wars:mun-glass");
    for (const lamp of ["window", "signal", "mint"])
      expect(materials).not.toContain("star-wars:mun-" + lamp);

    // All five outlets use one core finish. The provider still declares five
    // separate optical owners, and the worker must preserve those hit ranges
    // without submitting the same vertex buffer five times to the renderer.
    const drives = model.meshes.filter((mesh) => mesh.material === "star-wars:mun-core");
    expect(drives).toHaveLength(1);
    const cores = drives[0]?.surfaces;
    if (!cores) throw Error("Lost the drive bank's surface partition");
    expect(new Set(cores.map((range) => range.part)).size).toBe(5);
    expect(new Set(cores.map((range) => range.slot)).size).toBe(5);
    expect(cores.reduce((n, range) => n + range.indexCount, 0)).toBe(drives[0]?.indices.length);

    const clipped = await ship.build(checkedValues(ship, { ...edited, wingSpan: 78 }));
    const tall = await ship.build(checkedValues(ship, { ...edited, finHeight: 128 }));
    expect(measure(clipped).size[0]).toBeCloseTo(0.76 * edited.length * 0.89 * 0.78, 3);
    // Both tips now extend beyond the fixed structures on their respective sides.
    expect(measure(tall).size[1]).toBeCloseTo(((55 + 54 + 166 * 1.28) * edited.length) / 1000, 3);
    expect(visible(clipped, "wings")).not.toBe(visible(model, "wings"));
    expect(visible(clipped, "fins")).toBe(visible(model, "fins"));
    expect(visible(tall, "wings")).toBe(visible(model, "wings"));
    expect(visible(tall, "fins")).not.toBe(visible(model, "fins"));
    for (const part of ["portShell", "starboardShell", "engines"]) {
      expect(model.meshes.some((mesh) => mesh.part === part)).toBe(true);
      expect(visible(clipped, part)).toBe(visible(model, part));
      expect(visible(tall, part)).toBe(visible(model, part));
    }

    // Wear and thrust are swatch properties. Their changes must preserve
    // indexed geometry, colour IDs and the material values of earlier builds.
    const cold = await ship.build(
      checkedValues(ship, { ...edited, weathering: 53, engineGlow: 0 }),
    );
    expect(visible(cold)).toBe(visible(model));
    for (const paint of ["ion", "core"]) {
      const id = "star-wars:mun-" + paint;
      expect(model.meshes.find((m) => m.material === id)?.emission).toBeGreaterThan(0);
      expect(cold.meshes.find((m) => m.material === id)?.emission).toBe(0);
    }
    expect(model.meshes.find((m) => m.material === "star-wars:mun-shell")?.weathering).toBe(0);
    expect(cold.meshes.find((m) => m.material === "star-wars:mun-shell")?.weathering).toBe(0.53);
    expect(() => checkedValues(ship, { ...edited, wingSpan: 69 })).toThrow("Wing span");
    expect(() => checkedValues(ship, { ...edited, finHeight: 131 })).toThrow("Fin height");
  });
  it("discovers the Death Star and combines independent cut and dish edits on a resized station", async () => {
    const { builders: installed, catalog } = await discover({
      "/asset-packs/star-wars/gallery.ts": () => import("@scenurgy/star-wars-pack/gallery"),
    });
    expect(catalog.warnings).toEqual([]);
    const station = installed.get("star-wars/death-star");
    if (!station) throw Error("Missing Death Star preview");
    expect(station.name).toBe("Death Star");
    expect(station.presets).toHaveLength(3);
    expect(station.presets[0]?.values).toMatchObject({
      diameter: 160000,
      incompleteness: 0,
      dishHeight: 0,
      destructible: false,
    });
    const edited = {
      diameter: 137500,
      incompleteness: 42,
      dishHeight: 37,
      runningLights: false,
      seed: 7311,
      lod: "mid",
      destructible: false,
    };
    const model = await station.build(checkedValues(station, edited));
    expect(model.fracture).toBeUndefined();
    expect(model.facts).toMatchObject({ Provider: "star-wars:deathStarStation", LOD: 1 });
    // The exposed flank and raised dish leave the polar diameter unchanged.
    expect(measure(model).size[1]).toBeCloseTo(edited.diameter, 1);
    expect(model.meshes.some((m) => m.material === "star-wars:station-glass")).toBe(true);
    expect(model.meshes.some((m) => m.part === "framework")).toBe(true);
    const complete = await station.build(checkedValues(station, { ...edited, incompleteness: 0 }));
    expect(complete.meshes.some((m) => m.part === "framework")).toBe(false);
    expect(visible(complete, "dish")).toBe(visible(model, "dish"));
    const seated = await station.build(checkedValues(station, { ...edited, dishHeight: 0 }));
    expect(visible(seated, "dish")).not.toBe(visible(model, "dish"));
    expect(visible(seated, "hull")).toBe(visible(model, "hull"));
    expect(() => checkedValues(station, { ...edited, dishHeight: 101 })).toThrow();
    expect(() => checkedValues(station, { ...edited, incompleteness: -1 })).toThrow();
  });
  it("adjusts LAAT/i armour wear while preserving its clear blister glazing and navigation lights", async () => {
    const gunship = starWars.find((builder) => builder.id === "laat-gunship");
    const first = gunship?.presets[0];
    if (!gunship || !first) throw Error("Missing LAAT/i gallery preset");
    const edited = {
      ...first.values,
      length: 19.37,
      wingspan: 111,
      doorOpening: 43,
      livery: "graphite",
      seed: 62583,
      lod: "mid",
    };
    const shapes = new Set<string>();
    for (const weathering of [0, 86]) {
      const model = await gunship.build(checkedValues(gunship, { ...edited, weathering }));
      expect(model.facts).toMatchObject({ Provider: "star-wars:laatGunship", LOD: 1 });
      expect(measure(model).size[2]).toBeCloseTo(edited.length, 3);
      const coat = model.meshes.find((m) => m.material === "star-wars:laat-graphite");
      expect(coat?.weathering).toBe(weathering / 100);
      expect(coat?.weatheringScale).toBeCloseTo(14 / 1.19, 6);
      const blister = model.meshes.find(
        (m) => m.part === "pods" && m.material === "star-wars:laat-clear",
      );
      expect(blister?.opacity).toBeCloseTo(0.17, 6);
      expect(blister?.weathering ?? 0).toBe(0);
      const lights = model.meshes.filter((m) => (m.emission ?? 0) > 0);
      expect(lights.length).toBeGreaterThan(0);
      expect(lights.every((m) => (m.weathering ?? 0) === 0)).toBe(true);
      shapes.add(visible(model));
    }
    expect(shapes.size).toBe(1);
  });
  it("edits the Imperial hangar and switches the drive and running lights independently", async () => {
    const { builders: installed, catalog } = await discover({
      "/asset-packs/star-wars/gallery.ts": () => import("@scenurgy/star-wars-pack/gallery"),
    });
    expect(catalog.warnings).toEqual([]);
    const ship = installed.get("star-wars/star-destroyer");
    if (!ship) throw Error("Missing Imperial Star Destroyer preview");
    expect(ship.name).toBe("Imperial Star Destroyer");
    expect(ship.presets.map((preset) => preset.name)).toEqual([
      "Imperial fleet",
      "Sealed hangar",
      "Silent running",
    ]);
    expect(ship.presets[0]?.values).toEqual({
      length: 1600,
      hangarOpen: 100,
      panelDensity: 85,
      engineGlow: true,
      runningLights: true,
      seed: 1729,
      lod: "near",
      destructible: false,
    });
    const edited = {
      length: 1379,
      hangarOpen: 43,
      panelDensity: 19,
      engineGlow: false,
      runningLights: true,
      seed: 35278,
      lod: "mid",
      destructible: false,
    };
    const running = await ship.build(checkedValues(ship, edited));
    const drives = await ship.build(
      checkedValues(ship, { ...edited, engineGlow: true, runningLights: false }),
    );
    /** @param model - Preview with shared finish batches. @param part - Stable hit owner.
     * @returns Indexed slices that optically belong to this specific part. The vertex
     * buffers may also contain its siblings, so bounds must follow the index stream.
     */
    function selected(model: GalleryModel, part: string): GalleryModel {
      return {
        meshes: model.meshes.flatMap((m) =>
          m.surfaces
            ? m.surfaces
                .filter((r) => r.part === part)
                .map((r) => ({
                  ...m,
                  part,
                  indices: m.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount),
                }))
            : m.part === part
              ? [m]
              : [],
        ),
      };
    }
    for (const model of [running, drives]) {
      expect(model.fracture).toBeUndefined();
      expect(model.facts).toMatchObject({ Provider: "star-wars:imperialCruiser", LOD: 1 });
      expect(measure(model).size[2]).toBeCloseTo(edited.length, 2);
      const lit = model.meshes.filter((m) => (m.emission ?? 0) > 0);
      expect(lit.some((m) => m.material === "star-wars:imperial-window")).toBe(model === running);
      expect(lit.some((m) => m.material === "star-wars:imperial-core")).toBe(model === drives);
      for (const side of ["port", "center", "starboard"]) {
        const emitter = selected(model, "drive." + side + ".emitter").meshes;
        expect(emitter.length).toBeGreaterThan(0);
        expect(emitter.some((m) => (m.emission ?? 0) > 0)).toBe(model === drives);
        // A single lens is narrower than the group, and the three brightest
        // disks share one draw with three independently addressable ranges.
        expect(measureModel({ meshes: emitter }).size[0]).toBeLessThan(edited.length * 0.04);
      }
      const bright = model.meshes.find((m) =>
        m.surfaces?.some((r) => r.slot === "drive.center.emitter.core"),
      );
      expect(bright?.surfaces?.map((r) => r.part).sort()).toEqual([
        "drive.center.emitter",
        "drive.port.emitter",
        "drive.starboard.emitter",
      ]);
    }
    /** @param model - Compacted gallery ranges. @returns Distance in metres between the
     * opposing inner edges. Positive X is starboard and the two leaves meet at X = 0.
     */
    function opening(model: GalleryModel): number {
      const port = measureModel(selected(model, "portDoor"));
      const starboard = measureModel(selected(model, "starboardDoor"));
      return starboard.center[0] - starboard.size[0] / 2 - (port.center[0] + port.size[0] / 2);
    }
    const sealed = await ship.build(checkedValues(ship, { ...edited, hangarOpen: 0 }));
    const open = await ship.build(checkedValues(ship, { ...edited, hangarOpen: 100 }));
    expect(opening(sealed)).toBeCloseTo(0, 4);
    expect(opening(open)).toBeGreaterThan(0);
    expect(opening(running)).toBeCloseTo(opening(open) * (edited.hangarOpen / 100), 4);
    expect(opening(drives)).toBe(opening(running));
    expect(visible(selected(sealed, "drive.center.emitter"))).toBe(
      visible(selected(running, "drive.center.emitter")),
    );
    expect(() => checkedValues(ship, { ...edited, hangarOpen: 43.5 })).toThrow("Hangar opening");
    expect(() => checkedValues(ship, { ...edited, engineGlow: 100 })).toThrow("Engine glow");
  });
  it.each([
    { id: "venator", provider: "star-wars:venatorRefit", paint: "star-wars:vnt-" },
    { id: "invisible-hand", provider: "star-wars:providenceCruiser", paint: "star-wars:ih-" },
  ])(
    "varies $id engine emission independently of navigation lights on an edited hull",
    async ({ id, provider, paint }) => {
      const ship = starWars.find((builder) => builder.id === id);
      const first = ship?.presets[0];
      if (!ship || !first) throw Error("Missing ship preset: " + id);
      const edited = {
        ...first.values,
        length: 1021,
        beam: 94,
        bridgeHeight: 110,
        bayOpening: 37,
        panelDensity: 25,
        livery: "graphite",
        runningLights: false,
        seed: 3177,
        lod: "mid",
      };
      const samples = [];
      for (const engineGlow of [0, 15, 60]) {
        const model: GalleryModel = await ship.build(
          checkedValues(ship, { ...edited, engineGlow }),
        );
        expect(model.facts?.Provider).toBe(provider);
        expect(Math.max(...measure(model).size)).toBeCloseTo(edited.length, 2);
        const materials = new Set(model.meshes.map((mesh) => mesh.material));
        expect(materials).toContain(paint + "graphite");
        expect(materials).toContain(paint + "glass");
        expect(materials).not.toContain(paint + "window");
        const outlet = model.meshes.find((mesh) => mesh.material === paint + "ion");
        if (!outlet || outlet.emission === undefined) throw Error("Missing engine outlet swatch");
        samples.push(outlet.emission);
      }
      const [off, idle, cruise] = samples;
      expect(off).toBe(0);
      expect(idle).toBeGreaterThan(0);
      expect(cruise).toBeCloseTo(Number(idle) * 4, 8);
    },
  );
  it("keeps dish geometry, drive emission and surface wear independent on a custom YT-1300", async () => {
    const ship = starWars.find((builder) => builder.id === "millennium-falcon");
    const first = ship?.presets[0];
    if (!ship || !first) throw Error("Missing Millennium Falcon preset");
    const edited = {
      ...first.values,
      length: 31.43,
      beam: 107,
      panelDensity: 23,
      livery: "graphite",
      runningLights: false,
      engineGlow: 0,
      weathering: 0,
      dish: "rectangular",
      dishAngle: 42,
      seed: 3177,
      lod: "mid",
    };
    const unlit = await ship.build(checkedValues(ship, edited));
    expect(unlit.facts).toMatchObject({ Provider: "star-wars:yt1300Freighter", LOD: 1 });
    expect(measure(unlit).size[2]).toBeCloseTo(edited.length, 3);
    const materials = new Set(unlit.meshes.map((m) => m.material));
    expect(materials).toContain("star-wars:mf-graphite");
    expect(materials).not.toContain("star-wars:mf-window");
    expect(materials).not.toContain("star-wars:mf-signal");
    const worn = await ship.build(checkedValues(ship, { ...edited, weathering: 47 }));
    const powered = await ship.build(checkedValues(ship, { ...edited, engineGlow: 65 }));
    // This digest excludes emission and weathering, but covers every index, vertex and paint ID.
    const initial = visible(unlit);
    for (const model of [unlit, worn, powered]) {
      expect(visible(model)).toBe(initial);
      const shell = model.meshes.find((m) => m.material === "star-wars:mf-shell");
      const drive = model.meshes.find((m) => m.material === "star-wars:mf-core");
      expect(shell).toMatchObject({ weathering: model === worn ? 0.47 : 0, weatheringScale: 16 });
      if (model === powered) expect(drive?.emission).toBeGreaterThan(0);
      else expect(drive?.emission).toBe(0);
    }

    /** @param model - Same hull, separate sensor edit. @returns Hash of all non-sensor surfaces. */
    const fixed = (model: GalleryModel) =>
      visible({ meshes: model.meshes.filter((m) => m.part !== "dish") });
    for (const edit of [{ dish: "round" }, { dishAngle: 9 }]) {
      const changed = await ship.build(checkedValues(ship, { ...edited, ...edit }));
      expect(visible(changed)).not.toBe(initial);
      expect(fixed(changed)).toBe(fixed(unlit));
    }
    expect(() => checkedValues(ship, { ...edited, dishAngle: 61 })).toThrow("Dish angle");
  });
});
