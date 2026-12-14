import { createServer } from "node:http";
import { describe, expect, it, vi } from "vitest";
import { ContractFault } from "@scenurgy/contracts";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import {
  browserModelPromptTransport,
  worldPromptPath,
} from "../../apps/world-host/model-prompt/browser";
import { localModelPromptEndpoint } from "../../apps/world-host/model-prompt/local-endpoint";
import { modelPromptPath } from "../../apps/world-host/model-prompt/wire";
import { worldInstructions } from "../../tools/world-prompt/instructions";
import { validatedWorldPromptTransport, worldPromptOutput } from "../../tools/world-prompt/model";
import { worldPromptInput } from "../../apps/world-host/model-prompt/world-request";

/** A held-out vector request includes a skew boundary, water crossing,
 * independently inherited Gothic/cost axes, explicit zero and exact native stock. */
const town = {
  version: 1,
  seed: -87544,
  mode: "exterior",
  context: { era: "medieval", gothic: 0.3, cost: 0.6 },
  features: [
    {
      id: "croft",
      kind: "area",
      role: "settlement",
      points: [
        { x: -170, z: -90 },
        { x: 80, z: -110 },
        { x: 115, z: 105 },
        { x: -100, z: 155 },
      ],
      required: [{ id: "lodging", classId: "house", count: 2, params: { floors: 2 } }],
    },
    {
      id: "lode",
      kind: "line",
      role: "river",
      points: [
        { x: 20, z: -192 },
        { x: 65, z: 96 },
        { x: 48, z: 260 },
      ],
      width: 19,
    },
    {
      id: "causeway",
      kind: "line",
      role: "road",
      points: [
        { x: -151, z: 5 },
        { x: 161, z: 9 },
      ],
      width: 6.5,
    },
    {
      id: "warden",
      kind: "point",
      role: "object",
      at: { x: -73.3439, z: 58.21 },
      yaw: Math.PI / 2,
      need: { classId: "house", providerId: "buildings.houses", context: { gothic: 0 } },
    },
  ],
} as const;

/** An independent indoor drawing exercises signed floors, an exact threshold
 * and continuous stock metadata rather than exterior-only assumptions. */
const station = {
  version: 1,
  mode: "interior",
  seed: 442,
  context: { era: "scifi", scifi: 0.6 },
  features: [
    { id: "airlock", kind: "point", role: "entry", at: { x: 1, z: -6 }, floor: -1, yaw: 0 },
    { id: "lab", kind: "point", role: "room", at: { x: 1, z: 0 }, floor: -1, width: 14, depth: 12 },
    { id: "landing", kind: "point", role: "room", at: { x: 12, z: 10 }, floor: 0 },
    {
      id: "aisle",
      kind: "line",
      role: "corridor",
      width: 2.7,
      height: 2.85,
      floor: 0,
      points: [
        { x: 12, z: 10 },
        { x: 24, z: 14 },
      ],
    },
    { id: "out", kind: "point", role: "exit", at: { x: 24, z: 14 }, floor: 0 },
    {
      id: "seat",
      kind: "point",
      role: "object",
      at: { x: 5, z: 2 },
      floor: -1,
      need: { classId: "chair" },
    },
  ],
} as const;

/** @param operation - A fixture exceeding an independent wire budget. */
function expectBudgetFault(operation: () => string): void {
  let error: unknown;
  try {
    operation();
  } catch (fault) {
    error = fault;
  }
  expect(error).toBeInstanceOf(ContractFault);
  expect(error).toMatchObject({ code: "BudgetExceeded" });
}

