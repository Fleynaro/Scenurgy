import { linkAssetProvider, sealAssetRecipe } from "@scenurgy/asset-sdk";
import type {
  AssetProviderPack,
  PreparedAsset,
  ProviderControl,
  ProviderInput,
} from "@scenurgy/asset-sdk";
import { parseSymbol } from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import {
  decodeChairParameters,
  floorPolicy as p,
  JoineryChairProvider,
  linkInteriorChair,
} from "@scenurgy/interior-pack";
import type { ChairParameters } from "@scenurgy/interior-pack";

export const settleType = "guild:ReadingSettle";
export const settleProvider = parseSymbol("guild:highBack", "");

/** A separately registered wide high-backed settle, sharing only the underlying public
 * stock construction algorithm. Both streams contain the taller timber and the actual
 * preparation has its own operation, manifest digest and reconstructed durable recipe. */
class ReadingSettleProvider extends JoineryChairProvider {
  /** @param input - Fresh validated stock choices, further constrained by this authored design.
   * @param control - Real compute lifetime and work budget. @returns Actual independently pinned construction. */
  public override async prepare(input: ProviderInput<ChairParameters>, control: ProviderControl) {
    const result = await super.prepare(
      { ...input, params: { ...input.params, width: 0.69, seatHeight: 0.56, backHeight: 0.58 } },
      control,
    );
    if (result.kind !== "Witness") return result;
    const {
      packageDigest,
      catalog,
      dependencyFingerprint,
      recipeVersion,
      construction,
      parameters,
      trim,
    } = result.value;
    return {
      kind: "Witness" as const,
      value: await sealAssetRecipe({
        provider: settleProvider,
        packageDigest,
        catalog,
        dependencyFingerprint,
        recipeVersion,
        construction,
        parameters,
        trim,
      }),
    };
  }
}

/** @param pin - Own verified manifest. @param dependency - Pinned public construction codec.
 * @returns A normal SDK installation link. The decoder and mesher validate the actual chosen recipe on cold reads. */
function linkSettle(pin: PackPin, dependency: PackPin) {
  return linkAssetProvider({
    id: settleProvider,
    pin,
    params: decodeChairParameters,
    prepared: (recipe: PreparedAsset) => recipe,
    create: () => {
      const settle = new ReadingSettleProvider(pin.digest);
      const geometry = linkInteriorChair(dependency).open();
      return { prepare: settle.prepare.bind(settle), build: geometry.build.bind(geometry) };
    },
  });
}

/** @param dependency - Exact chair installation supporting this provider's mesh operation.
 * @returns One portable supplier. The local host and worker must each link the same pin. */
export function settlePack(dependency: PackPin): AssetProviderPack {
  return {
    current: {
      manifest: {
        namespace: "guild",
        version: "1.0.0",
        schemaVersion: 1,
        dependencies: [dependency],
        symbols: [
          { id: settleType, label: "Reading settle", kind: "type", parents: [p.seating] },
          {
            id: settleProvider,
            label: "High-backed timber settle",
            kind: "provider",
            outputs: [settleType],
          },
        ],
      },
      link: (pin) => [linkSettle(pin, dependency)],
    },
  };
}
