import type {
  SiteProviderLink,
  SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists/input";
import { clearWidth, serviceFloor } from "./site/plan";
import { buildWing } from "./site/project";
import { verifyWing } from "./site/readback";

/** @param extended - A connected spine requires more reserve than a single
 * service volume. Site may backtrack to a smaller offer unless a hard type,
 * provider or floor demand forbids it. No furniture identity enters this pack.
 * @param version - The installed recipe, never a director-controlled rendering switch. */
function offer(extended: boolean, version: "1.0.0" | "1.1.0"): SiteProviderLink {
  const tag = extended ? "Wing" : "Gallery";
  return {
    form: "rooms:" + tag,
    type: "rooms:" + tag,
    provider: "rooms:build." + tag,
    version,
    services: ["rooms:Interior"],
    width: 3,
    depth: 3,
    water: false,
    entrance: true,
    useApproach: false,
    parcel: { widthM: 13, depthM: extended ? 39 : 14 },
    floors: 1,
    maxFloors: extended ? 2 : 1,
    build: buildWing(extended, version === "1.1.0"),
    verify: (item, mesh) => verifyWing(extended, item, mesh),
  };
}
const recipes = [offer(true, "1.0.0"), offer(false, "1.0.0")];
/** The old facing crossed arch chords. Retain that exact provider for locked
 * worlds; cosmetic corrections must not rewrite their measured surfaces. */
export const legacyRoomsV1: SiteProviderPack = {
  namespace: "rooms",
  version: "1.0.0",
  symbols: [
    { id: "rooms:Interior", kind: "type", label: "Furnishable modular interior" },
    {
      id: "rooms:use.Interior",
      kind: "operation",
      label: "Provide an accessible interior",
      signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
    },
    ...recipes.flatMap((r) => [
      {
        id: r.type,
        kind: "type" as const,
        label: r.maxFloors > 1 ? "Connected modular wing" : "Modular gallery",
        parents: r.services,
      },
      {
        id: r.provider,
        kind: "provider" as const,
        label: "Construct " + r.type,
        outputs: [r.type],
      },
    ]),
  ],
  uses: [{ type: "rooms:Interior", operation: "rooms:use.Interior" }],
  contacts: ["site:Work", "site:Rest", "site:Storage", "site:Sleep", "site:Light"].map(
    (dependency) => ({
      parent: "rooms:Interior",
      dependency,
      interior: { surface: serviceFloor, margin: 0.48, headroom: 2.26, aisle: clearWidth },
    }),
  ),
  usage: {
    "rooms:Interior":
      "Modular accessible interior. Request site:servedBy(interior, item) to furnish its measured floor.",
    "rooms:Wing": "Connected rooms with through aisle. site:floors 1 or 2; two means real stairs.",
    "rooms:Gallery": "Compact, single-level service room with a swept entrance.",
  },
  recipes,
};
const current: SiteProviderPack = {
  ...legacyRoomsV1,
  version: "1.1.0",
  recipes: [offer(true, "1.1.0"), offer(false, "1.1.0")],
};
export default current;