describe("world prompt: single canonical v1 contract", () => {
  it.each([town, station])("keeps the actual $mode drawing and exact requirements", (map) => {
    const translated: unknown = JSON.parse(worldPromptOutput(JSON.stringify({ kind: "map", map })));
    expect(translated).toEqual({ kind: "map", map: validateMap(map).map });
    expect(worldInstructions).toContain("builds geometry");
    expect(worldInstructions).toContain("+X east");
    expect(worldInstructions).toContain("corridor");
    expect(worldInstructions).toContain("chair");
    expect(worldInstructions).toContain("commercial");
  });

  it("rejects self intersections, unavailable stock, representation params and commands", () => {
    const pin = town.features[3];
    for (const rejected of [
      { kind: "map", map: { ...town, execute: "write" } },
      { kind: "map", map: town, endpoint: "https://example.com" },
      { kind: "map", map: { ...town, features: [...town.features, pin] } },
      {
        kind: "map",
        map: {
          ...town,
          features: [
            {
              ...town.features[0],
              points: [
                { x: 0, z: 0 },
                { x: 10, z: 10 },
                { x: 0, z: 10 },
                { x: 10, z: 0 },
              ],
            },
          ],
        },
      },
      { kind: "map", map: { ...town, features: [{ ...pin, need: { classId: "fabricated" } }] } },
      { kind: "map", map: { ...town, features: [{ ...pin, need: { classId: "chair" } }] } },
      {
        kind: "map",
        map: {
          ...town,
          features: [{ ...pin, need: { classId: "house", providerId: "buildings.commercial" } }],
        },
      },
      {
        kind: "map",
        map: {
          ...town,
          features: [{ ...pin, need: { classId: "house", params: { lod: "near" } } }],
        },
      },
    ])
      expect(() => worldPromptOutput(JSON.stringify(rejected))).toThrow();
    expect(() =>
      worldPromptOutput('{"kind":"map","kind":"clarification","message":"valid?"}'),
    ).toThrow();
    expectBudgetFault(() =>
      worldPromptOutput(
        JSON.stringify({ kind: "map", map: { ...town, features: Array(257).fill(pin) } }),
      ),
    );
  });

  it("round-trips short clarification and unsupported replies without creating a map", () => {
    for (const kind of ["clarification", "unsupported"]) {
      const message = "Нужен масштаб квартала.";
      expect(JSON.parse(worldPromptOutput(JSON.stringify({ kind, message })))).toEqual({
        kind,
        message,
      });
    }
    expect(() => worldPromptOutput('{"kind":"unsupported","message":" ","map":{}}')).toThrow();
    expect(() =>
      worldPromptOutput(JSON.stringify({ kind: "unsupported", message: "И".repeat(600) })),
    ).toThrow();
  });

  it("accepts only a literal request with a bounded prompt and safe fallback seed", () => {
    expect(worldPromptInput('{"prompt":"  Старинный город  ","seed":-239}')).toBe(
      '{"prompt":"Старинный город","seed":-239}',
    );
    for (const input of [
      { prompt: "x", seed: 2 ** 54 },
      { prompt: "x", seed: 0.5 },
      { prompt: "  ", seed: 3 },
      { prompt: "place houses", seed: 4, model: "other" },
    ])
      expect(() => worldPromptInput(JSON.stringify(input))).toThrow();
    expectBudgetFault(() =>
      worldPromptInput(JSON.stringify({ prompt: "г".repeat(2049), seed: 5 })),
    );
  });
});

it("returns only admitted replies and shares the same in-flight slot with Models", async () => {
  let start = () => {};
  let cancel = () => {};
  const started = new Promise<void>((resolve) => {
    start = resolve;
  });
  const ended = new Promise<void>((resolve) => {
    cancel = resolve;
  });
  const translate = vi.fn((input: string, signal: AbortSignal) => {
    if (input.includes("Slow map")) {
      start();
      return new Promise<string>((_, reject) => {
        signal.addEventListener(
          "abort",
          () => {
            cancel();
            reject(Error("fixture cancelled"));
          },
          { once: true },
        );
      });
    }
    if (input.includes("Invalid map")) return Promise.resolve('{"kind":"map","map":{"version":6}}');
    return Promise.resolve(JSON.stringify({ kind: "map", map: station }));
  });
  const model = vi.fn(() => Promise.resolve("{}"));
  const handle = localModelPromptEndpoint(
    { translate: model },
    "4000",
    validatedWorldPromptTransport({ translate }),
  );
  const server = createServer((req, res) => {
    void handle(req, res, () => res.writeHead(404).end());
  });
  const client = new AbortController();
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw Error("Missing loopback fixture");
    const origin = "http://127.0.0.1:" + String(address.port);
    const url = origin + worldPromptPath;
    const post = (
      body: string,
      caller = origin,
      signal?: AbortSignal,
      path: string = worldPromptPath,
    ) =>
      fetch(origin + path, {
        method: "POST",
        body,
        headers: { origin: caller, "content-type": "application/json" },
        ...(signal && { signal }),
      });
    const bridge = await browserModelPromptTransport(
      AbortSignal.timeout(2000),
      (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("origin", origin);
        return fetch(typeof input === "string" ? new URL(input, origin) : input, {
          ...init,
          headers,
        });
      },
      worldPromptPath,
    );
    expect(bridge?.timeoutMs).toBe(4000);
    expect(translate).not.toHaveBeenCalled();
    expect((await fetch(url)).status).toBe(405);
    expect((await post('{"prompt":"x","seed":1}', "http://127.0.0.1:4782")).status).toBe(403);
    expect(translate).not.toHaveBeenCalled();
    const waiting = post('{"prompt":"Slow map","seed":321}', origin, client.signal).catch(
      () => undefined,
    );
    await started;
    expect((await post("{}", origin, undefined, modelPromptPath)).status).toBe(429);
    expect(model).not.toHaveBeenCalled();
    client.abort();
    await Promise.all([waiting, ended]);
    expect((await post('{"prompt":"Invalid map","seed":321}')).status).toBe(422);
    const json = await bridge?.translate(
      '{"prompt":" Furnished station ","seed":442}',
      AbortSignal.timeout(2000),
    );
    expect(JSON.parse(json ?? "{}")).toEqual({ kind: "map", map: validateMap(station).map });
    expect(translate).toHaveBeenLastCalledWith(
      '{"prompt":"Furnished station","seed":442}',
      expect.any(AbortSignal),
    );
  } finally {
    client.abort();
    server.closeAllConnections();
    await new Promise<void>((resolve) =>
      server.close(() => {
        resolve();
      }),
    );
  }
});
