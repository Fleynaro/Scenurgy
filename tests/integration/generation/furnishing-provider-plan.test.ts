import { expect, it } from "vitest";
import type { AssetProviderPack, ProviderData, ProviderResult } from "@scenurgy/asset-sdk";
import { author, canonicalJson, parseSymbol } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import {
  floorContext,
  furnishingCapability,
  installedFurnishing,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { FloorOperations } from "@scenurgy/interior-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { planFloor } from "../../../apps/client/assets/committed/floor-work";
import { bundledAssetPacks } from "../../../apps/client/assets/committed/installed-packs";
import { runStaticAsset } from "../../../apps/client/assets/committed/static-asset-client";
import { installPlayerFloor } from "../../../apps/client/player/capabilities/floor-installation";
import { worker } from "../perception/floor-worker";
import { floorFixture } from "./floor-fixture";
import { settlePack, settleProvider, settleType } from "./reading-settle";

type Probe = ProviderResult<ProviderData>;
type Step = "plan" | "prepare" | "build";

/** @param pack - Independently installed real timber and its pinned linked reference recipe.
 * @param run - The advisory phase this provider requires before fresh preparation.
 * @param actions - Observed SDK calls without substituting the prepare or build implementations.
 * @returns The same provider edition with observable public planning in this test realm only. */
function planningPack(
  pack: AssetProviderPack,
  run: () => Probe,
  actions: Step[],
): AssetProviderPack {
  return {
    ...pack,
    current: {
      ...pack.current,
      async link(pin) {
        return (await pack.current.link(pin)).map((linked) => ({
          ...linked,
          open() {
            const real = linked.open();
            return {
              plan(input, control) {
                actions.push("plan");
                control.signal.throwIfAborted();
                expect(input.outputType).toBe(settleType);
                expect(input.reads).toEqual([]);
                return Promise.resolve(run());
              },
              prepare(input, control) {
                actions.push("prepare");
                return real.prepare(input, control);
              },
              build(input, control) {
                actions.push("build");
                return real.build(input, control);
              },
            };
          },
        }));
      },
    },
  };
}

it("does not publish an enrolled provider when its declared fresh plan cannot be bound", async () => {
  const installation = await installedFurnishing();
  const timber = settlePack(installation.pin);
  const legacy = [...bundledAssetPacks, timber];
  const edition = await installPlayerFloor(legacy);
  const { base, genesis } = await floorFixture(edition);
  const signal = new AbortController().signal;
  const telemetry = new Telemetry("test.furnishing-provider-plan", false),
    parent = telemetry.start("test.fresh-stock-step");
  const trace = telemetry.inject(parent);
  const command = canonicalJson({
    ...base,
    entities: [
      { id: "desk", type: p.station, reuse: "new" },
      { id: "reader", type: settleType, reuse: "new" },
    ],
    constraints: [
      author.require("assign", p.assigned, author.ref("desk"), author.ref("reader")),
      author.require("working", p.seatedUse, author.ref("desk")),
    ],
  });
  const steps: Step[] = [];
  let decision: Probe | undefined = {
    kind: "NeedsDependencies",
    reads: [
      {
        key: "bearing",
        contract: parseSymbol("guild:loadBearingFloor", ""),
        request: { height: 0 },
      },
    ],
  };
  const enabled = [
    ...bundledAssetPacks,
    planningPack(
      timber,
      () => {
        if (!decision) throw Error("A retained recipe must not reopen an old plan");
        return decision;
      },
      steps,
    ),
  ];

  /** @param packs - Realm-local trusted execution only; manifests and World are unchanged.
   * @returns A real worker/host for fresh and cold operations on the same lock. */
  function createHost(packs: readonly AssetProviderPack[], lifetime = signal) {
    const pool = worker(telemetry, lifetime, packs);
    const packets: string[] = [];
    const negative: string[] = [];
    const operations: FloorOperations = {
      propose: (plan, stop) => planFloor(pool, plan, telemetry, trace, stop),
      async measure(job, stop) {
        const measured = await runStaticAsset(
          pool,
          { ...job, setting: floorContext.setting, manifests: edition.manifests },
          telemetry,
          stop,
          trace,
        );
        packets.push(canonicalJson([job.provider, job.retained !== undefined, measured]));
        if (job.provider === settleProvider && measured.kind === "Unknown")
          negative.push(measured.reason);
        return measured;
      },
    };
    return {
      operations,
      packets,
      negative,
      service: new InstalledLayoutRegistry([furnishingCapability(edition, operations)]),
      dispose: () => {
        pool.dispose();
      },
    };
  }
  const enrolled = createHost(enabled);
  const unplanned = createHost(legacy);
  try {
    /** @param reason - Exact bounded worker response; no World facts or receipts may be created. */
    async function refuse(reason: string) {
      steps.length = 0;
      const denied = new WorldJournal(genesis);
      const original = denied.snapshot();
      expect(await enrolled.service.handle(denied, command, signal)).toMatchObject({
        kind: "Unresolved",
      });
      expect(steps).toEqual(["plan"]);
      expect(enrolled.negative.at(-1)).toBe(reason);
      expect(denied.head()).toBe(original.head);
      expect(denied.read()).toBe(original.view);
      expect(denied.batches(undefined, 2)).toEqual([]);
      expect(denied.commandReceipts(undefined, 2)).toEqual([]);
    }
    await refuse("IncompleteContext");

    // A real hint has no read/plan-data binding on this static path. It
    // must not be quietly discarded, and the registry is not a new writer.
    decision = { kind: "Witness", value: { protectedAisleMetres: 0.9 } };
    await refuse("IncompleteContext");
    decision = { kind: "Unknown", reason: "BudgetExceeded" };
    await refuse("BudgetExceeded");

    // Payload-free authorization affects scheduling only. Exact native
    // evidence, recipes, bindings and the original saved bytes must agree.
    decision = { kind: "Witness", value: null };
    enrolled.packets.length = steps.length = 0;
    const former = new WorldJournal(genesis),
      current = new WorldJournal(genesis);
    const expected = await unplanned.service.handle(former, command, signal);
    const result = await enrolled.service.handle(current, command, signal);
    expect(expected.kind, canonicalJson(expected)).toBe("Committed");
    expect(result).toEqual(expected);
    expect(steps.slice(0, 3)).toEqual(["plan", "prepare", "build"]);
    expect(enrolled.packets).toEqual(unplanned.packets);
    const saved = current.captureRootCheckpoint();
    expect(canonicalJson(saved)).toBe(canonicalJson(former.captureRootCheckpoint()));

    // Disable planning outright for this exact recovered operation. The
    // real cold receiver must instead build from the retained recipe.
    decision = undefined;
    steps.length = 0;
    const cold = WorldJournal.recover(genesis, structuredClone(saved));
    const roles = await restoreFurnishing(
      cold,
      {
        ...enrolled.operations,
        propose() {
          throw Error("Cold publication must not select a new placement");
        },
      },
      signal,
      edition,
    );
    expect(roles).toHaveLength(2);
    expect(steps).toEqual(["build"]);
    for (const { owner } of roles)
      expect(cold.read().asset(owner)).toEqual(current.read().asset(owner));

    // Even an about-to-succeed prerequisite cannot dispatch preparation
    // when the same attempt retires inside the installed planning operation.
    const stop = new AbortController();
    const cancelled: Step[] = [];
    const cancelling = createHost(
      [
        ...bundledAssetPacks,
        planningPack(
          timber,
          () => {
            stop.abort();
            return { kind: "Witness", value: null };
          },
          cancelled,
        ),
      ],
      stop.signal,
    );
    try {
      const sealed = new WorldJournal(genesis);
      const original = sealed.snapshot();
      await expect(cancelling.service.handle(sealed, command, stop.signal)).rejects.toMatchObject({
        name: "AbortError",
      });
      await new Promise<void>((ready) => setImmediate(ready));
      expect(cancelled).toEqual(["plan"]);
      expect(sealed.head()).toBe(original.head);
      expect(sealed.read()).toBe(original.view);
      expect(sealed.commandReceipts(undefined, 2)).toEqual([]);
    } finally {
      cancelling.dispose();
    }
  } finally {
    enrolled.dispose();
    unplanned.dispose();
    telemetry.finish(parent, "ok");
    await telemetry.shutdown();
  }
}, 15000);
