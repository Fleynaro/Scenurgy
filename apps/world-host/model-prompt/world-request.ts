import { ContractFault } from "@scenurgy/contracts";
import { fields, readModelWire, reject } from "./wire";

const encoder = new TextEncoder();

export type WorldPromptResult =
  | { readonly json: string }
  | { readonly fault: "BudgetExceeded" | "InvalidRequirement" };

export interface WorldPromptTransport {
  /** @param input - Normalized, bounded Director intent. @param signal - Request lifetime.
   * @returns An admitted reply or fixed failure code, never a raw model response. */
  translate(input: string, signal: AbortSignal): Promise<WorldPromptResult>;
}

/** @param input - Exact wire JSON from the same-origin editor.
 * @returns Only trimmed prompt and safe fallback seed; no other draft or private context is forwarded. */
export function worldPromptInput(input: string): string {
  const { prompt, seed } = fields(readModelWire(input), "", ["prompt", "seed"]);
  if (typeof prompt !== "string" || !prompt.trim())
    reject("Expected a non-empty world prompt", "/prompt");
  if (prompt.length > 4000 || encoder.encode(prompt).byteLength > 4096)
    throw new ContractFault("BudgetExceeded", "/prompt", "World prompt exceeds its input budget");
  if (typeof seed !== "number" || !Number.isSafeInteger(seed))
    reject("Expected a safe integer seed", "/seed");
  return JSON.stringify({ prompt: prompt.trim(), seed });
}
