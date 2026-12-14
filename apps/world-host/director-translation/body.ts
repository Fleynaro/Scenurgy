import { ContractFault } from "@scenurgy/contracts";
import { wireLimits } from "./proposal";

/** @param response - Native fetch response, potentially chunked or transparently decompressed.
 * @returns UTF-8 document within the same wire budget. Allocation does not trust Content-Length. */
export async function readTranslationBody(response: Response): Promise<string> {
  const budget = wireLimits.maxBytes,
    reader = response.body?.getReader();
  if (!reader) throw new Error("No translator body");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  // A malformed multibyte sequence is an invalid provider reply, not a network outage.
  const decode = (chunk?: Uint8Array): string => {
    try {
      return chunk === undefined ? decoder.decode() : decoder.decode(chunk, { stream: true });
    } catch {
      throw new ContractFault("InvalidRequirement", "", "Invalid UTF-8 in translator response");
    }
  };
  let size = 0,
    output = "",
    ended = false;
  try {
    if (Number(response.headers.get("content-length")) > budget)
      throw new ContractFault("BudgetExceeded", "", "Translation response too large");
    for (;;) {
      const part = await reader.read();
      if (part.done) {
        ended = true;
        break;
      }
      size += part.value.byteLength;
      if (size > budget)
        throw new ContractFault("BudgetExceeded", "", "Translation response too large");
      output += decode(part.value);
    }
    return output + decode();
  } finally {
    if (!ended) void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
