import { Buffer } from "node:buffer";
import type { IncomingMessage, ServerResponse } from "node:http";
import { ContractFault } from "@scenurgy/contracts";
import { timeoutHeader, translationPath, translationTimeout } from "./browser";
import { configuredTranslationTransport } from "./host";
import { validateModelRequest } from "./model";
import { TranslatorConfigurationError, translatorEnvironment } from "./operator-config";
import { readWire, wireLimits } from "./proposal";
import type { TranslationTransport } from "./session";
import { validateWorldRequest } from "./world-prompt";

/** @param request - Incoming Node connection with no trusted proxy headers.
 * @returns True only for a local peer addressing a literal loopback host or localhost. */
function isLocal(request: IncomingMessage): boolean {
  const peer = request.socket.remoteAddress;
  return (
    (peer === "127.0.0.1" || peer === "::1" || peer === "::ffff:127.0.0.1") &&
    /^(?:127\.0\.0\.1|localhost|\[::1\])(?::[0-9]+)?$/u.test(request.headers.host ?? "")
  );
}

/** @param transport - Explicit operator installation or scripted loopback test.
 * @param limit - Optional trusted operator limit. A caller cannot change it in a POST.
 * @returns Local development middleware. Only one interpretation runs at a time and at most
 * six start per minute. Each owns a bounded upload, deadline and upstream cancellation. */
export function localTranslationEndpoint(transport?: TranslationTransport, limit?: string) {
  const timeoutMs = translationTimeout(limit);
  let busy = false;
  const starts: number[] = [];
  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    if (request.url !== translationPath) {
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
    if (!transport) {
      finish(404);
      return;
    }
    if (request.method === "HEAD") {
      response.setHeader("x-scenurgy-translation", "1");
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
    try {
      const result = await translateLocal(request, transport, stop.signal);
      response.setHeader("content-type", "application/json");
      finish(200, result);
    } catch (error) {
      finish(error instanceof ContractFault ? (error.code === "BudgetExceeded" ? 413 : 422) : 502);
    } finally {
      clearTimeout(timer);
      response.off("close", onClose);
      busy = false;
    }
  };
}

/** @param request - Same-origin length-limited request. @param transport - Fixed operator backend.
 * @param signal - Client lifetime. @returns Untrusted provider text for browser-side strict admission. */
async function translateLocal(
  request: IncomingMessage,
  transport: TranslationTransport,
  signal: AbortSignal,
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
  const input = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, length));
  // The relay cannot allocate a root or dispatch. Reject extra top-level authority/transport
  // fields even if an alternate local caller bypassed our browser adapter.
  const { value } = readWire(input);
  if (value.kind === "model") validateModelRequest(value);
  else validateWorldRequest(value);
  signal.throwIfAborted();
  return transport.translate(input, signal);
}

/** @param warn - Operator-facing diagnostic sink. It receives only fixed messages about settings.
 * @param directory - Optional trusted repository root. Vite dev and preview both supply it.
 * @returns A disabled relay for an incomplete installation so offline tools remain available. */
export function configuredLocalEndpoint(warn: (message: string) => void, directory?: string) {
  try {
    const source = directory === undefined ? process.env : translatorEnvironment(directory);
    return localTranslationEndpoint(
      configuredTranslationTransport(source),
      source.SCENURGY_TRANSLATOR_TIMEOUT_MS,
    );
  } catch (error) {
    const reason =
      error instanceof TranslatorConfigurationError
        ? error.message
        : error instanceof RangeError
          ? "SCENURGY_TRANSLATOR_TIMEOUT_MS must be an integer from 1 to 60000."
          : "Check the repository's translator settings.";
    warn("Local translation disabled. " + reason);
    return localTranslationEndpoint();
  }
}
