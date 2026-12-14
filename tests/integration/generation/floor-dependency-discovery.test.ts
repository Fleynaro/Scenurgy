import { linkAssetProvider, sealAssetRecipe } from "@scenurgy/asset-sdk";
import type { AssetProviderEdition } from "@scenurgy/asset-sdk";
import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { installGenerationPacks } from "@scenurgy/generation/planning";
import {
  decodeChairParameters,
  floorPolicy as p,
  JoineryChairProvider,
  linkInteriorChair,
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
import { expect, it } from "vitest";
import { executeStaticAsset } from "../../../apps/client/assets/committed/static-asset-worker";
import { installPlayerFloor } from "../../../apps/client/player/capabilities/floor-installation";
import { floorFixture } from "./floor-fixture";
import { settlePack, settleType } from "./reading-settle";

const stop = new AbortController().signal;

/** @param manifest - Build-time trusted artifact. @returns Its full versioned identity. */
async function pinOf(manifest: AssetProviderEdition["manifest"]): Promise<PackPin> {
  const { namespace, version } = manifest;
  return { namespace, version, digest: await canonicalHash(manifest) };
}

/** @param namespace - Independent current provider namespace.
 * @param dependency - The only manifest reference to the parent seating interface.
 * @param parent - Subtype declared by that parent, not the original floor pack.
 * @param base - Shared chair constructor used to make independently measured fixture geometry.
 * @param width - Authored design width; both realizations use different actual stock.
 * @returns An executable provider plus a counter proving cold rebuild does not prepare again. */
function seating(
  namespace: string,
  dependency: PackPin,
  parent: string,
  base: PackPin,
  width: number,
) {
  const type = namespace + ":Seat",
    id = parseSymbol(namespace + ":carpentry", "");
  let preparations = 0;
  const edition: AssetProviderEdition = {
    manifest: {
      schemaVersion: 1,
      namespace,
      version: "1.0.0",
      dependencies: [dependency],
      symbols: [
        { id: type, kind: "type", label: namespace + " seat", parents: [parent] },
        { id, kind: "provider", label: namespace + " geometry", outputs: [type] },
      ],
    },
    link: (pin) => [
      linkAssetProvider({
        pin,
        id,
        params: decodeChairParameters,
        prepared: (recipe) => recipe,
        create: () => {
          const stock = new JoineryChairProvider(pin.digest);
          const rebuild = linkInteriorChair(base).open();
          return {
            async prepare(input, control) {
              preparations++;
              const result = await stock.prepare(
                { ...input, params: { ...input.params, width } },
                control,
              );
              if (result.kind !== "Witness") return result;
              const {
                catalog,
                dependencyFingerprint,
                recipeVersion,
                construction,
                parameters,
                trim,
              } = result.value;
              return {
                kind: "Witness",
                value: await sealAssetRecipe({
                  provider: id,
                  catalog,
                  packageDigest: pin.digest,
                  dependencyFingerprint,
                  recipeVersion,
                  construction,
                  parameters,
                  trim,
                }),
              };
            },
            build(job, control) {
              return rebuild.build(job, control);
            },
          };
        },
      }),
    ],
  };
  return { type, id, edition, preparations: () => preparations };
}

it.each(["current", "family"] as const)(
  "publishes stock behind an exact transitive floor dependency from %s registrations",
  async (kind) => {
    const stock = await installedFurnishing();
    const guild = settlePack(stock.pin);
    const intermediate = seating(
      "shared",
      await pinOf(guild.current.manifest),
      settleType,
      stock.pin,
      0.63,
    );
    const chosen =
      kind === "current"
        ? intermediate
        : seating(
            "annex",
            await pinOf(intermediate.edition.manifest),
            intermediate.type,
            stock.pin,
            0.68,
          );
    // Only the retained Guild edition supplies the exact ancestry of the
    // family. The data from the currently distributed Guild need not be floor stock.
    const unrelated = {
      ...guild.current,
      manifest: { ...guild.current.manifest, version: "2.0.0", dependencies: [], symbols: [] },
      link: () => {
        throw Error("An unrelated edition cannot acquire floor authority");
      },
    };
    const installedGuild =
      kind === "current" ? guild : { current: unrelated, retained: [guild.current] };
    const registry = installGenerationPacks([
      {
        id: "shared-stock",
        assets: () =>
          Promise.resolve({
            current: intermediate.edition,
            ...(kind === "family" && { families: [chosen.edition] }),
          }),
      },
      interior,
      { id: "guild", assets: () => Promise.resolve(installedGuild) },
    ]);
    const packs = await registry.assets();
    const edition = await installPlayerFloor(packs);
    expect(edition.metadata.packPin("guild")).toEqual(await pinOf(guild.current.manifest));
    expect((await installPlayerFloor([...packs].reverse())).metadata.lock).toBe(
      edition.metadata.lock,
    );
    const { genesis, journal, base, operations } = await floorFixture(edition);
    const telemetry = new Telemetry("test.floor-supplier", false);
    const widths: number[] = [];
    const measure: FloorOperations["measure"] = async (job, signal) => {
      const { result } = await executeStaticAsset(
        {
          kind: "asset.static",
          version: 1,
          trace: {},
          packet: new TextEncoder().encode(
            canonicalJson({
              ...job,
              setting: floorContext.setting,
              manifests: edition.manifests,
            }),
          ).buffer,
        },
        telemetry,
        signal,
        packs,
      );
      if (result.kind === "Witness" && job.provider === chosen.id)
        widths.push(result.placement.bounds.max[0] - result.placement.bounds.min[0]);
      return result;
    };
    try {
      const actual = { ...operations, measure };
      const host = new InstalledLayoutRegistry([furnishingCapability(edition, actual)]);
      const member = kind === "current" ? "visitor" : "restArea";
      const table = kind === "current" ? "counter" : "drawingBoard";
      const command = canonicalJson({
        ...base,
        entities: [
          { id: member, type: chosen.type, reuse: "new" },
          { id: table, type: p.surface, reuse: "new" },
        ],
        constraints: [
          author.require("use", p.seatedUse, author.ref(table)),
          author.require("directed", p.assigned, author.ref(table), author.ref(member)),
        ],
      });
      expect(await host.handle(journal, command, stop)).toMatchObject({
        kind: "Committed",
        outcome: { revision: 1 },
      });
      const owner = parseDurableId("layout:" + member, ""),
        station = parseDurableId("layout:" + table, "");
      const pin = await pinOf(chosen.edition.manifest);
      expect(journal.read().asset(owner)?.recipe).toMatchObject({
        provider: chosen.id,
        packageDigest: pin.digest,
      });
      expect(journal.read().relations(station, p.assigned, "out", undefined, 2)[0]?.to).toBe(owner);
      expect(widths[0]).toBeCloseTo(kind === "current" ? 0.63 : 0.68, 6);
      const prepared = chosen.preparations();
      const checkpoint = journal.captureRootCheckpoint();
      const recovered = WorldJournal.recover(genesis, structuredClone(checkpoint));
      const cold = await restoreFurnishing(recovered, actual, stop, edition);
      expect(cold).toEqual(
        expect.arrayContaining([expect.objectContaining({ owner, provider: chosen.id })]),
      );
      expect(recovered.read().asset(owner)).toEqual(journal.read().asset(owner));
      expect(chosen.preparations()).toBe(prepared);
      expect(widths.at(-1)).toBeCloseTo(widths[0] ?? 0, 10);
    } finally {
      await telemetry.shutdown();
    }
  },
);

it("does not grant a floor supplier through a name-compatible but wrong dependency artifact", async () => {
  const stock = await installedFurnishing();
  const guild = settlePack(stock.pin);
  const dependency = await pinOf(guild.current.manifest);
  const wrong = {
    ...guild.current,
    manifest: {
      ...guild.current.manifest,
      symbols: guild.current.manifest.symbols.map((row) => ({
        ...row,
        label: row.label + " newer",
      })),
    },
  };
  const child = seating("unlinked", dependency, settleType, stock.pin, 0.65);
  const edition = await installPlayerFloor([{ current: wrong }, { current: child.edition }]);
  expect(edition.metadata.packPin("guild")).toEqual(await pinOf(wrong.manifest));
  expect(edition.metadata.packPin("unlinked")).toBeUndefined();
  const { base, journal, operations } = await floorFixture(edition);
  const before = journal.read();
  const host = new InstalledLayoutRegistry([furnishingCapability(edition, operations)]);
  await expect(
    host.handle(
      journal,
      {
        ...base,
        entities: [{ id: "unproven", type: child.type, reuse: "new" }],
      },
      stop,
    ),
  ).rejects.toMatchObject({ code: "UnknownVocabulary" });
  expect(journal.read()).toBe(before);
  expect(journal.batches(undefined, 2)).toEqual([]);
  expect(journal.commandReceipts(undefined, 2)).toEqual([]);
  expect(child.preparations()).toBe(0);
});

it("checks every exact dependency of a reached supplier before admitting it", async () => {
  const stock = await installedFurnishing();
  const guild = settlePack(stock.pin);
  const dependency = await pinOf(guild.current.manifest);
  const child = seating("incomplete", dependency, settleType, stock.pin, 0.65);
  const absent = { namespace: "absent", version: "1.0.0", digest: "a".repeat(64) };
  await expect(
    installPlayerFloor([
      guild,
      {
        current: {
          ...child.edition,
          manifest: {
            ...child.edition.manifest,
            dependencies: [dependency, absent],
          },
        },
      },
    ]),
  ).rejects.toThrow("Missing or duplicate floor dependency");
  expect(child.preparations()).toBe(0);
  expect((await installPlayerFloor([await interior.assets()])).metadata.lock).toBe(
    stock.metadata.lock,
  );
});
