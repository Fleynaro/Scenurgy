import { Buffer } from "node:buffer";
import type { IncomingMessage, ServerResponse } from "node:http";
import { ContractFault } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { worldPromptInput } from "./world-request";
import type { WorldPromptTransport } from "./world-request";
import { chatModelPromptTransport } from "./host";
import { validateModelRequest } from "./model";
import {
  TranslatorConfigurationError,
  translatorConfig,
  translatorEnvironment,
} from "./operator-config";
import type { TranslatorConfig } from "./operator-config";
import {
  availabilityHeader,
  modelPromptPath,
  readModelWire,
  timeoutHeader,
  translationTimeout,
  wireLimits,
  worldPromptPath,
} from "./wire";
import type { ModelPromptTransport } from "./wire";

/** @param request - Incoming Node connection with no trusted proxy headers.
 * @returns True only for a local peer addressing a literal loopback host or localhost. */
function isLocal(request: IncomingMessage): boolean {
  const peer = request.socket.remoteAddress;
  return (
    (peer === "127.0.0.1" || peer === "::1" || peer === "::ffff:127.0.0.1") &&
    /^(?:127\.0\.0\.1|localhost|\[::1\])(?::[0-9]+)?$/u.test(request.headers.host ?? "")
  );
}

// One server diagnostic scope; no exporter or credentials configured by a requester.
const telemetry = new Telemetry("scenurgy.prompt-host", false);

/** @param transport - Explicit operator installation or scripted loopback test for Models.
 * @param limit - Optional trusted operator limit. A caller cannot change it in a POST.
 * @param worldTransport - Independent vector authoring codec, sharing the same operator quota.
 * @returns Local development middleware. Only one interpretation runs at a time and at most
 * six start per minute. Each owns a bounded upload, deadline and upstream cancellation. */
export function localModelPromptEndpoint(
  transport?: ModelPromptTransport,
  limit?: string,
  worldTransport?: WorldPromptTransport,
) {
  const timeoutMs = translationTimeout(limit);
  let busy = false;
  const starts: number[] = [];
  const checkedWorld: ModelPromptTransport | undefined = worldTransport && {
    async translate(input, signal) {
      const result = await worldTransport.translate(input, signal);
      if ("fault" in result)
        throw new ContractFault(result.fault, "", "World prompt was not admitted");
      return result.json;
    },
  };
  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const world = request.url === worldPromptPath;
    if (request.url !== modelPromptPath && !world) {
      next();
      return;
    }
    response.setHeader("cache-control", "no-store");
    response.setHeader("x-content-type-options", "nosniff");
    const finish = (status: number, body?: string) => {
      if (response.destroyed || response.writableEnded) return;
      response.statusCode = status;
      response.end(body);
    };
    if (!isLocal(request)) {
      finish(403);
      return;
    }
    const selected = world ? checkedWorld : transport;
    if (!selected) {
      finish(404);
      return;
    }
    if (request.method === "HEAD") {
      response.setHeader(availabilityHeader, "1");
      response.setHeader(timeoutHeader, String(timeoutMs));
      finish(204);
      return;
    }
    if (request.method !== "POST") {
      finish(405);
      return;
    }
    // A local page from a *different port* is a different origin. A forged Host or a web
    // form's simple content type must never borrow the application operator's credential.
    if (
      request.headers.origin !== "http://" + (request.headers.host ?? "") ||
      request.headers["content-type"] !== "application/json"
    ) {
      finish(403);
      return;
    }
    const now = performance.now();
    while (starts[0] !== undefined && now - starts[0] >= 60_000) starts.shift();
    if (busy || starts.length >= 6) {
      finish(429);
      return;
    }
    if (Number(request.headers["content-length"]) > wireLimits.maxBytes) {
      finish(413);
      return;
    }
    starts.push(now);
    busy = true;
    const stop = new AbortController();
    const onClose = () => {
      stop.abort();
    };
    response.once("close", onClose);
    // Also fence a stalled upload: aborting fetch alone would leave the sole slot occupied.
    const timer = setTimeout(() => {
      stop.abort();
      request.destroy();
    }, timeoutMs);
    const span = telemetry.start("prompt.translate", {
      "prompt.operation": world ? "vector" : "model",
    });
    let outcome: "ok" | "error" | "cancelled" = "error";
    try {
      const result = await forwardModelPrompt(request, selected, stop.signal, world);
      stop.signal.throwIfAborted();
      response.setHeader("content-type", "application/json");
      finish(200, result);
      outcome = "ok";
    } catch (error) {
      outcome = stop.signal.aborted ? "cancelled" : "error";
      const status =
        error instanceof ContractFault ? (error.code === "BudgetExceeded" ? 413 : 422) : 502;
      span.setAttribute("prompt.status", status);
      // The model, prompts, native input and configured endpoint never become
      // diagnostic attributes or HTTP errors. Only the bounded status escapes.
      finish(status);
    } finally {
      telemetry.finish(span, outcome);
      clearTimeout(timer);
      response.off("close", onClose);
      busy = false;
    }
  };
}

