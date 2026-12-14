import { env } from "node:process";
import { canonicalJson, ContractFault, decodeStrictJson } from "@scenurgy/contracts";
import { readModelPromptBody } from "./body";
import { modelInstructions, validateModelRequest } from "./model";
import { chatCompletionSettings, translatorConfig } from "./operator-config";
import type { TranslatorConfig } from "./operator-config";
import { fields, readModelWire, wireLimits } from "./wire";
import type { ModelPromptTransport } from "./wire";

export type { TranslatorConfig } from "./operator-config";

/** @param config - Privileged operator installation. HTTPS only except exact local loopback for an operator-owned model.
 * @param send - Injectable HTTP client for deterministic transport-fault controls.
 * @returns A server-only transport; redirects, cookies, tool calls and retries are disabled. */
export function chatModelPromptTransport(
  config: TranslatorConfig,
  send: typeof fetch = fetch,
): ModelPromptTransport {
  return chatPromptTransport(
    config,
    modelInstructions,
    (input) => {
      validateModelRequest(readModelWire(input));
      return input;
    },
    send,
  );
}

/** @param config - Privileged, fixed endpoint configuration.
 * @param instructions - Trusted server-owned system context for exactly one operation.
 * @param admit - Check, normalize and return the bounded user message. Never returns a URL.
 * @param send - Injectable HTTP client for loopback integration tests.
 * @returns A single provider-call transport with no retries, redirections, credentials on redirects,
 * or external tool access. A caller must separately validate the resulting assistant document. */
export function chatPromptTransport(
  config: TranslatorConfig,
  instructions: string,
  admit: (input: string) => string,
  send: typeof fetch = fetch,
): ModelPromptTransport {
  const { url, bearer, parameters } = chatCompletionSettings(config);
  return {
    async translate(input, signal) {
      if (
        input.length > wireLimits.maxBytes ||
        new TextEncoder().encode(input).length > wireLimits.maxBytes
      )
        throw new ContractFault("BudgetExceeded", "", "Model prompt payload exceeds budget");
      signal.throwIfAborted();
      const userMessage = admit(input);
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
        body: canonicalJson(
          {
            ...parameters,
            messages: [
              { role: "system", content: instructions },
              { role: "user", content: userMessage },
            ],
          },
          wireLimits,
        ),
      });
      if (
        !response.ok ||
        response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
          "application/json"
      ) {
        void response.body?.cancel().catch(() => undefined);
        throw new Error("Model provider did not return a successful JSON response");
      }
      const body = fields(decodeStrictJson(await readModelPromptBody(response), wireLimits), "");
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
export function configuredModelPromptTransport(
  source: Readonly<Record<string, string | undefined>> = env,
): ModelPromptTransport | undefined {
  const config = translatorConfig(source);
  return config && chatModelPromptTransport(config);
}
