import { createServer } from "node:http";
import type { Server } from "node:http";
import { once } from "node:events";
import { expect, it } from "vitest";
import { Catalog, GenerationGateway, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { signalUrl } from "../../packages/telemetry/otlp";

/** A small independent HTTP receiver records actual SDK wire bodies. */
interface RequestRecord {
  readonly path: string;
  readonly body: string;
  readonly contentType: string | undefined;
}

/** @returns Ephemeral loopback receiver and observed requests; no network service is required. */
async function receiver(status: number): Promise<{ server: Server; base: string; records: RequestRecord[] }> {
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
    const traces = sink.records.filter((record) => record.path === "/v1/traces").map((record) => record.body).join("");
    const logs = sink.records.filter((record) => record.path === "/v1/logs").map((record) => record.body).join("");
    const metrics = sink.records.filter((record) => record.path === "/v1/metrics").map((record) => record.body).join("");
    expect(traces).toContain(traceId);
    expect(traces).toContain("fixture.child");
    expect(logs).toContain(traceId);
    expect(logs).toContain("fixture.completed");
    expect(metrics).toContain("scenurgy.operation.count");
    expect(metrics).toContain("scenurgy.operation.duration");
    expect(metrics).not.toContain(traceId);
    expect(sink.records.every((record) => record.contentType?.includes("application/json") === true)).toBe(true);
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
    expect(() => { telemetry.finish(span, "ok"); }).not.toThrow();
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

it("validates trusted receiver URLs and trace sampling configuration", () => {
  expect(signalUrl("http://127.0.0.1:4318/otel/", "logs")).toBe("http://127.0.0.1:4318/otel/v1/logs");
  expect(() => signalUrl("https://user:secret@example.com", "metrics")).toThrow(TypeError);
  expect(() => signalUrl("file:///tmp/collector", "traces")).toThrow(TypeError);
  expect(() => signalUrl("https://example.com?token=secret", "logs")).toThrow(TypeError);
  expect(() => new Telemetry("test.invalid", false, { sampleRate: -1 })).toThrow(RangeError);
});


it("exports actual gateway spans with explicit parentage and no request payload", async () => {
  const sink = await receiver(200);
  const telemetry = new Telemetry("test.gateway", false, { otlpBaseUrl: sink.base });
  try {
    const pin = { namespace: "core", version: "1.0.0", digest: "a".repeat(64) };
    const catalog = await Catalog.open([pin], [{ ...pin, symbols: [{ id: "core:setting", kind: "setting", label: "Setting" }] }]);
    const id = (value: string) => parseDurableId(value, "");
    const gateway = new GenerationGateway(catalog, {
      world: id("private:world"), timeline: id("private:timeline"), catalogId: "private:lock",
      context: { setting: "core:setting", continuity: id("private:story") }, seed: parseWorldSeed(1),
      scope: { frame: id("private:frame"), min: [-1, -1, -1], max: [1, 1, 1] }, allowPartial: false,
    }, { start: (name) => telemetry.observe(name) });
    await gateway.admit({ schemaVersion: 1, op: "Catalog.Discover", catalog: "private:lock", setting: "core:setting", limit: 1 });
    await expect(gateway.admit('{"private:payload":1,"private:payload":2}')).rejects.toMatchObject({ code: "InvalidRequirement" });
    expect(await telemetry.flush()).toBe(true);
    const traces = sink.records.filter((record) => record.path === "/v1/traces").map((record) => record.body).join("");
    const logs = sink.records.filter((record) => record.path === "/v1/logs").map((record) => record.body).join("");
    expect(traces).toContain("gateway.admit");
    expect(traces).toContain("gateway.decode");
    expect(traces).toContain("gateway.discover");
    expect(traces).toContain("InvalidRequirement");
    expect(traces).toContain("parentSpanId");
    expect(logs).toContain("operation.error");
    expect(traces + logs).not.toContain("private:");
  } finally {
    await telemetry.shutdown();
    await close(sink.server);
  }
}, 15_000);
