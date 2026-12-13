import {
  author,
  canonicalJson,
  freezeData,
  parseDurableId,
  parseLocalId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { DurableId, GenerationDraft, GenerationIR } from "@scenurgy/contracts";
import {
  siteContext,
  siteFrame,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldHead } from "@scenurgy/world";
import type { NativeConnectDemand } from "./native-connect-geometry";

const namespace = "routeconnect";
const sym = (label: string) => parseSymbol(namespace + ":" + label, "");
const scalar = { kind: "number" } as const;
const role = parseLocalId("connector", "");
const operation = sym("connect");
const identifier = parseLocalId("join", "");
export const routeConnect = freezeData({
  namespace,
  role,
  operation,
  provider: sym("build.level"),
  type: sym("Road"),
  material: sym("paving"),
  finish: sym("finish"),
  static: sym("immobile"),
});
export const nativeConnectSitePack: SiteProviderPack = freezeData({
  namespace,
  version: "1.0.0",
  recipes: [],
  externalStock: [
    { provider: routeConnect.provider, output: routeConnect.type, version: "native-contact/1" },
  ],
  symbols: [
    { id: routeConnect.type, kind: "type", label: "Supported road connector" },
    {
      id: routeConnect.provider,
      kind: "provider",
      label: "Native Routes level section",
      outputs: [routeConnect.type],
    },
    {
      id: operation,
      kind: "operation",
      label: "Connect two surveyed local road ends",
      signature: {
        args: [scalar, scalar, scalar, scalar, scalar, scalar, scalar],
        result: { kind: "boolean" },
      },
    },
    ...[routeConnect.material, routeConnect.finish, routeConnect.static].map((id) => ({
      id,
      kind: "value" as const,
      label: id,
    })),
  ],
  usage: {
    [operation]:
      "Station X and Z of each existing dry road end, width and headroom in millimetres, maximum approach grade in parts per thousand. Requires explicit host deployment.",
  },
});
const region = { frame: siteFrame, min: [-64, -64, -64], max: [64, 64, 64] } as const;
const commit = {
  extent: "declaredRoles",
  evidence: "staticGeometry",
  allowPartial: false,
} as const;

/** One ordinary authored demand for the explicit opt-in edition, not a grant. */
export function nativeConnectDraft(
  head: WorldHead,
  commandId: DurableId,
  input: NativeConnectDemand,
): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    commandId,
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalog: head.catalog,
    expectedRevision: head.revision,
    context: siteContext,
    scope: { ...region, unit: "m" },
    commit,
    entities: [{ id: role, type: routeConnect.type, reuse: "new" }],
    constraints: [
      author.require(
        identifier,
        operation,
        ...input.stations[0],
        ...input.stations[1],
        input.widthMm,
        input.headroomMm,
        input.gradePermille,
      ),
    ],
  };
}

/** Discriminate on admitted, registered vocabulary, not a preset or a wire hint. */
export function requestsNativeConnect(ir: GenerationIR) {
  return ir.constraints.some(
    ({ expression }) => expression.kind === "call" && expression.op === operation,
  );
}
export function nativeConnectorOwner(fingerprint: string): DurableId {
  return parseDurableId(namespace + ":" + fingerprint, "");
}

/** Independently replay identical normalized parameters and refuse malformed or
 * unimplemented geometry instead of borrowing an opaque provider default. */
export function normalizeNativeDemand(fields: readonly unknown[]): NativeConnectDemand | undefined {
  if (fields.length !== 7 || fields.some((n) => typeof n !== "number" || !Number.isSafeInteger(n)))
    return;
  const [a, b, c, d, widthMm, headroomMm, gradePermille] = fields as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  if (
    ![a, b, c, d].every((n) => n > 0 && n < 47) ||
    (a === c && b === d) ||
    widthMm < 2000 ||
    widthMm > 4000 ||
    widthMm % 250 ||
    headroomMm < 1250 ||
    headroomMm > 5000 ||
    headroomMm % 125 ||
    gradePermille < 1 ||
    gradePermille > 1000
  )
    return;
  return {
    stations: [
      [a, b],
      [c, d],
    ],
    widthMm,
    headroomMm,
    gradePermille,
  };
}
export function readNativeDemand(ir: GenerationIR) {
  const [entry, extra] = ir.constraints,
    [r, other] = ir.entities;
  if (
    !entry ||
    extra ||
    !r ||
    other ||
    r.id !== role ||
    r.type !== routeConnect.type ||
    r.reuse !== "new" ||
    r.subject ||
    r.design ||
    r.worldRef ||
    entry.id !== identifier ||
    entry.strength !== "hard" ||
    entry.inherited ||
    entry.expression.kind !== "call" ||
    entry.expression.op !== operation ||
    ir.expectedRevision !== 1 ||
    ir.effectiveSeed !== ir.seed ||
    ir.rules.length ||
    ir.overrides.length ||
    Object.keys(ir.shapes).length ||
    canonicalJson(ir.scope) !== canonicalJson(region) ||
    canonicalJson(ir.commit) !== canonicalJson(commit)
  )
    return;
  return normalizeNativeDemand(
    entry.expression.args.map((a) => (a.kind === "literal" ? a.value : undefined)),
  );
}
