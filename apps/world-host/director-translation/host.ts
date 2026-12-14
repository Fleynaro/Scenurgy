import { env } from "node:process";
import { ContractFault, decodeStrictJson } from "@scenurgy/contracts";
import { readTranslationBody } from "./body";
import { modelInstructions, validateModelRequest } from "./model";
import { chatCompletionSettings, translatorConfig } from "./operator-config";
import type { TranslatorConfig } from "./operator-config";
import { boundedPayload, fields, readWire, wireLimits } from "./proposal";
import type { TranslationTransport } from "./session";
import { worldMessages } from "./world-prompt";

export type { TranslatorConfig } from "./operator-config";

/** @param input - Bounded caller data, including legacy world transport input.
 * @returns Messages for the selected editing surface. The host owns every system instruction. */
function translationMessages(input: string) {
  let envelope: unknown;
  try {
    envelope = JSON.parse(input) as unknown;
  } catch {
    return worldMessages(input);
  }
  if (envelope && typeof envelope === "object" && "kind" in envelope && envelope.kind === "model") {
    // Strictly re-read the original bytes. A duplicate key cannot change the request under validation.
    validateModelRequest(readWire(input).value);
    return [
      { role: "system", content: modelInstructions },
      { role: "user", content: input },
    ];
  }
  return worldMessages(input);
}

/** @param config - Privileged operator installation. HTTPS only except exact local loopback for an operator-owned model.
 * @param send - Injectable HTTP client for deterministic transport-fault controls.
 * @returns A server-only transport; redirects, cookies, tool calls and retries are disabled. */
export function chatTranslationTransport(
  config: TranslatorConfig,
  send: typeof fetch = fetch,
): TranslationTransport {
  const { url, bearer, parameters } = chatCompletionSettings(config);
  return {
    async translate(input, signal) {
      if (
        input.length > wireLimits.maxBytes ||
        new TextEncoder().encode(input).length > wireLimits.maxBytes
      )
        throw new ContractFault("BudgetExceeded", "", "Translation payload exceeds budget");
      signal.throwIfAborted();
      const response = await send(url, {
        method: "POST",
        signal,
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        headers: {
          "content-type": "application/json",
          ...(bearer ? { authorization: "Bearer " + bearer } : {}),
        },
        // Bound the *outer* UTF-8 request as well: escaping user data can grow its byte size.
        body: boundedPayload({ ...parameters, messages: translationMessages(input) }),
      });
      if (
        !response.ok ||
        response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
          "application/json"
      ) {
        void response.body?.cancel().catch(() => undefined);
        throw new Error("Translator did not return a successful JSON response");
      }
      const body = fields(decodeStrictJson(await readTranslationBody(response), wireLimits), "");
      if (!Array.isArray(body.choices) || body.choices.length !== 1)
        throw new ContractFault("InvalidRequirement", "/choices", "Expected one response");
      const choice = fields(body.choices[0], "/choices/0");
      if (choice.finish_reason === "length")
        throw new ContractFault("BudgetExceeded", "/choices/0", "Model output was truncated");
      const msg = fields(choice.message, "/choices/0/message");
      if (
        choice.finish_reason !== "stop" ||
        msg.role !== "assistant" ||
        typeof msg.content !== "string" ||
        msg.tool_calls !== undefined ||
        msg.function_call !== undefined ||
        msg.refusal != null
      )
        throw new ContractFault(
          "InvalidRequirement",
          "/choices/0/message",
          "Expected one completed text reply",
        );
      return msg.content;
    },
  };
}

/** @param source - Server environment or host-owned configuration used for local tests.
 * @returns Undefined when no deployment opted in. A partial installation fails visibly,
 * never silently connects to a public default or changes endpoint based on model input. */
export function configuredTranslationTransport(
  source: Readonly<Record<string, string | undefined>> = env,
): TranslationTransport | undefined {
  const config = translatorConfig(source);
  return config && chatTranslationTransport(config);
}