/** @param request - Same-origin length-limited request. @param transport - Fixed operator backend.
 * @param signal - Client lifetime. @param world - True for structured map authoring.
 * @returns Bounded provider text for Models or a canonically admitted draft for World. */
async function forwardModelPrompt(
  request: IncomingMessage,
  transport: ModelPromptTransport,
  signal: AbortSignal,
  world: boolean,
): Promise<string> {
  let length = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    if (!Buffer.isBuffer(chunk)) throw Error("Expected raw transport bytes");
    length += chunk.length;
    if (length > wireLimits.maxBytes)
      throw new ContractFault("BudgetExceeded", "", "Upload too large");
    chunks.push(chunk);
  }
  let input: string;
  try {
    input = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, length));
  } catch {
    throw new ContractFault("InvalidRequirement", "", "Model prompt input is not valid UTF-8");
  }
  // Never pass a caller-provided credential, provider or alternate command shape upstream.
  const normalized = world ? worldPromptInput(input) : input;
  if (!world) validateModelRequest(readModelWire(normalized));
  signal.throwIfAborted();
  const translated = await transport.translate(normalized, signal);
  signal.throwIfAborted();
  return translated;
}

/** @param warn - Operator-facing diagnostic sink. It receives only fixed messages about settings.
 * @param directory - Optional trusted repository root. Vite dev and preview both supply it.
 * @param loadWorld - Optional isolated source loader for the installed VectorMap stock.
 * @returns A disabled relay for an incomplete installation so offline tools remain available. */
export function configuredModelPromptEndpoint(
  warn: (message: string) => void,
  directory?: string,
  loadWorld?: () => Promise<{
    configuredWorldPromptTransport(config: TranslatorConfig): WorldPromptTransport;
  }>,
) {
  try {
    const source = directory === undefined ? process.env : translatorEnvironment(directory);
    const config = translatorConfig(source);
    const models = config && chatModelPromptTransport(config);
    let installing: Promise<WorldPromptTransport> | undefined;
    const world: WorldPromptTransport | undefined = config &&
      loadWorld && {
        async translate(input, signal) {
          // Probe and ordinary startup stay independent of the full asset registry.
          // The loader owns a new runner because Vite closes its startup runner.
          const pending = (installing ??= loadWorld().then((m) =>
            m.configuredWorldPromptTransport(config),
          ));
          let relay: WorldPromptTransport;
          try {
            relay = await pending;
          } catch (error) {
            if (installing === pending) installing = undefined;
            throw error;
          }
          signal.throwIfAborted();
          return relay.translate(input, signal);
        },
      };
    return localModelPromptEndpoint(models, source.SCENURGY_TRANSLATOR_TIMEOUT_MS, world);
  } catch (error) {
    const reason =
      error instanceof TranslatorConfigurationError
        ? error.message
        : error instanceof RangeError
          ? "SCENURGY_TRANSLATOR_TIMEOUT_MS must be an integer from 1 to 60000."
          : "Check the repository's model prompt settings.";
    warn("Model prompt relay disabled. " + reason);
    return localModelPromptEndpoint();
  }
}
