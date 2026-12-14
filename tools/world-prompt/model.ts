import { canonicalJson, ContractFault } from "@scenurgy/contracts";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import type { Need, VectorMap } from "@scenurgy/generation-pack/authoring";
import { fields, readModelWire, reject, wireLimits } from "../../apps/world-host/model-prompt/wire";
import { chatPromptTransport } from "../../apps/world-host/model-prompt/host";
import type { TranslatorConfig } from "../../apps/world-host/model-prompt/operator-config";
import type { ModelPromptTransport } from "../../apps/world-host/model-prompt/wire";
import { installedNeed, worldInstructions } from "./instructions";
import { worldPromptInput } from "../../apps/world-host/model-prompt/world-request";
import type { WorldPromptTransport } from "../../apps/world-host/model-prompt/world-request";

const encoder = new TextEncoder();
const representation = new Set(["lod", "detail", "cutaway"]);

/** @param text - Short model diagnostic. @returns Whether a non-printing ASCII value
 * could disrupt the editor message. Newline and tab remain ordinary plain text. */
function containsControl(text: string): boolean {
  for (const symbol of text) {
    const code = symbol.charCodeAt(0);
    if ((code < 32 && code !== 9 && code !== 10) || code === 127) return true;
  }
  return false;
}

/** @param need - Canonically admitted required stock. Exact role validation does not
 * build an asset or infer physical fit, so a generator remains the feasibility authority. */
function checkNeed(mode: VectorMap["mode"], need: Need): void {
  if (!installedNeed(mode, need.classId, need.providerId))
    reject("Model selected uninstalled or incompatible required stock", "/map/features");
  if (Object.keys(need.params ?? {}).some((key) => representation.has(key)))
    reject("A representation field cannot be a required native control", "/map/features");
}

/** @param assistant - Bounded provider-generated JSON, never executable or a trusted patch.
 * @returns Canonically admitted draft or concise non-map diagnostic. The editor still asks
 * before replacing its drawing; runtime measurements may find fit or resource conflicts. */
export function worldPromptOutput(assistant: string): string {
  const reply = readModelWire(assistant);
  if (reply.kind === "map") {
    const { map } = fields(reply, "", ["kind", "map"]);
    const admitted = validateMap(map);
    if (!admitted.map) {
      if (admitted.issues[0]?.code === "budget")
        throw new ContractFault(
          "BudgetExceeded",
          "/map",
          "Vector map exceeds its authoring budget",
        );
      reject("Model returned a vector map that failed schema or geometry admission", "/map");
    }
    for (const feature of admitted.map.features) {
      if (feature.kind === "point" && feature.need) checkNeed(admitted.map.mode, feature.need);
      if (feature.kind === "area")
        for (const need of feature.required ?? []) checkNeed(admitted.map.mode, need);
    }
    return canonicalJson({ kind: "map", map: admitted.map }, wireLimits);
  }
  if (reply.kind === "clarification" || reply.kind === "unsupported") {
    const { message } = fields(reply, "", ["kind", "message"]);
    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 512 ||
      encoder.encode(message).byteLength > 1024 ||
      containsControl(message)
    )
      reject("Expected a short plain-text vector prompt diagnostic", "/message");
    return JSON.stringify({ kind: reply.kind, message: message.trim() });
  }
  return reject("Expected a vector map, clarification or unsupported requirement", "/kind");
}

/** @param source - A fixed provider or deterministic local fixture. @returns A transport whose
 * successful bytes have passed the world codec. Transfer only fixed fault tags across isolated
 * Vite module runners; an Error instance from one runner is not the other runner's class. */
export function validatedWorldPromptTransport(source: ModelPromptTransport): WorldPromptTransport {
  return {
    async translate(input, signal) {
      try {
        const assistant = await source.translate(input, signal);
        signal.throwIfAborted();
        return { json: worldPromptOutput(assistant) };
      } catch (error) {
        if (error instanceof ContractFault)
          return {
            fault: error.code === "BudgetExceeded" ? "BudgetExceeded" : "InvalidRequirement",
          };
        throw error;
      }
    },
  };
}

/** @param config - The server operator's validated installation.
 * @returns One non-calling-until-used transport; no request can set endpoint or model. */
export function configuredWorldPromptTransport(config: TranslatorConfig): WorldPromptTransport {
  return validatedWorldPromptTransport(
    chatPromptTransport(config, worldInstructions, worldPromptInput),
  );
}
