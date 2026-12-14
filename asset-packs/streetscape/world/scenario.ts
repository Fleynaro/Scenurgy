import { galleryArticulation } from "@scenurgy/asset-sdk/gallery-provider";
import { defineRigidFixtureProvider } from "@scenurgy/asset-sdk/rigid-fixture";
import { ContractFault } from "@scenurgy/contracts";
import {
  createRigidFixtureScenario,
  installRigidFixture,
} from "@scenurgy/generation/rigid-fixture";
import { key } from "../construction/frame";
import fence from "../fence";
import { fenceWorldFields } from "./fields";

/** A new opt-in lock, not a patch on the existing street inventory. The
 * Gallery still includes the unbroken masonry and gate-less timber runs. */
const rules = {
  setting: key("fenceScenario"),
  operation: key("matchesFenceSurvey"),
};
const manifest = {
  namespace: "streetscape",
  version: "2.0.0-fence",
  schemaVersion: 1,
  dependencies: [],
  symbols: [
    ...fence.symbols,
    {
      kind: "value",
      id: key("runtimeFence"),
      label: "Surveyed fence gate with rigid moving contacts",
    },
    { kind: "setting", id: rules.setting, label: "Standalone fence with one operating gate" },
    {
      kind: "operation",
      id: rules.operation,
      label: "The complete post survey and gate construction match the requested controls",
      signature: { args: [{ kind: "entity" }, { kind: "text" }], result: { kind: "boolean" } },
    },
  ],
} as const;
const source = fence.mechanical;
const provider = defineRigidFixtureProvider({
  provider: source.operation,
  outputType: source.kind,
  path: "/streetscape/fence",
  parse(input, exact) {
    // The installation includes a leaf by default. Never promote a saved
    // incomplete survey or an explicitly static wall into moving stock.
    const parameters = source.parse(
      !exact && input && typeof input === "object" && !Array.isArray(input)
        ? { gate: true, ...input }
        : input,
      exact,
    );
    if (!parameters.gate)
      throw new ContractFault(
        "InvalidAsset",
        "/streetscape/fence/gate",
        "A swinging bay is required",
      );
    return parameters;
  },
  plan(parameters) {
    const { construction, joints, materialize } = source.survey(parameters);
    const motion = galleryArticulation(joints);
    motion.capture(construction);
    return { construction, mechanisms: motion.inventory(), materialize };
  },
});
let installed: ReturnType<typeof installRigidFixture> | undefined;

/** Survey endpoints lie within ±32m, one gate spans at most 4m and may
 * swing in either direction; the verifier still measures the complete
 * stroke, indexed triangles and every native body sphere on admission. */
export const fenceWorldScenario = createRigidFixtureScenario({
  ...fenceWorldFields,
  namespace: manifest.namespace,
  stem: "Fence",
  type: source.kind,
  requirement: "survey",
  bounds: { min: [-48, -48, -48], max: [48, 48, 48] },
  rules,
  installation: () => (installed ??= installRigidFixture(provider, source.operation, manifest)),
});
