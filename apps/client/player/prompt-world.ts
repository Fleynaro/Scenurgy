import { ContractFault, parseWorldSeed } from "@scenurgy/contracts";
import type { TranslationTransport } from "@scenurgy/world-host/director-translation";
import {
  directorRequest,
  discoverForms,
  formRequest,
  parseWorldAnswer,
  readableIntent,
} from "@scenurgy/world-host/director-translation";
import type {
  EditablePlayerRequest,
  PlayerCapability,
  PlayerFields,
  PromptField,
} from "./capabilities/contract";

export interface WorldOffer extends EditablePlayerRequest {
  readonly kind: "offer";
  readonly assumptions: readonly string[];
  readonly values?: PlayerFields;
  readonly intent: string;
  readonly summary?: Readonly<Record<string, string>>;
}
type Scope = "auto" | "selected" | "director";

/** @param capability - One literal registry entry. Complex fields provide their own grammar and
 * encoder. Simple fields use the same option values and defaults as the visual controls. */
async function describe(capability: PlayerCapability) {
  const codecs = new Map<string, PromptField>();
  const descriptors = await Promise.all(
    capability.parameters.map(async (p) => {
      if (p.prompt) {
        const codec = await p.prompt();
        codecs.set(p.id, codec);
        return [p.id, { required: true, object: codec.guide }] as const;
      }
      if (p.control) throw new Error("Compound parameter needs a prompt contract");
      return [
        p.id,
        {
          label: p.label,
          default: p.initial,
          ...(p.choices ? { options: p.choices } : { number: true }),
        },
      ] as const;
    }),
  );
  const extensions = await capability.promptExtensions?.();
  const form = {
    ...(extensions && { extensions: extensions.packs }),
    title: capability.title,
    hint: capability.promptHint ?? capability.requirementsHint,
    fields: Object.fromEntries<unknown>(descriptors),
  };
  /** @param values - Untrusted form edits, or no argument for a fresh, unmarked grammar example.
   * @returns A complete basic form, checked again by the capability before any handoff. */
  function encode(values?: Record<string, unknown>): PlayerFields {
    const output = new Map<string, string>();
    if (values && Object.keys(values).some((k) => !Object.hasOwn(form.fields, k)))
      throw new ContractFault("InvalidRequirement", "/values", "Unexpected control");
    for (const p of capability.parameters) {
      const codec = codecs.get(p.id),
        path = "/values/" + p.id;
      if (codec) {
        if (values && !Object.hasOwn(values, p.id))
          throw new ContractFault("InvalidRequirement", path, "Missing compound parameter");
        output.set(p.id, codec.encode(values ? values[p.id] : {}));
        continue;
      }
      const value = values && Object.hasOwn(values, p.id) ? values[p.id] : p.initial;
      if (
        (typeof value !== "number" && typeof value !== "string") ||
        (p.choices
          ? !p.choices.includes(String(value))
          : !/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/u.test(String(value)))
      )
        throw new ContractFault("InvalidRequirement", path, "Invalid form control");
      output.set(p.id, String(value));
    }
    return output;
  }
  function summarize(values: PlayerFields) {
    const summary: Record<string, string> = {};
    for (const field of capability.parameters) {
      const codec = codecs.get(field.id),
        value = values.get(field.id) ?? "";
      if (codec) Object.assign(summary, codec.summary(value));
      else summary[field.label] = value;
    }
    return summary;
  }
  // A compound codec may publish a shorter overview for discovery. The
  // original descriptor and encoder remain bound to this same registration.
  const overview = [...codecs.values()].some((codec) => codec.overview)
    ? {
        ...form,
        fields: Object.fromEntries(
          descriptors.map(([id, field]) => {
            const brief = codecs.get(id)?.overview;
            return [id, brief ? { required: true, object: brief } : field];
          }),
        ),
      }
    : undefined;
  return { capability, form, encode, summarize, extensions, ...(overview && { overview }) };
}

/** @param prompt - One explicit description, sent only to the installed host.
 * @param seed - Host seed, retained locally. @param scope - Restrict the exposed form vocabulary.
 * @param available - Installed capability allowlist. @param selected - UI-selected type.
 * @param transport - Credential-free browser adapter. @param signal - One lifetime across both stages.
 * @param discovering - Optional UI status callback for the single scoped vocabulary lookup.
 * @returns A fresh admitted candidate, never a command submitted to a World. */
