import { parseDurableId } from "@scenurgy/contracts";
import gallery from "@scenurgy/cosmos-pack/gallery";
import { spaceLayouts } from "@scenurgy/cosmos-pack/system/examples";
import { spaceSystemExamples } from "@scenurgy/cosmos-pack/system/titles";
import { decodeSpaceLayout } from "@scenurgy/cosmos-pack/world/input";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { allocatePlayerDraft, PlayerRefusal } from "@scenurgy/player-sdk";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  exportGenerationPreset,
  readGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import { afterEach, expect, it, vi } from "vitest";
import { checkedValues, measure } from "../../../apps/client/gallery/catalog";
import { cosmos } from "../../../apps/client/player/capabilities/cosmos.player";
import { layoutField } from "../../../apps/client/player/capabilities/cosmos/form";
import {
  measureProjection,
  projectionPort,
} from "../../../apps/client/player/capabilities/cosmos/projection";
import { receiveCosmos } from "../../../apps/client/player/capabilities/cosmos/receive";
import {
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";

const suffix = "9bca8822-fee1-4efa-8c4f-818c1efaaaaf";
const custom = {
  metresPerUnit: 3000,
  bodies: [{ id: "Guest", builder: "small-body", radiusM: 3000, atM: [123, 890, -321] }],
};
const author = (input: string) =>
  cosmos.author(
    "340282366920938463463374607431768211455",
    suffix,
    new Map([[layoutField.id, input]]),
  );

afterEach(() => {
  vi.restoreAllMocks();
});

// Real installed builders + field admission + independent summary, with only the
// transport in process. The browser companion uses the actual Gallery worker.
function transport() {
  const jobs: string[] = [];
  const release = vi.fn();
  const port = projectionPort({
    request(job, receive) {
      if (job.kind !== "build") throw Error("Not a build");
      jobs.push(job.key);
      const builder = gallery.find((item) => "cosmos/" + item.id === job.key);
      if (!builder) throw Error("Uninstalled gallery provider");
      const generate = async () => {
        const model = await builder.build(checkedValues(builder, structuredClone(job.values)));
        receive(structuredClone({ kind: "build", model, summary: measure(model) }));
      };
      void generate().catch(() => {
        receive({ kind: "error", error: "Provider refused" });
      });
      return release;
    },
  });
  return { ...port, jobs, release };
}

it("admits exact bytes, keeps the default player and rebinds a portable custom layout", async () => {
  expect(playerCapabilities[0]?.id).toBe("terrain");
  expect(playerCapabilities.filter((c) => c.id === "cosmos")).toEqual([cosmos]);
  const prompt = await layoutField.prompt?.();
  if (!prompt || !cosmos.editFields) throw Error("Missing layout codec");
  expect(prompt.encode({})).toBe(layoutField.initial);
  expect(() => prompt.encode({ bodies: [] })).toThrow();
  expect(prompt.summary(prompt.encode(custom))).toMatchObject({ "Celestial bodies": "1" });
  const draft = await author(prompt.encode(custom));
  const command = "  " + draft.command + "\n";
  const request = await cosmos.review(draft, command);
  expect(request.command).toBe(command);
  expect(request.hash).toBe(draft.hash);
  expect(request.ir?.expectedRevision).toBe(0);
  const original = await cosmos.admission(request);
  const wire = await exportGenerationPreset(command, original.metadata, original.authority);
  expect(wire).not.toContain(request.identity.world);
  const data = readGenerationPreset(wire);
  const next = allocatePlayerDraft(data.seed, "a01ff241-2009-4000-8000-000000000002");
  const { capability } = await resolvePlayerCatalog(data.lock, next);
  expect(capability).toBe(cosmos);
  const grant = await capability.admission(next);
  const rebound = await data.rebind(
    grant.metadata,
    grant.authority,
    parseDurableId("test:rebound", ""),
  );
  const opened = await cosmos.review(next, rebound.command);
  expect(opened.hash).toBe(rebound.hash);
  const field = (await cosmos.editFields.recover(opened))?.get(layoutField.id);
  expect(decodeSpaceLayout(field ?? "")).toEqual(custom);
  expect(await cosmos.editFields.recover({ ...opened, hash: request.hash })).toBeUndefined();
});

it("never converts malformed, duplicate or foreign input into a default scene", async () => {
  const raw = JSON.stringify(custom);
  for (const text of [
    "{}",
    raw.replace("{", '{"metresPerUnit":3000,'),
    raw.replace("{", '{"terrain":{},'),
  ]) {
    await expect(author(text)).rejects.toMatchObject({ path: "/cosmos-layout" });
  }
  const draft = await author(raw);
  await expect(
    cosmos.review(draft, draft.command.replace(draft.identity.world, "other:world")),
  ).rejects.toMatchObject({ path: "/world" });
  await expect(
    cosmos.review(draft, draft.command.replace('"expectedRevision":0,', "")),
  ).rejects.toThrow();
});

it.each(spaceLayouts.map((layout, i) => ({ name: spaceSystemExamples[i]?.name, layout })))(
  "recounts real $name meshes after body verification, without terrain",
  async ({ layout }) => {
    const log = new Telemetry("test.cosmos.transfer", false);
    try {
      const port = transport();
      const signal = new AbortController().signal;
      const request = await author(JSON.stringify(layout));
      const { system } = await receiveCosmos(
        { kind: "fresh", request },
        signal,
        (phase) => log.observe(phase),
        port.prepare,
      );
      const result = await port.compose(system, signal);
      const measured = measureProjection(system, result);
      expect(measured.stats.triangles).toBeGreaterThan(0);
      expect(new Set(measured.owners.flatMap((body) => (body ? [body.id] : [])))).toEqual(
        new Set(layout.bodies.map((body) => body.id)),
      );
      expect(port.jobs.at(-1)).toBe("cosmos/space-system");
      expect(port.jobs.filter((key) => key !== "cosmos/space-system")).toHaveLength(
        2 * layout.bodies.length,
      );
      expect(port.release).toHaveBeenCalledTimes(port.jobs.length);
    } finally {
      await log.shutdown();
    }
  },
  20000,
);

it("publishes once and reopens a cold fork from its original receipt, not the form or a new writer", async () => {
  const log = new Telemetry("test.cosmos.continue", false);
  const observe = (phase: string) => log.observe(phase);
  const port = transport();
  const stop = new AbortController();
  const handle = vi.spyOn(InstalledLayoutRegistry.prototype, "handle");
  try {
    const request = await author(JSON.stringify(custom));
    const fresh = await receiveCosmos(
      { kind: "fresh", request },
      stop.signal,
      observe,
      port.prepare,
    );
    const checkpoint = structuredClone(fresh.journal.captureRootCheckpoint());
    expect(checkpoint.batches[0]?.events.map((e) => e.kind)).toEqual([
      "Entity.Genesis",
      "Asset.Bind",
    ]);
    const { genesis } = await resolvePlayerCatalog(checkpoint.head.catalog, request);
    const cold = WorldJournal.recover(genesis, checkpoint).fork(
      parseDurableId("test:cold-branch", ""),
    );
    const before = cold.snapshot();
    const read = await receiveCosmos(
      { kind: "restored", journal: cold },
      stop.signal,
      observe,
      port.prepare,
    );
    expect(read.system).toEqual(fresh.system);
    expect(read.system.provenance.timeline).toBe(request.identity.timeline);
    expect(read.head.timeline).not.toBe(request.identity.timeline);
    expect(cold.head()).toBe(before.head);
    expect(cold.read()).toBe(before.view);
    expect(handle).toHaveBeenCalledTimes(1);
    expect(handle.mock.calls[0]?.[1]).toBe(request.command);

    const build = await port.compose(read.system, stop.signal);
    const { model } = build;
    const measured = measureProjection(read.system, build);
    expect(measured.owners.find(Boolean)).toMatchObject({
      id: "Guest",
      radiusM: 3000,
      centerM: [123, 890, -321],
    });
    expect(() =>
      measureProjection(read.system, { ...build, summary: { ...build.summary, triangles: 1 } }),
    ).toThrow();
    const moved = {
      ...model,
      meshes: model.meshes.map((mesh) =>
        mesh.background ? mesh : { ...mesh, positions: mesh.positions.map((x) => x + 80) },
      ),
    };
    expect(() =>
      measureProjection(read.system, { ...build, model: moved, summary: measure(moved) }),
    ).toThrow(/incomplete/i);
    const impostor = {
      ...model,
      meshes: model.meshes.map((mesh) =>
        mesh.background ? mesh : { ...mesh, part: "Other.star" },
      ),
    };
    expect(() => measureProjection(read.system, { ...build, model: impostor })).toThrow();
    vi.spyOn(cold, "inheritedReceipt").mockReturnValue(undefined);
    await expect(
      receiveCosmos({ kind: "restored", journal: cold }, stop.signal, observe, port.prepare),
    ).rejects.toBeInstanceOf(PlayerRefusal);
    expect(handle).toHaveBeenCalledTimes(1);
    stop.abort();
    expect(read.current).toThrow();
  } finally {
    await log.shutdown();
  }
});

it("fences mismatched reviews before dispatch to a builder and cancels a pending worker consumer", async () => {
  const log = new Telemetry("test.cosmos.refusal", false);
  const stop = new AbortController();
  const handle = vi.spyOn(InstalledLayoutRegistry.prototype, "handle");
  const release = vi.fn();
  const worker = vi.fn(() => release);
  const port = projectionPort({ request: worker });
  try {
    const request = await author(JSON.stringify(custom));
    await expect(
      receiveCosmos(
        { kind: "fresh", request: { ...request, hash: "0".repeat(64) } },
        stop.signal,
        (phase) => log.observe(phase),
        port.prepare,
      ),
    ).rejects.toBeInstanceOf(PlayerRefusal);
    expect(handle.mock.calls[0]?.[0].head().revision).toBe(0);
    expect(worker).not.toHaveBeenCalled();
    const pending = port.prepare("planet", {}, stop.signal);
    stop.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(release).toHaveBeenCalledTimes(1);
  } finally {
    await log.shutdown();
  }
});
