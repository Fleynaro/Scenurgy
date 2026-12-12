import { describe, expect, it, vi } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import type { SiteRequest } from "@scenurgy/settlement-pack";
import { solveSite } from "@scenurgy/settlement-pack";
import { siteFrontierVersion } from "@scenurgy/settlement-pack/frontier";
import {
  frontierSource,
  geometryReply,
  packetHash,
  siteReply,
} from "../../../apps/client/compute/site/packet";
import { isSiteJob, type SiteJob } from "../../../apps/client/compute/site/wire";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";

const style = { period: 0.22, richness: 0.65, hue: 31 };
const request: SiteRequest = {
  seed: 408,
  size: 9,
  cellSize: 2,
  style,
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  samples: [],
  links: [],
  items: [
    {
      id: "work",
      form: "table",
      width: 1,
      depth: 1,
      floors: 1,
      support: "land",
      entrance: true,
      style,
      pin: [4, 4],
    },
  ],
};
/** Prepare bytes and trace independently from the worker. @param source - Candidate operation. */
async function packet(source: unknown) {
  const t = new Telemetry("test.site.worker", false),
    span = t.start("test.site.request"),
    data = new TextEncoder().encode(canonicalJson(source)).buffer;
  const job: SiteJob = {
    kind: "site.work",
    version: 1,
    packet: data,
    hash: await packetHash(data),
    trace: t.inject(span),
  };
  return { t, span, job };
}
describe("site compute transport", () => {
  it("correlates the solve, transfers actual geometry buffers and rejects a changed dependency", async () => {
    const signal = new AbortController().signal,
      a = await packet({ op: "plan", request });
    const b = await executeSiteWork(a.job, a.t, signal);
    expect(b.output.hash).toBe(a.job.hash);
    expect(b.output.traceId).toBe(a.span.spanContext().traceId);
    const proposed = siteReply(b.output.value);
    if (proposed.kind !== "Witness") throw Error("No plan");
    const setup = {
      op: "geometry",
      request,
      plan: proposed.plan,
      detail: "near",
      begin: 0,
      end: 9,
      firstSurface: 0,
    };
    const c = await packet(setup),
      { output, transfer } = await executeSiteWork(c.job, c.t, signal);
    const received: unknown = structuredClone(output.value, { transfer }),
      mesh = geometryReply(received);
    if (mesh === "split") throw Error("Unexpected split");
    expect(mesh.owners.map((o) => o.id)).toEqual(["work"]);
    expect(transfer.every((b) => b.byteLength === 0)).toBe(true);
    expect(mesh.coverage).toEqual({ size: 9, cellSize: 2, firstRow: 0, endRow: 9 });
    expect(mesh.batches.some((b) => b.parts.some((r) => r.part === "worktop"))).toBe(true);
    const stale = await packet({ ...setup, plan: { ...proposed.plan, placed: [] } });
    await expect(executeSiteWork(stale.job, stale.t, signal)).rejects.toThrow("Unverified");
    for (const { t, span } of [a, c, stale]) t.finish(span, "ok");
  });
  it("rejects altered hashes, unknown stock and broken output attribution", async () => {
    const a = await packet({ op: "plan", request }),
      signal = new AbortController().signal;
    expect(isSiteJob({ ...a.job, hash: "wrong" })).toBe(false);
    await expect(executeSiteWork({ ...a.job, hash: "0".repeat(64) }, a.t, signal)).rejects.toThrow(
      "digest",
    );
    const unknown = await packet({
      op: "plan",
      request: { ...request, items: [{ ...request.items[0], form: "missing" }] },
    });
    await expect(executeSiteWork(unknown.job, unknown.t, signal)).rejects.toThrow("packet");
    const wrongEdition = await packet({ op: "plan", request, catalog: "0".repeat(64) });
    await expect(executeSiteWork(wrongEdition.job, wrongEdition.t, signal)).rejects.toThrow(
      "edition",
    );
    wrongEdition.t.finish(wrongEdition.span, "ok");
    const result = solveSite(request);
    if (result.kind !== "Witness") throw Error("Missing stock");
    const c = await packet({
      op: "geometry",
      request,
      plan: result.plan,
      detail: "far",
      begin: 0,
      end: 9,
      firstSurface: 0,
    });
    const { output } = await executeSiteWork(c.job, c.t, signal),
      g = geometryReply(output.value);
    if (g === "split") throw Error("Unexpected split");
    expect(() =>
      geometryReply({ ...g, batches: g.batches.map((b) => ({ ...b, parts: [] })) }),
    ).toThrow();
    const batch = g.batches[0];
    if (!batch) throw Error("Missing transfer batch");
    const invalid = Uint32Array.from(batch.indices);
    invalid[0] = batch.positions.length / 3;
    expect(() => geometryReply({ ...g, batches: [{ ...batch, indices: invalid }] })).toThrow();
    const extra = new Float32Array(batch.positions.length + 1);
    extra.set(batch.positions);
    expect(() =>
      geometryReply({
        ...g,
        batches: [{ ...batch, positions: extra.subarray(0, batch.positions.length) }],
      }),
    ).toThrow();
    for (const { t, span } of [a, unknown, c]) t.finish(span, "ok");
  });
});

