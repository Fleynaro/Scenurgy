import type { SiteEditionLink } from "./editions";
import type { FloorRecipientLink } from "./floor-recipient-contract";

/** Dedicated locally deployable edition. The existing Standard and Workroom locks stay exact. */
export const joinedFloorCatalog =
  "9e2fb1d0123b9f145e6d48979505a7ef627c1e0ef20ef55ff463fafff606b507";

/** @returns Provider namespace's caller and the independent verified workroom Site installation. */
export async function assembleJoinedFloor() {
  const [{ assembleWorkroomSite }, interior] = await Promise.all([
    import("./workroom-link"),
    import("@scenurgy/interior-pack"),
  ]);
  const { placedJoineryManifest: manifest, placedJoineryFloorUse: native } = interior;
  const kit = await assembleWorkroomSite([
    {
      namespace: manifest.namespace,
      version: manifest.version,
      symbols: manifest.symbols,
      dependencies: manifest.dependencies,
      recipes: [],
      externalStock: [
        { provider: native.provider, output: native.output, version: native.version },
        {
          provider: "interior:joineryTable",
          output: "interior:Table",
          version: "external-joinery/v1",
        },
      ],
    },
  ]);
  const pin = kit.metadata.packPin(manifest.namespace);
  if (!pin) throw Error("Exact placed joinery provider not installed");
  const link: FloorRecipientLink = Object.freeze({
    ...native,
    operation: interior.linkPlacedJoineryChair(pin),
  });
  return Object.freeze({ kit, link });
}

let cached: ReturnType<typeof assembleJoinedFloor> | undefined;
/** @returns Original exact supporting and receiving installation; never the current default. */
export function loadJoinedFloor() {
  return (cached ??= assembleJoinedFloor().then((v) => {
    if (v.kit.metadata.lock !== joinedFloorCatalog) throw Error("Wrong joined floor edition");
    return v;
  }));
}

export default [
  { catalog: joinedFloorCatalog, load: async () => (await loadJoinedFloor()).kit },
] satisfies readonly SiteEditionLink[];
