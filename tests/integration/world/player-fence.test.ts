import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import {
  InstalledWorldMechanisms,
  openInstalledWorldAccess,
} from "@scenurgy/world-host/world-access";
import { WorldJournal } from "@scenurgy/world";
import { parseDurableId } from "@scenurgy/contracts";
import {
  fenceWorldFields,
  fenceWorldCatalog,
  fenceWorldControl,
} from "@scenurgy/streetscape-pack/world/fields";
import { fenceWorldScenario as kit } from "@scenurgy/streetscape-pack/world/scenario";
import {
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { registration } from "../../../apps/client/player/capabilities/fence.player";
import { registration as furniture } from "../../../apps/client/player/capabilities/furniture.player";
import { fixtureRegistration } from "../../../apps/client/player/capabilities/rigid-fixture/editor";
import { receiveFixture } from "../../../apps/client/player/capabilities/rigid-fixture/session";
import { controlAddress } from "../../../apps/client/player/mechanism-motion";
import { mechanismFrame } from "../../../apps/client/rendering/mechanism-frame";

const seed = "6571";
const suffix = "61c35b6c-0b53-439a-ae0a-bb96b58242a3";
const { capability } = registration;
const fields = new Map(capability.parameters.map((p) => [p.id, p.initial]));
const signal = new AbortController().signal;

it("reopens the exact signed gate in Player, including a command through the closed centre", async () => {
  const telemetry = new Telemetry("test", false);
  const observe = (phase: string) => telemetry.observe(phase);
  try {
    expect(playerCapabilities).toContain(capability);
    expect(capability.parameters.map(({ id }) => id)).toEqual(
      fenceWorldFields.fields.map(({ id }) => id),
    );
    for (const p of fenceWorldFields.fields.filter((f) => f.min < 0))
      expect(capability.parameters.find((f) => f.id === p.id)?.inputMode).toBe("text");
    const edits = { opening: "-38", rise: "-0.11", corner: "-21", arch: "-0.12" };
    const request = await capability.author(
      seed,
      suffix,
      new Map([...fields, ...Object.entries(edits)]),
    );
    const genesis = await capability.genesis(request);
    expect(genesis.catalog).toBe(fenceWorldCatalog);
    expect((await resolvePlayerCatalog(genesis.catalog, request)).capability).toBe(capability);
    await expect(furniture.capability.review(request, request.command)).rejects.toThrow();
    const live = await receiveFixture(kit, { kind: "fresh", request }, signal, observe);
    const { journal, binding, motion, model } = live;
    const control = model.mechanisms.controls[0];
    if (!control) throw Error("Missing gate leaf");
    expect(control.id).toBe(fenceWorldControl);
    expect(control.path).toEqual(["gate.1"]);
    expect(control.stops).toBeUndefined();
    expect(motion.at(control).current).toBeCloseTo(0.3, 7);
    expect(mechanismFrame(model).size.every((v) => Number.isFinite(v) && v > 0)).toBe(true);
    const access = openInstalledWorldAccess(journal, [await kit.capability()], {
      installed: new InstalledWorldMechanisms([live.provider]),
      authorize: () => true,
      tick: motion.tick,
    });
    const { world, timeline, catalog } = journal.head();
    await expect(
      access.handle(
        {
          schemaVersion: 1,
          op: "World.Interact",
          world,
          timeline,
          catalog,
          expectedRevision: 1,
          commandId: parseDurableId("player:gateThroughCentre", ""),
          address: controlAddress(binding.owner, control),
          action: { kind: "target", target: 0.8 },
        },
        signal,
      ),
    ).resolves.toMatchObject({ kind: "Committed" });
    for (let i = 0; i < 20; i++) motion.advance();
    expect(motion.at(control).current).toBeCloseTo(0.5, 7);
    const saved = motion.snapshot();
    const cold = WorldJournal.recover(
      genesis,
      structuredClone(journal.captureRootCheckpoint()),
    ).fork(parseDurableId("player:gateFork", ""));
    const resumed = await receiveFixture(
      kit,
      { kind: "restored", journal: cold, simulation: saved },
      signal,
      observe,
    );
    expect(resumed.binding.recipe.digest).toBe(binding.recipe.digest);
    expect(resumed.motion.poses()).toEqual(motion.poses());
    for (let i = 0; i < 30; i++) resumed.motion.advance();
    expect(resumed.motion.at(control).current).toBeCloseTo(0.8, 7);
    expect(cold.head().revision).toBe(2);
  } finally {
    await telemetry.shutdown();
  }
}, 30000);

it("rejects an out-of-grid sign or scale and stale fixture routing hints", async () => {
  for (const [id, wrong] of [
    ["opening", "-96"],
    ["opening", "-1.5"],
    ["rise", "-0.111"],
    ["rise", "-0"],
    ["pitch", "-1"],
    ["corner", "-6e1"],
  ] as const)
    await expect(capability.author(seed, suffix, new Map(fields).set(id, wrong))).rejects.toThrow();
  const stale = {
    order: 999,
    id: "stale",
    title: "Stale",
    view: "fixture",
    section: "Fixture",
    forms: [fenceWorldFields],
    catalog: () => fenceWorldCatalog,
    load: () => Promise.resolve(kit),
  };
  expect(() =>
    fixtureRegistration({ ...stale, forms: [fenceWorldFields, fenceWorldFields] }),
  ).toThrow();
  for (const setup of [
    { ...stale, catalog: () => "1".repeat(64) },
    { ...stale, forms: [{ ...fenceWorldFields, fields: fenceWorldFields.fields.slice(1) }] },
  ]) {
    const fake = fixtureRegistration(setup).capability;
    await expect(fake.author(seed, suffix, fields)).rejects.toThrow("Unavailable fixture edition");
  }
});
