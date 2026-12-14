import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { linkAssetProvider, sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type { AssetProviderPack, AssetRecipeRecord, BuiltAsset } from "@scenurgy/asset-sdk";
import {
  author,
  canonicalJson,
  decodeStrictJson,
  parseDurableId,
  parseLocalId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { PackPin, Vec3 } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  decodeTableParameters,
  floorPolicy as p,
  JoineryTableProvider,
  linkInteriorTable,
} from "@scenurgy/interior-pack";
import interior from "@scenurgy/interior-pack/manifest";
import {
  floorContext,
  furnishingCapability,
  installedFurnishing,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { FloorOperations } from "@scenurgy/interior-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import type { WorldReplayCheckpoint } from "@scenurgy/world";
import { expect, it } from "vitest";
import { decodeStaticAssetReply } from "../../../apps/client/assets/committed/static-asset-protocol";
import { executeStaticAsset } from "../../../apps/client/assets/committed/static-asset-worker";
import { installPlayerFloor } from "../../../apps/client/player/capabilities/floor-installation";
import { floorFixture } from "./floor-fixture";
import { settlePack, settleProvider, settleType } from "./reading-settle";

const stop = new AbortController().signal;
const work = parseSymbol("workshop:CopyTable", ""),
  builder = parseSymbol("workshop:copyTable", "");
type Support =
  | "grounded"
  | "raised"
  | "shifted"
  | "belowTop"
  | "aboveTop"
  | "absentTop"
  | "partialTop";
type PatchBand = "planar" | "below" | "above";

/** @param base - Exact ordinary construction interface.
 * @param support - Physical transform of one load-bearing part's solid.
 * @param band - Optional work-patch interval in the port frame, without changing geometry.
 * @returns An independently installed work surface and its real reference build. */
function tablePack(base: PackPin, support: Support, band?: PatchBand) {
  let visual: BuiltAsset["geometry"] | undefined;
  const pack: AssetProviderPack = {
    current: {
      manifest: {
        schemaVersion: 1,
        namespace: "workshop",
        version:
          {
            grounded: "1.0.0",
            raised: "1.0.1",
            shifted: "1.0.2",
            belowTop: "1.1.1",
            aboveTop: "1.1.2",
            absentTop: "1.1.3",
            partialTop: "1.1.4",
          }[support] + (band ? "-" + band : ""),
        dependencies: [base],
        symbols: [
          { id: work, kind: "type", label: "Copy table", parents: [p.surface] },
          { id: builder, kind: "provider", label: "Workshop joinery", outputs: [work] },
        ],
      },
      link: (pin) => [
        linkAssetProvider({
          pin,
          id: builder,
          params: decodeTableParameters,
          prepared: (recipe) => recipe,
          create: () => {
            const stock = new JoineryTableProvider(pin.digest);
            const geometry = linkInteriorTable(base).open();
            return {
              async prepare(input, control) {
                const actual = await stock.prepare(input, control);
                if (actual.kind !== "Witness") return actual;
                const {
                  catalog,
                  dependencyFingerprint,
                  recipeVersion,
                  construction,
                  parameters,
                  trim,
                } = actual.value;
                const foot = construction.supports.find((port) => port.mode === "requiresSupport");
                if (!foot) throw Error("Missing required support part in the independent table");
                const top = construction.supports.find((port) => port.mode === "supports");
                if (!top) throw Error("Missing exact tabletop use interface");
                const inset = top.clearance;
                if (!inset) throw Error("Missing tabletop patch");
                const bandY =
                  band &&
                  ({ planar: [0, 0], below: [-0.025, 0], above: [0.025, 0.05] } as const)[band];
                const target = support === "raised" || support === "shifted" ? foot.part : top.part;
                // Two author-declared work patches on one actual slab, one
                // without a solid and one independently backed by the right half.
                const alternate = {
                  ...top,
                  id: parseLocalId("topRight", ""),
                  clearance: { min: [-0.08, 0, -0.39], max: [0.09, 0.25, 0.39] } as const,
                };
                const left = {
                  ...top,
                  clearance: { min: [-0.2, 0, -0.39], max: [-0.13, 0.25, 0.39] } as const,
                };
                return {
                  kind: "Witness",
                  value: await sealAssetRecipe({
                    provider: builder,
                    catalog,
                    packageDigest: pin.digest,
                    dependencyFingerprint,
                    recipeVersion,
                    parameters,
                    trim,
                    construction: {
                      ...construction,
                      ...(bandY && {
                        supports: construction.supports.map((port) =>
                          port === top
                            ? {
                                ...top,
                                clearance: {
                                  min: [inset.min[0], bandY[0], inset.min[2]] as const,
                                  max: [inset.max[0], bandY[1], inset.max[2]] as const,
                                },
                              }
                            : port,
                        ),
                      }),
                      ...(support === "partialTop" && {
                        supports: [
                          ...construction.supports.map((port) => (port === top ? left : port)),
                          alternate,
                        ],
                        lods: construction.lods.map((lod) => ({
                          ...lod,
                          ports: [...lod.ports, alternate.id],
                        })),
                      }),
                      colliders: construction.colliders.flatMap((collider) => {
                        if (
                          support === "grounded" ||
                          collider.part !== target ||
                          collider.response !== "solid"
                        )
                          return [collider];
                        if (support === "absentTop") return [];
                        const [x, y, z] = collider.pose.position;
                        if (support === "partialTop" && collider.shape.kind === "box") {
                          const [width, height, depth] = collider.shape.size;
                          return [
                            {
                              ...collider,
                              shape: { kind: "box", size: [width / 2 + 0.1, height, depth] },
                              pose: { ...collider.pose, position: [x + width / 4 - 0.05, y, z] },
                            },
                          ];
                        }
                        const position: Vec3 =
                          support === "raised" || support === "aboveTop"
                            ? [x, y + 0.035, z]
                            : support === "belowTop"
                              ? [x, y - 0.035, z]
                              : [x + 0.12, y, z];
                        return [
                          {
                            ...collider,
                            pose: {
                              ...collider.pose,
                              position,
                            },
                          },
                        ];
                      }),
                    },
                  }),
                };
              },
              async build(job, control) {
                const actual = await geometry.build(job, control);
                if (actual.kind === "Witness") visual ??= actual.value.geometry;
                return actual;
              },
            };
          },
        }),
      ],
    },
  };
  return { pack, visual: () => visual };
}

/** @param tabletop - Use the second old archive, recorded as bounded byte edits against the first.
 * @returns The exact captured prior World after independent content verification. */
function oldArchive(tabletop: boolean): WorldReplayCheckpoint {
  const fixture = decodeStrictJson(
    readFileSync(new URL("./furnishing-solid-support-legacy.json", import.meta.url), "utf8"),
  ) as {
    readonly gzipBase64: string;
    readonly sha256: string;
    readonly tabletop: {
      readonly sha256: string;
      readonly edits: readonly (readonly [number, number, string])[];
    };
  };
  const old = gunzipSync(Buffer.from(fixture.gzipBase64, "base64"), { maxOutputLength: 64 * 1024 });
  expect(createHash("sha256").update(old).digest("hex")).toBe(fixture.sha256);
  if (!tabletop) return decodeStrictJson(old.toString("utf8")) as WorldReplayCheckpoint;
  let previous = 0;
  const parts: Buffer[] = [];
  for (const [from, to, replacement] of fixture.tabletop.edits) {
    if (
      !Number.isSafeInteger(from) ||
      !Number.isSafeInteger(to) ||
      from < previous ||
      to < from ||
      to > old.length
    )
      throw Error("Malformed old checkpoint byte edits");
    parts.push(old.subarray(previous, from), Buffer.from(replacement, "utf8"));
    previous = to;
  }
  parts.push(old.subarray(previous));
  const recovered = Buffer.concat(parts);
  expect(createHash("sha256").update(recovered).digest("hex")).toBe(fixture.tabletop.sha256);
  return decodeStrictJson(recovered.toString("utf8")) as WorldReplayCheckpoint;
}

it.each(["raised", "shifted", "belowTop", "aboveTop", "absentTop", "partialTop"] as const)(
  "binds the two independent providers only at verified ground and working planes (%s)",
  async (damaged) => {
    const stock = await installedFurnishing();
    let originalGeometry: BuiltAsset["geometry"] | undefined;
    for (const support of ["grounded", damaged] as const) {
      const table = tablePack(stock.pin, support);
      const seat = settlePack(stock.pin);
      const packs = [await interior.assets(), seat, table.pack];
      const edition = await installPlayerFloor(packs);
      const tablePin = edition.metadata.packPin("workshop"),
        seatPin = edition.metadata.packPin("guild");
      if (!tablePin || !seatPin) throw Error("Missing the two independent providers");
      const links = [
        ...(await table.pack.current.link(tablePin)),
        ...(await seat.current.link(seatPin)),
      ];
      const { genesis, journal, base, operations } = await floorFixture(edition, links);
      const telemetry = new Telemetry("test.physical-port", false);
      const refusals: string[] = [];
      const measured: (readonly boolean[])[] = [];
      const unavailable: number[] = [];
      let taken: Parameters<FloorOperations["measure"]>[0] | undefined;
      const measure: FloorOperations["measure"] = async (job, signal) => {
        const reply = await executeStaticAsset(
          {
            kind: "asset.static",
            version: 1,
            trace: {},
            packet: new TextEncoder().encode(
              canonicalJson({
                ...job,
                manifests: edition.manifests,
                setting: p.setting,
              }),
            ).buffer,
          },
          telemetry,
          signal,
          packs,
        );
        const result = decodeStaticAssetReply(reply, reply.requestHash, reply.traceId);
        if (job.provider === builder) {
          if (result.kind !== "Witness") refusals.push(result.reason);
          else if (result.placement.sampled) {
            measured.push(result.placement.sampled);
            unavailable.push(...(result.placement.unobservedSamples ?? []));
            if (job.placement.samples?.some((sample) => sample.solidTop)) taken = job;
          }
        }
        return result;
      };
      try {
        const installed = { ...operations, measure };
        const host = new InstalledLayoutRegistry([furnishingCapability(edition, installed)]);
        const before = journal.snapshot();
        const result = await host.handle(
          journal,
          {
            ...base,
            entities: [
              { id: "counter", type: work, reuse: "new" },
              { id: "visitor", type: settleType, reuse: "new" },
            ],
            constraints: [
              author.require("use", p.seatedUse, author.ref("counter")),
              author.require(
                "assignment",
                p.assigned,
                author.ref("counter"),
                author.ref("visitor"),
              ),
            ],
          },
          stop,
        );
        const geometry = table.visual();
        if (!geometry?.length) throw Error("Expected actual indexed table stock");
        if (support === "grounded" || support === "partialTop") {
          if (support === "grounded") originalGeometry = geometry;
          else {
            expect(geometry).toEqual(originalGeometry);
            expect(
              measured.some((results) => results.includes(false) && results.includes(true)),
              canonicalJson({ measured, samples: taken?.placement.samples ?? [], result }),
            ).toBe(true);
          }
          expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
          const cold = WorldJournal.recover(
            genesis,
            structuredClone(journal.captureRootCheckpoint()),
          );
          expect(
            await restoreFurnishing(
              cold,
              {
                ...installed,
                propose() {
                  throw Error("An exact cold binding must not be replanned");
                },
              },
              stop,
              edition,
            ),
          ).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                owner: parseDurableId("layout:counter", ""),
                provider: builder,
              }),
              expect.objectContaining({
                owner: parseDurableId("layout:visitor", ""),
                provider: settleProvider,
              }),
            ]),
          );
        } else {
          expect(geometry).toEqual(originalGeometry);
          expect(result).toEqual({
            kind: "Unresolved",
            reason: support === "absentTop" ? "IncompleteContext" : "RejectedAssignment",
          });
          if (support === "raised" || support === "shifted")
            expect(refusals).toContain("MissingContact");
          expect(journal.head()).toBe(before.head);
          expect(journal.read()).toBe(before.view);
          expect(journal.batches(undefined, 2)).toEqual([]);
          expect(journal.commandReceipts(undefined, 2)).toEqual([]);
          if (support === "absentTop") expect(unavailable.length).toBeGreaterThan(0);
          if (support === "belowTop") {
            // The very same actual point still has a visible indexed face.
            // A plain visibility caller never opts into attachment backing.
            if (!taken || !taken.placement.samples) throw Error("Missing actual use trial");
            const received = await measure(
              {
                ...taken,
                placement: {
                  ...taken.placement,
                  samples: taken.placement.samples.map(({ part, point }) => ({ part, point })),
                },
              },
              stop,
            );
            expect(received).toMatchObject({ kind: "Witness", placement: { sampled: [true] } });
          }
          if (support === "raised" || support === "belowTop") {
            // This is the intact accepted archive generated by the previous
            // production verifier, not a forged receipt or changed recipe.
            const archive = oldArchive(support === "belowTop");
            const cold = WorldJournal.recover(genesis, archive);
            expect(cold.read().asset(parseDurableId("layout:counter", ""))?.recipe.provider).toBe(
              builder,
            );
            await expect(
              restoreFurnishing(
                cold,
                {
                  ...installed,
                  propose() {
                    throw Error("A cold support refusal cannot plan new stock");
                  },
                },
                stop,
                edition,
              ),
            ).rejects.toThrow("Floor readback incomplete: RejectedAssignment");
            expect(cold.captureRootCheckpoint()).toEqual(archive);
          }
        }
      } finally {
        await telemetry.shutdown();
      }
    }
  },
);

