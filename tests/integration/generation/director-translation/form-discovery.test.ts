import { it, expect } from "vitest";
import { playerCapabilities } from "../../../../apps/client/player/capabilities/registry";
import { promptWorld } from "../../../../apps/client/player/prompt-world";
import { discoverForms, formRequest } from "@scenurgy/world-host/director-translation";
import {
  worldMessages,
  validateWorldRequest,
} from "../../../../apps/world-host/director-translation/world-prompt";

const description = "Забор с поворотом −21° и створкой, открытой на −38°. 🌿";
const lookup = { kind: "catalog", type: "streetscape-gate" };
const answer = {
  kind: "form",
  type: lookup.type,
  values: { opening: -38, corner: -21 },
  assumptions: [],
};
function registered(id: string) {
  const capability = playerCapabilities.find((c) => c.id === id);
  if (!capability) throw Error("Missing recipient: " + id);
  return capability;
}

// Capture the actual provider inputs, not a reimplementation of the panel
// encoder. No transport credential, live provider or World write is needed.
function request(
  scope: "auto" | "selected",
  answers: readonly unknown[],
  inputs: string[],
  signal = new AbortController().signal,
  onLookup?: () => void,
) {
  return promptWorld(
    description,
    "9810015",
    scope,
    playerCapabilities,
    registered(lookup.type),
    {
      translate(input) {
        validateWorldRequest(JSON.parse(input));
        const response = answers[inputs.length];
        inputs.push(input);
        return Promise.resolve(JSON.stringify(response));
      },
    },
    signal,
    onLookup,
  );
}

it("prices the real multilingual overview and expands a signed gate exactly like manual selection", async () => {
  const inputs: string[] = [],
    one: string[] = [];
  const auto = await request("auto", [lookup, answer], inputs);
  const selected = await request("selected", [answer], one);
  expect(inputs).toHaveLength(2);
  const [index = "", detail = ""] = inputs;
  expect(new TextEncoder().encode(JSON.stringify(worldMessages(index))).length).toBeLessThan(
    10_000,
  );
  const page = JSON.parse(index) as {
    prompt: string;
    forms: Record<string, { title: string; hint: string; extensions?: unknown }>;
  };
  expect(page.prompt).toBe(description);
  for (const form of playerCapabilities) expect(page.forms[form.id]?.title).toBe(form.title);
  expect(page.forms.site?.extensions).toEqual(
    (await registered("site").promptExtensions?.())?.packs,
  );
  for (const param of registered(lookup.type).parameters)
    expect(page.forms[lookup.type]?.hint).toContain(param.id);
  expect(one).toEqual([detail]);
  expect(detail).toContain("-95 to 95");
  expect(detail).not.toContain(registered("site").title);
  if (auto.kind !== "offer" || selected.kind !== "offer") throw Error("No candidate");
  expect(auto.values).toEqual(selected.values);
  expect(auto.values?.get("opening")).toBe("-38");
  expect(auto.intent).toEqual(selected.intent);
}, 30000);

it("will not switch recipients, expand a third page, or replace the selected grant", async () => {
  for (const second of [
    lookup,
    { ...lookup, packs: ["another"] },
    { ...answer, type: "terrain", values: {} },
  ]) {
    const inputs: string[] = [];
    await expect(request("auto", [lookup, second], inputs)).rejects.toMatchObject({
      code: "InvalidRequirement",
    });
    expect(inputs).toHaveLength(2);
  }
  for (const first of [
    { ...lookup, type: "notInstalled" },
    { ...lookup, packs: ["another"] },
  ]) {
    const inputs: string[] = [];
    await expect(request("auto", [first], inputs)).rejects.toMatchObject({
      code: "UnknownVocabulary",
    });
    expect(inputs).toHaveLength(1);
  }
});

it("shares the original cancellation lifetime and stops after a diagnosis", async () => {
  const abort = new AbortController();
  const inputs: string[] = [];
  await expect(
    request("auto", [lookup, answer], inputs, abort.signal, () => {
      abort.abort();
    }),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(inputs).toHaveLength(1);
  const diagnostic = await request(
    "auto",
    [lookup, { kind: "clarification", message: "Какая высота?" }],
    [],
  );
  expect(diagnostic).toEqual({
    kind: "diagnosis",
    reason: "clarification",
    message: "Какая высота?",
  });
});

it("retains small requests byte-for-byte and refuses oversized mandatory labels instead of clipping", () => {
  const form = {
    title: "Лист",
    hint: "Ширина",
    fields: { width: { label: "Размер", default: "2.5", number: true } },
  };
  expect(discoverForms(description, { a: { form }, b: { form } }).input).toBe(
    formRequest(description, { a: form, b: form }),
  );
  const huge = { ...form, extensions: { provider: ["Лист".repeat(1500)] } };
  expect(() => discoverForms(description, { a: { form: huge }, b: { form } })).toThrow(
    /single World type/u,
  );
});
