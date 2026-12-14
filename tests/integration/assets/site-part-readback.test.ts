import { expect, it } from "vitest";
import { transport } from "./site-transport";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import { Telemetry } from "@scenurgy/telemetry";
import type { SiteBatch, SitePoint, SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteAddition } from "../../../apps/client/player/site-editor/addition";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import { materializeSite, type SiteCompute } from "../../../apps/client/compute/site";
import { geometryReply, siteOutputBytes } from "../../../apps/client/compute/site/packet";
import { isSiteJob } from "../../../apps/client/compute/site/wire";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";

// Same committed map on both paths. A detached tag-only fault must stop
// upstream of both optical and contact readers, never mutate the World.
const survey: SiteSketch = {
  size: 18,
  cellSize: 4,
  style: { period: 0.58, richness: 0.53, hue: 197 },
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  samples: [],
  items: [
    { id: "artisan", form: "built:Industry", uses: ["built:use.Production"], pin: [5, 7] },
    { id: "delivery", form: "move:Freight", uses: ["move:use.Road"], pin: [13, 7] },
  ],
  links: [{ kind: "connect", from: "artisan", to: "delivery", distance: 1 }],
};

/** Mutate exactly one detached return label, never the geometry or committed data.
 * @param t - The normal worker span, deliberately not mocked or rewritten.
 * @param retag - False for the independent single-row continuation. */
function probe(t: Telemetry, retag: boolean) {
  let continuations = 0;
  let receive: (value: unknown) => void = () => {};
  const life = new AbortController();
  const changes: { old: SiteBatch; next: SiteBatch; offset: number }[] = [];
  const pool = new ComputePool(() => ({
    listen(callback) {
      receive = callback;
    },
    dispose() {
      life.abort();
    },
    send(command, buffers) {
      if (command.kind === "compute.cancel") {
        life.abort();
        return;
      }
      const job: unknown = structuredClone(command.input, { transfer: [...buffers] });
      if (!isSiteJob(job)) throw Error("Missing worker packet");
      void executeSiteWork(job, t, life.signal)
        .then(({ output, transfer }) => {
          const copy = structuredClone(output, { transfer });
          if (!transfer.every((b) => !b.byteLength)) throw Error("Undetached geometry transfer");
          const raw = geometryReply(copy.value);
          if (raw !== "split" && raw.nextSurface !== undefined) continuations++;
          if (retag && raw !== "split") {
            const batches = raw.batches.map((old) => {
              const offset = old.parts.findIndex(
                (p) => p.owner === "delivery" && p.part === "frontage.walk",
              );
              if (offset < 0) return old;
              const parts = old.parts.map((p, i) => (i === offset ? { ...p, part: "joint" } : p));
              const next = { ...old, parts };
              changes.push({ old, next, offset });
              return next;
            });
            copy.value = { ...raw, batches };
            // The old structural guard cannot distinguish this pair.
            geometryReply(copy.value);
          }
          receive({ kind: "compute.completed", version: 1, id: command.id, output: copy });
        })
        .catch(() => {
          receive({ kind: "compute.failed", version: 1, id: command.id });
        });
    },
  }));
  return { pool, changes, continuations: () => continuations };
}

/** @param sketch - Public inputs only, never prepared roles or a forged fixture.
 * @param seed - Original World seed shared by generation and independent restoration. */