/** @param pack - Unchanged base fixture, including its validated executable links.
 * @param provider - Operation this new exact edition declares. @param outputType - Product that accepts the input.
 * @returns Opt-in edition without changing the historical support test manifests. */
function woodChoices(
  pack: AssetProviderPack,
  provider: string,
  outputType: string,
): AssetProviderPack {
  const { current } = pack;
  return {
    current: {
      ...current,
      manifest: {
        ...current.manifest,
        version: current.manifest.version + "-choices",
        symbols: current.manifest.symbols.map((symbol) =>
          symbol.id === provider
            ? {
                ...symbol,
                parameterChoices: [{ outputType, parameter: "wood", values: ["oak", "walnut"] }],
              }
            : symbol,
        ),
      },
    },
  };
}

/** @param registry - Exact operation links for this catalog.
 * @param job - Real floor probe using independently supplied parameters.
 * @param record - Reference or committed recipe to rebuild. @returns Whether indexed triangles bind walnut. */
async function drawsWalnut(
  registry: AssetRegistry,
  job: Parameters<FloorOperations["measure"]>[0],
  record: AssetRecipeRecord,
) {
  const operation = registry.open(job.type, job.provider, floorContext);
  const recipe = validatePreparedAsset(record);
  const built = await operation.build(
    {
      prepared: recipe,
      level: 0,
      token: job.operation.token,
      budget: job.operation.budget,
    },
    { signal: stop },
  );
  if (built.kind !== "Witness") throw Error("No real walnut draw");
  const slots = new Set(
    recipe.construction.slots
      .filter(({ appearance }) => appearance === "interior:walnutOil")
      .map(({ id }) => id),
  );
  return built.value.geometry.some((g) => g.surfaces.some((surface) => slots.has(surface.slot)));
}