export async function promptWorld(
  prompt: string,
  seed: string,
  scope: Scope,
  available: readonly PlayerCapability[],
  selected: PlayerCapability,
  transport: TranslationTransport,
  signal: AbortSignal,
  discovering?: () => void,
) {
  const chosen = scope === "auto" ? available : available.filter((c) => c === selected);
  if (!chosen.length) throw new ContractFault("PackageUnavailable", "/type", "No installed type");
  const seedValue = parseWorldSeed(seed);
  const installed = await Promise.all(chosen.map(describe));
  const suffix = crypto.randomUUID();
  const lookup = (type: string) => {
    const found = installed.find((i) => i.capability.id === type);
    if (!found) throw new ContractFault("UnknownVocabulary", "/type", "Unknown world type");
    return found;
  };
  const query = async (input: string) => {
    signal.throwIfAborted();
    const reply = await transport.translate(input, signal);
    signal.throwIfAborted();
    return reply;
  };
  const offer = (
    draft: EditablePlayerRequest,
    assumptions: readonly string[],
    values?: PlayerFields,
  ): WorldOffer => {
    signal.throwIfAborted();
    return {
      ...draft,
      kind: "offer",
      assumptions,
      intent: readableIntent(draft.request.command, !!values),
      ...(values && { values, summary: lookup(draft.capability.id).summarize(values) }),
    };
  };
  let type = selected.id;
  let packs: readonly string[] | undefined;
  if (scope !== "director") {
    const discovery = discoverForms(
      prompt,
      Object.fromEntries(installed.map((entry) => [entry.capability.id, entry])),
    );
    let answer = parseWorldAnswer(await query(discovery.input));
    // Never authorize another capability, another discovery or a foreign
    // extension list on the follow-up. Explicit pack selections below
    // continue to ask for the full, scoped Director grant instead.
    if (answer.kind === "catalog" && !answer.packs && discovery.deferred.has(answer.type)) {
      const requested = answer.type;
      discovering?.();
      answer = parseWorldAnswer(
        await query(formRequest(prompt, { [requested]: lookup(requested).form })),
      );
      if (answer.kind !== "diagnosis" && (answer.kind !== "form" || answer.type !== requested))
        throw new ContractFault("InvalidRequirement", "/type", "Expected the requested form");
    }
    if (answer.kind === "diagnosis") return answer;
    if (answer.kind === "intent") throw Error("Unexpected Director reply");
    type = answer.type;
    if (answer.kind === "catalog") packs = answer.packs;
    if (answer.kind === "form") {
      const { capability, encode } = lookup(type);
      const values = encode(answer.values);
      const request = await capability.author(seedValue, suffix, values);
      return offer({ capability, request }, answer.assumptions, values);
    }
  }
  // Hard ceiling of one schema follow-up, on the same deadline. No model-selected URL,
  // new installation, non-local lookup, dynamic tool execution or recursive delegation.
  const { capability, encode, extensions } = lookup(type);
  if (packs && (!extensions || packs.some((id) => !Object.hasOwn(extensions.packs, id))))
    throw new ContractFault("UnknownVocabulary", "/packs", "Unknown extension");
  discovering?.();
  const sample = await capability.author(seedValue, suffix, encode());
  const grant = await capability.admission(sample);
  const { installedRuleGuide } = await import("../composition/rule-catalog");
  const ruleGuide = await installedRuleGuide(grant.metadata, grant.authority.context.setting);
  signal.throwIfAborted();
  if (extensions && extensions.lock !== grant.metadata.lock)
    throw new ContractFault("PackageUnavailable", "/catalog", "Extension lock changed");
  const selection = packs && extensions ? { stock: extensions.stock, packs } : undefined;
  const input = await directorRequest(
    prompt,
    sample.command,
    {
      ...grant,
      ruleGuide,
      ...(selection && { selection }),
    },
    signal,
  );
  const answer = parseWorldAnswer(await query(input), sample.command);
  if (answer.kind === "diagnosis") return answer;
  if (answer.kind !== "intent") throw Error("Expected Director intent");
  const request = await capability.review(sample, answer.command);
  return offer({ capability, request }, answer.assumptions);
}
