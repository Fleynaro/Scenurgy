import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { linkAssetProvider, sealAssetRecipe } from "@scenurgy/asset-sdk";
import type { AssetProviderPack, BuiltAsset } from "@scenurgy/asset-sdk";
import {
  author,
  canonicalJson,
  decodeStrictJson,
  parseDurableId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  decodeTableParameters,
  floorPolicy as p,
  JoineryTableProvider,
  linkInteriorTable,
} from "@scenurgy/interior-pack";
import interior from "@scenurgy/interior-pack/manifest";
import {
  furnishingCapability,
  installedFurnishing,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { FloorOperations } from "@scenurgy/interior-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import type { WorldReplayCheckpoint } from "@scenurgy/world";
import { expect, it } from "vitest";
import { executeStaticAsset } from "../../../apps/client/assets/committed/static-asset-worker";
import { installPlayerFloor } from "../../../apps/client/player/capabilities/floor-installation";
import { floorFixture } from "./floor-fixture";
import { settlePack, settleProvider, settleType } from "./reading-settle";

const stop = new AbortController().signal;
const work = parseSymbol("workshop:CopyTable", ""),
  builder = parseSymbol("workshop:copyTable", "");
type Support = "grounded" | "raised" | "shifted";

/** @param base - Exact ordinary construction interface.
 * @param support - Physical transform of one load-bearing part's solid.
 * @returns An independently installed work surface and its real reference build. */
function tablePack(base: PackPin, support: Support) {
  let visual: BuiltAsset["geometry"] | undefined;
  const pack: AssetProviderPack = {
    current: {
      manifest: {
        schemaVersion: 1,
        namespace: "workshop",
        version: support === "grounded" ? "1.0.0" : support === "raised" ? "1.0.1" : "1.0.2",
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
                      colliders: construction.colliders.map((collider) => {
                        if (
                          support === "grounded" ||
                          collider.part !== foot.part ||
                          collider.response !== "solid"
                        )
                          return collider;
                        const [x, y, z] = collider.pose.position;
                        return {
                          ...collider,
                          pose: {
                            ...collider.pose,
                            position:
                              support === "raised"
                                ? ([x, y + 0.035, z] as const)
                                : ([x + 0.12, y, z] as const),
                          },
                        };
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

it.each(["raised", "shifted"] as const)(
  "does not publish two independent providers when a visually grounded table has a %s load-bearing solid",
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
      const measure: FloorOperations["measure"] = async (job, signal) => {
        const { result } = await executeStaticAsset(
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
        if (job.provider === builder && result.kind !== "Witness") refusals.push(result.reason);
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
        if (support === "grounded") {
          originalGeometry = geometry;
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
          expect(result).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
          expect(refusals).toContain("MissingContact");
          expect(journal.head()).toBe(before.head);
          expect(journal.read()).toBe(before.view);
          expect(journal.batches(undefined, 2)).toEqual([]);
          expect(journal.commandReceipts(undefined, 2)).toEqual([]);
          if (support === "raised") {
            // This is the intact accepted archive generated by the previous
            // production verifier, not a forged receipt or changed recipe.
            const source: unknown = JSON.parse(
              readFileSync(
                new URL("./furnishing-solid-support-legacy.json", import.meta.url),
                "utf8",
              ),
            );
            if (
              !source ||
              typeof source !== "object" ||
              !("gzipBase64" in source) ||
              typeof source.gzipBase64 !== "string" ||
              !("sha256" in source) ||
              typeof source.sha256 !== "string"
            )
              throw Error("Invalid checked-in cold support fixture");
            const bytes = gunzipSync(Buffer.from(source.gzipBase64, "base64"), {
              maxOutputLength: 64 * 1024,
            });
            expect(createHash("sha256").update(bytes).digest("hex")).toBe(source.sha256);
            const archive = decodeStrictJson(bytes.toString("utf8")) as WorldReplayCheckpoint;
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