it("assigns a direct and a member-scoped finish across independently installed providers", async () => {
  const stock = await installedFurnishing();
  const table = tablePack(stock.pin, "grounded").pack;
  const seat = settlePack(stock.pin);
  const basePack = await interior.assets();
  const pair = [
    [builder, work, "counter"],
    [settleProvider, settleType, "visitor"],
  ] as const;
  const entities = pair.map(([, type, id]) => ({ id, type, reuse: "new" as const }));
  const assignment = author.require(
    "assignment",
    p.assigned,
    author.ref("counter"),
    author.ref("visitor"),
  );
  const constraint = (finish: string) =>
    author.require("counterWood", p.wood, author.ref("counter"), finish);
  const rules = [
    {
      id: "local:visitorFinish",
      match: { within: { ref: "counter" }, via: p.assigned, type: settleType, as: "guest" },
      derive: [{ id: "finish", op: p.wood, args: [{ var: "guest" }, "walnut"] }],
    },
  ];
  // The exact same trusted implementations are installed for each edition. The
  // only change is supplying verified opt-in finite domains in the two manifests.
  for (const advertised of [false, true]) {
    const tablePack = advertised ? woodChoices(table, builder, work) : table;
    const seatPack = advertised ? woodChoices(seat, settleProvider, settleType) : seat;
    const edition = await installPlayerFloor([basePack, seatPack, tablePack]);
    const tablePin = edition.metadata.packPin("workshop"),
      seatPin = edition.metadata.packPin("guild");
    if (!tablePin || !seatPin) throw Error("Missing independent stock");
    const links = [
      ...(await tablePack.current.link(tablePin)),
      ...(await seatPack.current.link(seatPin)),
    ];
    const { operations: actual } = await floorFixture(edition, links);
    const placed = new Map<string, Parameters<FloorOperations["measure"]>[0]>();
    let measurements = 0;
    const operations: FloorOperations = {
      ...actual,
      measure(job, signal) {
        measurements++;
        if (job.placement.samples?.length) placed.set(job.provider, job);
        return actual.measure(job, signal);
      },
    };
    const generate = new InstalledLayoutRegistry([furnishingCapability(edition, operations)]);
    const registry = new AssetRegistry(edition.metadata, links);
    if (!advertised) {
      const { base, journal } = await floorFixture(edition, links);
      expect(
        await generate.handle(journal, { ...base, entities, constraints: [assignment] }, stop),
      ).toMatchObject({ kind: "Committed" });
      // Before the repair these valid registered operations could already
      // produce the actual requested walnut meshes outside the projection.
      for (const [provider] of pair) {
        const job = placed.get(provider);
        if (!job) throw Error("No physical stock under the independent provider");
        const request = { ...job, operation: { ...job.operation, params: { wood: "walnut" } } };
        const result = await actual.measure(request, stop);
        if (result.kind !== "Witness") throw Error(canonicalJson(result));
        expect(await drawsWalnut(registry, job, result.recipe)).toBe(true);
      }
    }

    const { base, genesis, journal } = await floorFixture(edition, links);
    measurements = 0;
    placed.clear();
    const result = await generate.handle(
      journal,
      { ...base, entities, constraints: [assignment, constraint("walnut")], rules },
      stop,
    );
    if (!advertised) {
      expect(result).toEqual({ kind: "Unresolved", reason: "Unsupported" });
      expect(measurements).toBe(0);
      expect(journal.batches(undefined, 2)).toEqual([]);
      continue;
    }
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    expect(measurements).toBe(4);
    const archive = journal.captureRootCheckpoint();
    const recovered = WorldJournal.recover(genesis, structuredClone(archive));
    const display = await restoreFurnishing(
      recovered,
      {
        ...actual,
        measure(job, signal) {
          expect(job.retained).toBeDefined();
          return actual.measure(job, signal);
        },
        propose() {
          throw Error("A choice in a retained recipe cannot replan the floor");
        },
      },
      stop,
      edition,
    );
    for (const [provider, type, key] of pair) {
      const owner = parseDurableId("layout:" + key, "");
      const job = placed.get(provider),
        binding = recovered.read().asset(owner);
      if (!job || !binding) throw Error("Missing independently bound stock");
      expect(job.operation.params).toEqual({ wood: "walnut" });
      expect(binding.recipe.provider).toBe(provider);
      expect(display.find((row) => row.owner === owner)).toMatchObject({
        provider,
        type,
        params: { wood: "walnut" },
      });
      expect(await drawsWalnut(registry, job, binding.recipe)).toBe(true);
    }
    expect(recovered.captureRootCheckpoint()).toEqual(archive);

    const refused = await floorFixture(edition, links);
    measurements = 0;
    expect(
      await generate.handle(
        refused.journal,
        { ...refused.base, entities, constraints: [assignment, constraint("maple")], rules },
        stop,
      ),
    ).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    expect(measurements).toBe(0);
    expect(refused.journal.batches(undefined, 2)).toEqual([]);
    expect(refused.journal.commandReceipts(undefined, 2)).toEqual([]);
  }
});

