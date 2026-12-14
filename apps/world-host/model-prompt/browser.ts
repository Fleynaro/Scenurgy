import { ContractFault } from "@scenurgy/contracts";
import { readModelPromptBody } from "./body";
import { availabilityHeader, modelPromptPath, timeoutHeader, translationTimeout } from "./wire";
import type { ModelPromptTransport } from "./wire";

export { modelPromptPath, translationTimeout } from "./wire";

/** @param signal - Editor lifetime, including the capability probe.
 * @param send - Host HTTP client, injectable for bounded response fault tests.
 * @returns A data-only transport if the host explicitly advertised one. Static builds and
 * disabled hosts allow ordinary forms without exposing prompt bytes to an unconfigured URL. */
export async function browserModelPromptTransport(
  signal: AbortSignal,
  send: typeof fetch = fetch,
): Promise<(ModelPromptTransport & { readonly timeoutMs: number }) | undefined> {
  const options = {
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    mode: "same-origin",
  } as const;
  const enabled = await send(modelPromptPath, { ...options, method: "HEAD", signal });
  if (enabled.status !== 204 || enabled.headers.get(availabilityHeader) !== "1") return undefined;
  return {
    timeoutMs: translationTimeout(enabled.headers.get(timeoutHeader)),
    async translate(input, requestSignal) {
      const response = await send(modelPromptPath, {
        ...options,
        method: "POST",
        signal: requestSignal,
        headers: { "content-type": "application/json" },
        body: input,
      });
      const media = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
      if (!response.ok || media !== "application/json") {
        void response.body?.cancel().catch(() => undefined);
        if (response.status === 413)
          throw new ContractFault(
            "BudgetExceeded",
            "",
            "Model prompt response exceeds host budget",
          );
        throw new Error("Model prompt relay unavailable");
      }
      return readModelPromptBody(response);
    },
  };
}
