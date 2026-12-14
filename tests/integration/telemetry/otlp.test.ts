import { createServer } from "node:http";
import type { Server } from "node:http";
import { once } from "node:events";
import { expect, it } from "vitest";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { signalUrl } from "../../../packages/telemetry/otlp";

/** A small independent HTTP receiver records actual SDK wire bodies. */
interface RequestRecord {
  readonly path: string;
  readonly body: string;
  readonly contentType: string | undefined;
}

/** @returns Ephemeral loopback receiver and observed requests; no network service is required. */
async function receiver(
  status: number,
): Promise<{ server: Server; base: string; records: RequestRecord[] }> {
  const records: RequestRecord[] = [];
  const server = createServer((request, response) => {
    request.setEncoding("utf8");
    let body = "";
    request.on("data", (chunk: unknown) => {
      if (typeof chunk !== "string") return;
      body += chunk;
      if (body.length > 1024 * 1024) request.destroy(new Error("Oversized test export"));
    });
    request.on("end", () => {
      records.push({ path: request.url ?? "", body, contentType: request.headers["content-type"] });
      response.writeHead(status, { "content-type": "application/json" });
      response.end("{}");
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("Missing receiver address");
  return { server, base: "http://127.0.0.1:" + String(address.port), records };
}

/** @param server - Owned test receiver, including any SDK keep-alive connections. */
async function close(server: Server): Promise<void> {
  const closed = once(server, "close");
  server.close();
  server.closeAllConnections();
  await closed;
}

it("exports real OTLP traces, correlated logs and low-cardinality metrics", async () => {
  const sink = await receiver(200);
  const telemetry = new Telemetry("test.otlp", false, { otlpBaseUrl: sink.base });
  try {
    const parent = telemetry.start("fixture.parent");
    const child = telemetry.start("fixture.child", {}, telemetry.extract(telemetry.inject(parent)));
    const traceId = parent.spanContext().traceId;
    telemetry.log("info", "fixture.completed", child);
    telemetry.finish(child, "ok");
    telemetry.finish(parent, "ok");
    telemetry.finish(parent, "ok"); // A repeated finish must not count twice.
    expect(await telemetry.flush()).toBe(true);
    for (const signal of ["traces", "logs", "metrics"]) {
      expect(sink.records.some((record) => record.path === "/v1/" + signal)).toBe(true);
    }
    const traces = sink.records
      .filter((record) => record.path === "/v1/traces")
      .map((record) => record.body)
      .join("");
    const logs = sink.records
      .filter((record) => record.path === "/v1/logs")
      .map((record) => record.body)
      .join("");
    const metrics = sink.records
      .filter((record) => record.path === "/v1/metrics")
      .map((record) => record.body)
      .join("");
    expect(traces).toContain(traceId);
    expect(traces).toContain("fixture.child");
    expect(logs).toContain(traceId);
    expect(logs).toContain("fixture.completed");
    expect(metrics).toContain("scenurgy.operation.count");
    expect(metrics).toContain("scenurgy.operation.duration");
    expect(metrics).not.toContain(traceId);
    expect(
      sink.records.every((record) => record.contentType?.includes("application/json") === true),
    ).toBe(true);
  } finally {
    await telemetry.shutdown();
    await close(sink.server);
  }
}, 15_000);

it("does not propagate an HTTP collector failure into engine operations", async () => {
  const sink = await receiver(400);
  const telemetry = new Telemetry("test.unavailable", false, { otlpBaseUrl: sink.base });
  try {
    const span = telemetry.start("fixture.failure-isolation");
    telemetry.log("warn", "fixture.export-failure", span);
    expect(() => {
      telemetry.finish(span, "ok");
    }).not.toThrow();
    await telemetry.flush();
    expect(sink.records.length).toBeGreaterThan(0);
    const next = telemetry.start("fixture.after-failure");
    telemetry.finish(next, "ok");
    await expect(telemetry.shutdown()).resolves.toBeUndefined();
    await expect(telemetry.shutdown()).resolves.toBeUndefined();
  } finally {
    await telemetry.shutdown();
    await close(sink.server);
  }
}, 15_000);

it("reports World command claim and active redelivery under one trace", async () => {
  const sink = await receiver(200);
  const telemetry = new Telemetry("test.claims", false, { otlpBaseUrl: sink.base });
  try {
    const parent = telemetry.start("fixture.delivery");
    const context = telemetry.extract(telemetry.inject(parent));
    const id = (value: string) => parseDurableId(value, "");
    const head = {
      world: id("private:world"),
      timeline: id("private:timeline"),
      seed: parseWorldSeed(1),
      catalog: "a".repeat(64),
      revision: 0,
      nextSequence: 1,
      writerEpoch: 1,
    };
    const journal = new WorldJournal(head, {
      instrumentation: { start: (name) => telemetry.observe(name, context) },
    });
    const command = { ...head, commandId: id("private:command"), hash: "a".repeat(64) };
    const grant = {
      world: head.world,
      timeline: head.timeline,
      continuity: id("private:story"),
      genesisTypes: [],
      subjectGenesis: [],
      destroyIds: [],
      roles: [],
    };
    // The SDK must export one completion for each operation, including a
    // matching active delivery and an immediate conflicting-payload error.
    const admitted = journal.begin(command, grant);
    if (admitted.kind !== "Attempt") throw new Error("Expected fresh command");
    expect(journal.begin(command, grant)).toMatchObject({ kind: "Active" });
    expect(() => journal.begin({ ...command, hash: "b".repeat(64) }, grant)).toThrow();
    const checked = await journal.prepare(
      admitted.attempt,
      { events: [], bindings: {} },
      (candidate) => candidate.before === candidate.after,
    );
    journal.commit(checked);
    const cancelled = { ...command, commandId: id("private:cancelled") };
    expect(journal.begin(cancelled, grant)).toMatchObject({ kind: "Attempt" });
    expect(
      journal.cancelCommand(cancelled, { ...head, commandId: cancelled.commandId }),
    ).toMatchObject({
      kind: "Cancelled",
      cursor: 2,
    });
    const owner = id("private:building"),
      frame = id("private:floor"),
      obligation = id("private:promise");
    const bounds = { min: [0, 0], max: [1, 1] } as const;
    const reserving = journal.begin(
      { ...command, commandId: id("private:reserve") },
      {
        ...grant,
        genesisTypes: ["fixture:Building"],
        planarClaims: [{ owner, frame, obligation, bounds }],
      },
    );
    if (reserving.kind !== "Attempt") throw new Error("Expected reservation attempt");
    // The writer's reservation span must export aggregate work in the same
    // trace as command publication, without including protected footprints.
    journal.commit(
      await journal.prepare(
        reserving.attempt,
        {
          bindings: {},
          events: [
            { kind: "Entity.Genesis", entity: { id: owner, types: ["fixture:Building"] } },
            {
              kind: "Reservation.Claim",
              reservation: {
                owner,
                frame,
                obligation,
                bounds,
                id: id("private:area"),
                verifiedRevision: 1,
                catalog: head.catalog,
                witness: "c".repeat(64),
              },
            },
          ],
        },
        (candidate) => candidate.after.reservation(id("private:area"))?.verifiedRevision === 1,
      ),
    );
    const transition = { previous: head.catalog, next: "b".repeat(64) };
    const maintenance = journal.begin(
      { ...command, commandId: id("private:catalog-update") },
      { ...grant, catalogTransition: transition },
    );
    if (maintenance.kind !== "Attempt") throw new Error("Expected catalog maintenance attempt");
    // Preserve the common writer span and report this pin change with a
    // bounded outcome. Raw command IDs and lock digests are not trace tags.
    journal.commit(
      await journal.prepare(
        maintenance.attempt,
        {
          events: [{ kind: "Catalog.Update", transition }],
          bindings: {},
        },
        (candidate) => candidate.resultingCatalog === transition.next,
      ),
    );
    telemetry.finish(parent, "ok");
    expect(await telemetry.flush()).toBe(true);
    const traces = sink.records
      .filter((record) => record.path === "/v1/traces")
      .map((record) => record.body)
      .join("");
    expect(traces).toContain('"parentSpanId":"' + parent.spanContext().spanId + '"');
    for (const value of [
      "world.command.claim",
      "world.command.commit",
      "world.command.cancel",
      "Attempt",
      "Active",
      "CommandConflict",
      "Committed",
      "Cancelled",
      "CatalogUpdated",
      "scenurgy.world.active_claims",
      "scenurgy.world.command_cursor",
      "world.reservation.check",
      "scenurgy.world.reservation_claims",
    ]) {
      expect(traces).toContain(value);
    }
    expect(traces).not.toContain("private:");
    expect(traces).not.toContain(transition.next);
    expect(traces).not.toContain("c".repeat(64));
  } finally {
    await telemetry.shutdown();
    await close(sink.server);
  }
}, 15_000);

it("validates trusted receiver URLs and trace sampling configuration", () => {
  expect(signalUrl("http://127.0.0.1:4318/otel/", "logs")).toBe(
    "http://127.0.0.1:4318/otel/v1/logs",
  );
  expect(() => signalUrl("https://user:secret@example.com", "metrics")).toThrow(TypeError);
  expect(() => signalUrl("file:///tmp/collector", "traces")).toThrow(TypeError);
  expect(() => signalUrl("https://example.com?token=secret", "logs")).toThrow(TypeError);
  expect(() => new Telemetry("test.invalid", false, { sampleRate: -1 })).toThrow(RangeError);
});
