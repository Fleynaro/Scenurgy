import { author, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { WorldJournal } from "@scenurgy/world";
import {
  circulationCapability,
  circulationDraft,
  installCirculation,
  installedCirculation,
  prepareCirculationSupplier,
  restoreCirculation,
} from "@scenurgy/settlement-pack/specialists/circulation";
import {
  constructionParts,
  surveyConstruction,
} from "@scenurgy/settlement-pack/specialists/circulation/geometry";
import type { PartProvider } from "@scenurgy/settlement-pack/specialists/circulation/geometry";
import { expect, it } from "vitest";
import settlement from "@scenurgy/settlement-pack/manifest";

/** An independently linked road producer builds two actual substrate-supported slabs sharing a
 * butt joint. Render and contact indices have separate vertex bases. Truncating the second
 * contact surface leaves a visible, advertised strip that cannot carry a pedestrian. */
function supplier(id: string, broken: boolean, base: PartProvider): PartProvider {
  return {
    ...base,
    id: "civic:" + id,
    type: "civic:JoinedWalk",
    label: "Two-slab pavement",
    version: "civic:" + id + "/v1",
    cost: broken ? 0 : 1,
    size: { width: 2000, length: 7750 },
    parameters: [],
    measure(at, size, survey, signal) {
      const half = { ...size, length: size.length / 2 },
        second = { ...at, x: at.x + half.length };
      const a = base.measure(at, half, survey, signal),
        b = base.measure(second, half, survey, signal);
      if (!a?.mesh || !b?.mesh || !a.run?.proof || !b.run?.proof) return;
      const append = (a: Float32Array, b: Float32Array) => new Float32Array([...a, ...b]);
      const indices = (
        a: Uint16Array | Uint32Array,
        b: Uint16Array | Uint32Array,
        offset: number,
      ) => new Uint16Array([...a, ...b.map((i) => i + offset)]);
      const va = a.mesh.geometry,
        vb = b.mesh.geometry,
        ca = a.mesh.collision,
        cb = b.mesh.collision;
      const vertices = append(va.positions, vb.positions),
        faces = indices(va.indices, vb.indices, va.positions.length / 3);
      const footprint = { ...a.footprint, maxXmm: b.footprint.maxXmm },
        proof = {
          ...a.run.proof,
          footprint,
          providerVersion: this.version,
          endXmm: b.run.end,
          lengthMm: size.length,
          bearings: [...a.run.proof.bearings, ...b.run.proof.bearings],
        };
      return {
        ...a,
        footprint,
        run: { ...a.run, end: b.run.end, proof },
        mesh: {
          frame: a.frame,
          geometry: {
            ...va,
            positions: vertices,
            normals: append(va.normals, vb.normals),
            indices: faces,
            surfaces: [
              { slot: parseLocalId("stone", ""), firstIndex: 0, indexCount: faces.length },
            ],
          },
          collision: {
            positions: append(ca.positions, cb.positions),
            indices: broken ? ca.indices : indices(ca.indices, cb.indices, ca.positions.length / 3),
          },
        },
      };
    },
  };
}
it("discovers an independently pinned two-slab supplier, rejects false collision evidence and reopens its exact edition", async () => {
  const stock = await installedCirculation(),
    base = constructionParts.find((p) => p.id === "circulation:paving");
  if (!base) throw Error("No reference pavement");
  const broken = supplier("incomplete", true, base),
    honest = supplier("slabs", false, base);
  const pack = await prepareCirculationSupplier("civic", "1.0.0", stock.pin, [honest, broken]);
  const kit = await installCirculation(undefined, [pack]);
  expect(kit.pin).toEqual(stock.pin);
  expect(kit.metadata.lock).not.toBe(stock.metadata.lock);
  const guide = await settlement.inspect(kit.metadata, "circulation:setting");
  expect(guide?.constructive?.length).toBeGreaterThan(0);
  const trace: string[] = [],
    registry = await installedWorldGeneration(
      {
        trace: (e) => {
          if (e.phase === "providers") trace.push(...(e.offers ?? []).map((r) => r.provider));
        },
      },
      [circulationCapability(kit)],
    );
  const signal = new AbortController().signal,
    seed = parseWorldSeed(33017),
    head = {
      world: parseDurableId("test:guild", ""),
      timeline: parseDurableId("test:today", ""),
      seed,
      catalog: kit.metadata.lock,
      revision: 0,
      writerEpoch: 1,
      nextSequence: 1,
    };
  const journal = new WorldJournal(head),
    draft = circulationDraft(head),
    at = { x: 40000, z: 24000 };
  const survey = await surveyConstruction(seed, signal),
    part = survey && base.measure(at, base.size, survey, signal);
  if (!part) throw Error("Missing surveyed datum for pin");
  const command = {
    ...draft,
    entities: [
      { id: "cabin", type: "circulation:Cottage" },
      { id: "lane", type: "civic:JoinedWalk" },
    ],
    shapes: { anchor: { kind: "point", position: [40, part.floor / 1000, 24] } },
    constraints: [
      author.require("door", "circulation:continues", author.ref("lane"), author.ref("cabin")),
      author.require("walk", "circulation:passage", author.ref("lane")),
      author.require("location", "circulation:at", author.ref("lane"), author.shape("anchor")),
    ],
  };
  expect(await registry.handle(journal, command, signal)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  expect(trace.filter((p) => p.startsWith("civic:"))).toEqual(["civic:incomplete", "civic:slabs"]);
  const cold = WorldJournal.recover(head, journal.captureRootCheckpoint()),
    saved = cold.read().asset(parseDurableId("construction:lane", ""));
  expect(saved?.recipe).toMatchObject({
    provider: honest.id,
    packageDigest: pack.pin.digest,
    outputType: honest.type,
  });
  expect(await restoreCirculation(cold, signal, stock)).toBeUndefined();
  const reconstructed = await restoreCirculation(cold, signal, kit),
    actual = reconstructed?.parts.find((p) => p.offer.role === "lane");
  expect(reconstructed?.edges).toEqual([
    { from: "lane", kind: "circulation:continues", to: "cabin" },
  ]);
  expect(reconstructed?.parts.find((p) => p.offer.role === "cabin")?.at.x).toBe(47750);
  expect(actual?.physical.run).toMatchObject({ start: 40000, end: 47750, width: 2000 });
  expect(actual?.physical.mesh?.geometry.indices.length).toBe(
    (part.mesh?.geometry.indices.length ?? 0) * 2,
  );
  await expect(
    installCirculation(undefined, [
      { ...pack, links: [{ ...honest, version: "unregistered" }, broken] },
    ]),
  ).rejects.toThrow("pinned declaration");
  await expect(installCirculation(undefined, [{ ...pack, links: [honest] }])).rejects.toThrow(
    "Missing circulation supplier linkage",
  );
  const damaged = pack.bytes.slice();
  damaged[0] = 0;
  await expect(installCirculation(undefined, [{ ...pack, bytes: damaged }])).rejects.toBeDefined();
});

it.each([
  { offset: 1250, seed: 33017 },
  { offset: -1000, seed: 71031 },
])(
  "joins a real laterally displaced mouth in seed $seed and cold recovers its own datum",
  async ({ offset, seed: seedValue }) => {
    const installed = await installedCirculation();
    const cabin = constructionParts.find((p) => p.id === "circulation:gable");
    const paving = constructionParts.find((p) => p.id === "circulation:paving");
    if (!cabin || !paving) throw Error("Missing shipped physical providers");
    // This independent publisher measures an actual shell with its datum off the doorway.
    // Declaring this number without moving the measured shell cannot certify the connection.
    const displaced: PartProvider = {
      ...cabin,
      id: "civic:offset",
      type: "civic:SideShelter",
      version: "civic:side-shelter/v1",
      ports: (size) => ({ ...cabin.ports(size), arrival: { x: 0, z: offset } }),
      envelope: (at, size) => cabin.envelope({ ...at, z: at.z + offset }, size),
      measure: (at, size, survey, signal, observe) =>
        cabin.measure({ ...at, z: at.z + offset }, size, survey, signal, observe),
    };
    const pack = await prepareCirculationSupplier("civic", "1.0.0", installed.pin, [displaced]);
    const kit = await installCirculation(undefined, [pack]);
    expect(kit.pin).toEqual(installed.pin);
    const signal = new AbortController().signal,
      seed = parseWorldSeed(seedValue),
      head = {
        world: parseDurableId("test:offset-world", ""),
        timeline: parseDurableId("test:today", ""),
        seed,
        catalog: kit.metadata.lock,
        revision: 0,
        writerEpoch: 1,
        nextSequence: 1,
      };
    const journal = new WorldJournal(head);
    const registry = await installedWorldGeneration({}, [circulationCapability(kit)]);
    const datum = { x: 40000, z: 24000 };
    const survey = await surveyConstruction(seed, signal);
    const part = survey && paving.measure(datum, { width: 2000, length: 7750 }, survey, signal);
    if (!part) throw Error("No road survey for the test request");
    const draft = {
      ...circulationDraft(head),
      entities: [
        { id: "path", type: "circulation:Pavement" },
        { id: "shelter", type: "civic:SideShelter" },
      ],
      shapes: {
        origin: { kind: "point" as const, position: [40, part.floor / 1000, 24] as const },
      },
      constraints: [
        author.require("source", "circulation:at", author.ref("path"), author.shape("origin")),
        author.require("length", "circulation:length", author.ref("path"), {
          value: 7.75,
          unit: "m",
        }),
        author.require(
          "access",
          "circulation:continues",
          author.ref("path"),
          author.ref("shelter"),
        ),
      ],
    };
    expect(await registry.handle(journal, draft, signal)).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(head, journal.captureRootCheckpoint());
    const built = await restoreCirculation(cold, signal, kit);
    expect(built?.edges).toEqual([{ from: "path", kind: "circulation:continues", to: "shelter" }]);
    expect(built?.parts.find((p) => p.offer.role === "shelter")).toMatchObject({
      at: { x: 47750, z: 24000 - offset },
      physical: { pose: { centerZmm: 24000 } },
    });
    const incompatible = new WorldJournal(head);
    const falseCentre = {
      ...draft,
      shapes: {
        ...draft.shapes,
        wrong: { kind: "point" as const, position: [47.75, part.floor / 1000, 24] as const },
      },
      constraints: [
        ...draft.constraints,
        author.require("wrong", "circulation:at", author.ref("shelter"), author.shape("wrong")),
      ],
    };
    expect(await registry.handle(incompatible, falseCentre, signal)).toMatchObject({
      kind: "Unresolved",
    });
    expect(incompatible.head().revision).toBe(0);
  },
);