it("reuses only an exact worker-local survey proof, never a job token, changed plan or embedding kit", async () => {
  const signal = new AbortController().signal;
  const query = { ...request, seed: 9173 };
  const trial = solveSite(query);
  if (trial.kind !== "Witness") throw Error("Expected an independently verifiable plan");
  const base = {
    op: "geometry",
    request: query,
    plan: trial.plan,
    detail: "near",
    begin: 0,
    end: 4,
    firstSurface: 0,
  };
  const marks: unknown[] = [];
  const send = async (source: object, external = false) => {
    const { t, span, job } = await packet(source);
    const start = t.start.bind(t);
    // Keep the real span, parent and delivery path. Record only the bounded
    // reuse decision; no tests or UI clients can seed the worker's proof slot.
    vi.spyOn(t, "start").mockImplementation((...args) => {
      const current = start(...args);
      const set = current.setAttribute.bind(current);
      vi.spyOn(current, "setAttribute").mockImplementation((key, value) => {
        if (key === "scenurgy.site.reused_verification") marks.push(value);
        return set(key, value);
      });
      return current;
    });
    try {
      const result = await executeSiteWork(
        job,
        t,
        signal,
        external ? await siteForLock(undefined) : undefined,
      );
      expect(result.output.hash).toBe(job.hash);
      return geometryReply(structuredClone(result.output.value, { transfer: result.transfer }));
    } finally {
      t.finish(span, "ok");
    }
  };
  expect(await send(base)).toMatchObject({ coverage: { firstRow: 0, endRow: 4 } });
  expect(await send({ ...base, begin: 4, end: 9, detail: "far" })).toMatchObject({
    coverage: { firstRow: 4, endRow: 9 },
    detail: "far",
  });
  // These jobs carry fresh, correct packet hashes. A previous proof for a
  // different dependency must not authorize them, or cache a failed audit.
  await expect(send({ ...base, request: { ...query, seed: 30 } })).rejects.toThrow("Unverified");
  await expect(send({ ...base, plan: { ...trial.plan, placed: [] } })).rejects.toThrow(
    "Unverified",
  );
  await expect(send({ ...base, plan: { ...trial.plan, placed: [] } })).rejects.toThrow(
    "Unverified",
  );
  await send(base, true);
  await send(base);
  expect(marks).toEqual([false, true, false, false, false, false, true]);
});

it("binds compact signed reads to one locally admitted immutable source, never an embedding or changed demand", async () => {
  const kit = await siteForLock(undefined),
    signal = new AbortController().signal;
  const asked = { ...request, seed: 8771 },
    trial = solveSite(asked);
  if (trial.kind !== "Witness") throw Error("No valid source");
  const catalog = kit.metadata.lock,
    plan = trial.plan,
    source = await frontierSource(catalog, asked, plan);
  const address = { catalog, version: siteFrontierVersion, cell: [-1, 0] };
  const put = { ...address, op: "frontier", request: asked, plan };
  const get = { ...address, op: "frontier.read", source };
  const send = async (data: object, external = false) => {
    const { job, t, span } = await packet(data);
    try {
      const { output, transfer } = await executeSiteWork(
        job,
        t,
        signal,
        external ? kit : undefined,
      );
      return structuredClone(output.value, { transfer });
    } finally {
      t.finish(span, "ok");
    }
  };
  expect(await send(get)).toBe("source-missing");
  const embedded = await send(put, true);
  expect(await send(get)).toBe("source-missing");
  const full = await send(put);
  expect(full).toEqual(embedded);
  expect(await send(get)).toEqual(full);
  expect(await send(get, true)).toBe("source-missing");
  const changed = { ...asked, items: [] };
  const other = await frontierSource(catalog, changed, plan);
  expect(other).not.toBe(source);
  expect(await send({ ...get, source: other })).toBe("source-missing");
  await expect(send({ ...get, request: changed })).rejects.toThrow("Invalid continuation read");
  await expect(send({ ...get, version: "old" })).rejects.toThrow("Invalid continuation read");
  await expect(send({ ...get, cell: [0.5, 0] })).rejects.toThrow("Invalid continuation read");
  await expect(send({ ...get, catalog: "wrong" })).rejects.toThrow("edition");
  await expect(send({ ...put, request: changed })).rejects.toThrow();
  expect(await send({ ...get, source: other })).toBe("source-missing");
  expect(await send(get)).toEqual(full);
});
