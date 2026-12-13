import { freezeData } from "@scenurgy/contracts";
import { seatedSitePack } from "./habitat";
import type { SiteProviderPack } from "./installation";
import { collectorBankSitePack } from "./regional";

// Detached editions: no loader, default registration, or historic stock upgrade.
// A surface sampler predicts the OUTSIDE datum only. The keyed provider below
// commissions an actual, deliberately constructed solid, not natural geology.
const base = seatedSitePack.landscape;
if (!base) throw Error("Missing ground sampler");
const version = "1.9.0-prepared-dry.1";
export const preparedDrySitePack: SiteProviderPack = freezeData({
  namespace: seatedSitePack.namespace,
  symbols: structuredClone(seatedSitePack.symbols),
  recipes: [],
  version,
  landscape: { ...base, version, foundationBand: "prepared-dry/v1" },
});

export const prepareOperation = "streetjunctions:prepare";
const text = { kind: "text" } as const;
const scalar = { kind: "number" } as const;
export const preparedJunctionSitePack: SiteProviderPack = freezeData({
  ...collectorBankSitePack,
  version: "1.2.0",
  symbols: [
    ...collectorBankSitePack.symbols,
    {
      id: prepareOperation,
      kind: "operation",
      label: "Bilateral dry foundation study",
      signature: {
        args: [text, { kind: "geometry" }, text, scalar, scalar, scalar],
        result: { kind: "boolean" },
      },
    },
  ],
  usage: {
    ...collectorBankSitePack.usage,
    [prepareOperation]:
      "Frontage key, same bank path, river, reach from the hub rim (mm), depth of the finished seat below grade (mm), total cut limit (mm). Both owners must request identical measures on a new dry pair. Detached measurement only; no work on a retained field, span or water.",
  },
});