async function cold(sketch: SiteSketch, seed = 26170953) {
  const kit = await bundledSite();
  const registry = await installedWorldGeneration();
  const root = {
    world: parseDurableId("audit:registered", ""),
    timeline: parseDurableId("audit:arrival", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const signal = new AbortController().signal;
  const writer = new WorldJournal(root);
  const result = await registry.handle(writer, canonicalJson(siteDraft(root, sketch)), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const journal = WorldJournal.recover(root, structuredClone(writer.captureRootCheckpoint()));

  const issue = async (detail: "near" | "far", lifetime = signal, maxBytes = siteOutputBytes) => {
    const record = await restoreSite(journal, undefined, kit, undefined, {
      detail,
      maxBytes,
      signal: lifetime,
    });
    const { request, plan, readback } = record;
    if (!readback) throw Error("Missing recorded ordinal proof");
    return {
      plan,
      open: () => readback.open(request, plan, root.catalog, detail, lifetime),
      run(pool: SiteCompute, t: Telemetry) {
        const span = t.start("test.site.transfer");
        return materializeSite(
          pool,
          request,
          plan,
          t,
          t.inject(span),
          lifetime,
          detail,
          root.catalog,
          undefined,
          readback,
        ).then(
          (value) => {
            t.finish(span, "ok");
            return value;
          },
          (error: unknown) => {
            t.finish(span, "error");
            throw error;
          },
        );
      },
    };
  };
  return { journal, issue, kit, root, registry };
}

it("admits the actual cold stock, rejects a transferred tag-only loss of the same two triangles", async () => {
  const { journal, issue, kit } = await cold(survey);
  const before = journal.read();
  const t = new Telemetry("test.site.attribution", false);
  const client = transport(t);
  const bad = probe(t, true);
  try {
    const near = await issue("near");
    expect(near.plan.placed.map((p) => p.form).sort()).toEqual(["built:Factory", "move:Lorry"]);
    const original = await near.run(client.pool, t);
    expect(client.detached()).toBe(true);
    // Recompute both original owner recipe hashes from the cold World view,
    // not from a result packet or the receiver's private ordinal source.
    for (const placed of near.plan.placed) {
      const bound = before.asset(parseDurableId("site:" + placed.id, ""));
      if (!bound) throw Error("Missing durable role");
      const { digest, ...body } = bound.recipe;
      expect(await hashAssetRecipe(body)).toBe(digest);
      const spec = kit.stock.form(placed.form);
      if (!spec) throw Error("No installed survey");
      expect(body).toMatchObject({
        provider: spec.provider,
        outputType: spec.type,
        catalog: kit.metadata.lock,
        packageDigest: kit.metadata.packPin(spec.provider.split(":")[0] ?? "")?.digest,
      });
      const parts = original.batches.flatMap((b) => b.parts.filter((r) => r.owner === placed.id));
      expect(parts.some((r) => r.part === "frontage.walk" && r.faceCount === 2)).toBe(true);
      expect(
        parts.some((r) =>
          placed.id === "delivery"
            ? r.part.endsWith(".tyre.tread.tyre")
            : r.part.includes(".f0.") && (r.part.includes(".entry.") || r.part.includes(".door.")),
        ),
      ).toBe(true);
    }
    await expect(near.run(client.pool, t)).rejects.toThrow("Consumed");
    const altered = await issue("near");
    await expect(altered.run(bad.pool, t)).rejects.toThrow("Site attribution: label");
    expect(bad.changes).toHaveLength(1);
    const edit = bad.changes[0];
    if (!edit) throw Error("Missing detached approach");
    const { old, next, offset } = edit;
    for (const key of ["positions", "indices", "normals", "colors"] as const)
      expect(next[key] === old[key]).toBe(true);
    const actual = old.parts[offset];
    if (!actual) throw Error("Missing original owner");
    expect(actual.faceCount).toBe(2);
    expect(next.parts[offset]).toEqual({ ...actual, part: "joint" });
    // The intact read must still resolve the actual indexed lane in the control.
    const good = await readSiteSurfaces(original, near.plan, new AbortController().signal);
    if (!good) throw Error("No intact physical read");
    // Sample at a true triangle centre; the ray ends above the underlying soil.
    const centre = (axis: number) => {
      let sum = 0;
      for (let i = 0; i < 3; i++) {
        const j = old.indices[3 * actual.firstFace + i];
        if (j === undefined) throw Error("Missing indexed vertex");
        sum += Number(old.positions[3 * j + axis]);
      }
      return sum / 3;
    };
    const from: SitePoint = [centre(0), centre(1) + 0.1, centre(2)];
    expect(good.inspect(from, [0, -1, 0], 0.12)).toEqual(actual);
    expect(journal.read()).toBe(before);
    expect(journal.head().revision).toBe(1);
  } finally {
    client.pool.dispose();
    bad.pool.dispose();
  }
}, 20000);

it("retains only verified face ordinals across a real continuation and a separate far issue", async () => {
  const { issue } = await cold({
    ...survey,
    size: 26,
    links: [],
    items: [4, 12, 20].map((x, i) => ({
      id: "roof" + String(i),
      form: "built:MultiFamily",
      floors: 7,
      pin: [x, 12] as const,
    })),
  });
  const t = new Telemetry("test.site.continued", false);
  const client = probe(t, false);
  try {
    const near = await issue("near");
    const joined = await near.run(client.pool, t);
    expect(client.continuations()).toBeGreaterThan(0);
    expect(joined.owners).toHaveLength(3);
    expect(joined.batches.some((b) => b.parts.some((p) => p.part === "frontage.walk"))).toBe(false);
    const far = await issue("far");
    const reduced = await far.run(client.pool, t);
    expect(reduced.detail).toBe("far");
    expect(reduced.owners.map((o) => o.id).sort()).toEqual(joined.owners.map((o) => o.id).sort());
  } finally {
    client.pool.dispose();
  }
}, 30000);

it("prioritizes cancellation and writer retirement over a pending corrupt site result", async () => {
  const { journal, issue } = await cold(survey);
  await expect(issue("near", undefined, 64)).rejects.toThrow("attribution: budget");
  const t = new Telemetry("test.site.retired", false);
  let corrupt = false;
  const client = transport(t, undefined, (received) => {
    if (corrupt && typeof received === "object" && received !== null)
      Object.assign(received, { hash: "0".repeat(64) });
  });
  try {
    const stop = new AbortController();
    const revoked = await issue("near", stop.signal);
    stop.abort();
    await expect(revoked.run(client.pool, t)).rejects.toMatchObject({ name: "AbortError" });
    const issued = await issue("near");
    const block = client.holdNext();
    const pending = issued.run(client.pool, t);
    const release = await block;
    journal.acquireWriter();
    corrupt = true;
    release();
    await expect(pending).rejects.toThrow("Retired site readback");

    // Healthy authority does not mask a genuine malformed result. Give
    // each trial a distinct one-use lease over the same retained world.
    const live = await issue("near");
    await expect(live.run(client.pool, t)).rejects.toThrow("Invalid compute result");

    const abort = new AbortController();
    const finishing = await issue("near", abort.signal);
    const last = client.holdNext();
    const retiredAndCancelled = finishing.run(client.pool, t);
    const releaseLast = await last;
    journal.acquireWriter();
    const refused = expect(retiredAndCancelled).rejects.toMatchObject({ name: "AbortError" });
    abort.abort();
    releaseLast();
    await refused;
    expect(journal.head().revision).toBe(1);
  } finally {
    client.pool.dispose();
    await t.shutdown();
  }
}, 20000);

it("cannot reuse partially accepted old strips or an old job ID after an ordinary World amendment", async () => {
  // Larger than 32 rows makes the ordinary receiver join several work
  // strips even when their reference stock does not overrun a page.
  const { journal, issue, kit, root, registry } = await cold(
    {
      ...survey,
      size: 34,
      cellSize: 3,
      links: [],
      items: [{ id: "parcel", form: "house", pin: [4, 12] }],
    },
    723047,
  );
  const t = new Telemetry("test.site.old-strips", false);
  const client = transport(t);
  const lifetime = new AbortController();
  try {
    const before = journal.captureRootCheckpoint();
    const shared = { prepareAfterAdmission: client.pool };
    const old = await issue("near");
    const block = client.holdNext(2);
    const pending = old.run(shared, t);
    const refused = expect(pending).rejects.toThrow("Retired site readback");
    const release = await block;
    // Two complete strips (including the retained owner at z=12) are
    // already consumed by the old receiver. No partial geometry escaped.
    expect(client.sent).toHaveLength(3);
    expect(client.packets.every((size) => size > 0)).toBe(true);

    const initial = await restoreSite(journal, undefined, kit);
    const edit = siteAddition(
      journal,
      kit,
      initial.request,
      initial.plan,
      registry,
      lifetime.signal,
    );
    if (!edit) throw Error("Missing ordinary amendment capability");
    const approved = await edit.review(
      new Map([
        ["type", "site:House"],
        ["target", "site:parcel"],
        ["x", "14"],
        ["z", "5"],
      ]),
    );
    const amended = await edit.submit(approved, lifetime.signal);
    expect(amended.kind, JSON.stringify(amended)).toBe("Committed");
    const after = journal.captureRootCheckpoint();
    expect(after.head.revision).toBe(2);
    expect(after.batches.slice(0, 1)).toEqual(before.batches);

    const fresh = await issue("near");
    const nextBlock = client.holdNext();
    let finished = false;
    const reopened = fresh.run(shared, t).then((geometry) => {
      finished = true;
      return geometry;
    });
    expect(client.sent).toHaveLength(3);
    release();
    await refused;
    const releaseNext = await nextBlock;
    // Replayed after the successor has taken the only slot. Correctness
    // still depends on the existing scheduler's job and packet identity.
    release();
    await Promise.resolve();
    expect(finished).toBe(false);
    releaseNext();
    const complete = await reopened;
    expect(complete.coverage).toMatchObject({ firstRow: 0, endRow: fresh.plan.size });
    expect(complete.owners.map(({ id }) => id).sort()).toEqual(["parcel", "parcel.new1"]);
    expect(() => old.open()).toThrow("Consumed site readback");
    expect(journal.captureRootCheckpoint()).toEqual(after);

    const recovered = WorldJournal.recover(root, structuredClone(after));
    const replay = await restoreSite(recovered, undefined, kit);
    expect(replay.plan).toEqual(fresh.plan);
    expect(recovered.captureRootCheckpoint()).toEqual(after);
  } finally {
    client.pool.dispose();
    lifetime.abort();
    await t.shutdown();
  }
}, 30000);

it("keeps a mirror opaque beside a transmissive windscreen in the same joined Glass draw", async () => {
  const { inspectOptics } = await import("./site-optics");
  const { issue } = await cold(survey);
  const t = new Telemetry("test.site.optics", false);
  const client = transport(t);
  try {
    const page = await issue("near");
    const joined = await page.run(client.pool, t);
    expect(client.detached()).toBe(true);
    const bound = await inspectOptics(joined, page.plan);

    // Replay fresh credentials over the same real, already decoded complete
    // strip. No sidecar crosses structuredClone or an incomplete join.
    const trial = async (limit?: number) => {
      const copy = structuredClone(joined);
      const receiver = (await issue("near", undefined, limit)).open();
      expect(bound(copy)).toBe(false);
      return { copy, receiver };
    };
    const wrong = await trial();
    wrong.receiver.accept(0, wrong.copy);
    expect(() => wrong.receiver.finish(structuredClone(wrong.copy))).toThrow(
      "Wrong site optical join",
    );
    expect(bound(wrong.copy)).toBe(false);

    const measured = await trial();
    measured.receiver.accept(0, measured.copy);
    expect(bound(measured.copy)).toBe(false);
    const bytes = measured.receiver.finish(measured.copy);
    expect(bound(measured.copy)).toBe(true);

    const exact = await trial(bytes);
    exact.receiver.accept(0, exact.copy);
    expect(exact.receiver.finish(exact.copy)).toBe(bytes);
    expect(bound(exact.copy)).toBe(true);
    const short = await trial(bytes - 1);
    expect(() => {
      short.receiver.accept(0, short.copy);
    }).toThrow("Site optical budget");
    expect(() => short.receiver.finish(short.copy)).toThrow("Site optical budget");
    expect(bound(short.copy)).toBe(false);
    expect(bound(joined)).toBe(true);
  } finally {
    client.pool.dispose();
  }
}, 20000);