it("uses a coplanar work interface declared by a different builder than the seated pose", async () => {
  const { pin } = await installedFurnishing();
  const seat = settlePack(pin);
  const content = await interior.assets();
  const sampled = new Map<string, Parameters<FloorOperations["measure"]>[0]>();
  for (const band of [undefined, "planar", "below", "above"] as const) {
    const table = tablePack(pin, "grounded", band).pack;
    const edition = await installPlayerFloor([content, table, seat]);
    const tablePin = edition.metadata.packPin("workshop"),
      seatPin = edition.metadata.packPin("guild");
    if (!tablePin || !seatPin) throw Error("Independent contact providers not installed");
    const { operations, genesis, base, journal } = await floorFixture(edition, [
      ...(await table.current.link(tablePin)),
      ...(await seat.current.link(seatPin)),
    ]);
    if (band) {
      // Probe the same actual posed triangles in both builders without using
      // the layout's patch-domain filter. Only the table's port descriptor changed.
      for (const provider of [builder, settleProvider]) {
        const prior = sampled.get(provider);
        if (!prior || !prior.placement.samples?.some(({ solidTop }) => solidTop))
          throw Error("Baseline has no physical sample for the independent provider");
        const proof = await operations.measure(
          {
            ...prior,
            operation: { ...prior.operation, catalog: edition.metadata.lock },
          },
          stop,
        );
        expect(proof).toMatchObject({ kind: "Witness", placement: { sampled: [true] } });
        if (proof.kind !== "Witness" || provider !== builder || band !== "planar") continue;
        const recipe = validatePreparedAsset(proof.recipe);
        const surface = recipe.construction.supports.find(({ mode }) => mode === "supports");
        expect(surface?.clearance?.min[1]).toBe(0);
        expect(surface?.clearance?.max[1]).toBe(0);
        const slab = recipe.construction.colliders.find(({ part }) => part === surface?.part);
        if (slab?.response !== "solid" || slab.shape.kind !== "box")
          throw Error("No physical slab");
        expect(slab.shape.size[1]).toBeGreaterThan(0.02);
        // A 2D contact domain is not a collider. An analytic box still needs
        // a strictly positive extent independently of the port declaration.
        const [width, , depth] = slab.shape.size;
        expect(() =>
          validatePreparedAsset({
            ...recipe,
            construction: {
              ...recipe.construction,
              colliders: recipe.construction.colliders.map((row) =>
                row === slab
                  ? {
                      ...slab,
                      shape: { kind: "box", size: [width, 0, depth] },
                    }
                  : row,
              ),
            },
          }),
        ).toThrow("Expected a positive finite value");
      }
    }
    const host = new InstalledLayoutRegistry([
      furnishingCapability(edition, {
        ...operations,
        async measure(job, signal) {
          const proof = await operations.measure(job, signal);
          if (!band && proof.kind === "Witness" && proof.placement.sampled?.includes(true))
            sampled.set(job.provider, job);
          return proof;
        },
      }),
    ]);
    const result = await host.handle(
      journal,
      {
        ...base,
        entities: [
          { id: "counter", type: work, reuse: "new" },
          { id: "visitor", type: settleType, reuse: "new" },
        ],
        constraints: [
          author.require("use", p.seatedUse, author.ref("counter")),
          author.require("assignment", p.assigned, author.ref("counter"), author.ref("visitor")),
        ],
      },
      stop,
    );
    if (band === "above" || band === "below") {
      expect(result).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
      expect(journal.batches(undefined, 2)).toEqual([]);
      expect(journal.commandReceipts(undefined, 2)).toEqual([]);
      continue;
    }
    expect(result, canonicalJson({ band: band ?? "volume", result })).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    if (band === "planar") {
      const archive = journal.captureRootCheckpoint();
      const restored = WorldJournal.recover(genesis, archive);
      expect(await restoreFurnishing(restored, operations, stop, edition)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ provider: builder, type: work }),
          expect.objectContaining({
            provider: settleProvider,
            type: settleType,
            station: "counter",
          }),
        ]),
      );
      expect(restored.captureRootCheckpoint()).toEqual(archive);
    }
  }
});
