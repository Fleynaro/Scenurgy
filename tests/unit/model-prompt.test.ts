import { describe, expect, it } from "vitest";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import {
  modelPayload,
  readModelReply,
  validateModelRequest,
} from "@scenurgy/world-host/director-translation/model";
import { checkedValues } from "../../apps/client/gallery/catalog";

const fields: readonly GalleryField[] = [
  {
    kind: "range",
    key: "rimWidth",
    label: "Rim width",
    min: 0.1,
    max: 1.1,
    step: 0.1,
    unit: "m",
    help: "Width of the rolled edge.",
  },
  { kind: "toggle", key: "foot", label: "Raised base" },
  {
    kind: "select",
    key: "finish",
    label: "Finish",
    options: [
      { value: "raw", label: "Raw clay" },
      { value: "gloss", label: "Glazed" },
    ],
  },
];
const builder = {
  key: "ceramics/tray",
  description: "Thrown serving ware.",
  fields,
  tags: ["hidden catalog tag"],
  presets: ["hidden preset"],
};
const current = { rimWidth: 0.3, foot: false, finish: "raw" };
const request = {
  kind: "model",
  builder: builder.key,
  description: builder.description,
  prompt: "Хочу глянцевый поднос на ножке",
  parameters: {
    rimWidth: { value: 0.3, range: [0.1, 1.1, 0.1], unit: "m", help: "Width of the rolled edge." },
    foot: { value: false, label: "Raised base" },
    finish: { value: "raw", options: { raw: "Raw clay", gloss: "Glazed" } },
  },
};

/** @param raw - Untrusted model output exercised against the same checker as the viewer. */
const read = (raw: string) =>
  readModelReply(raw, current, (merged) => checkedValues(builder, merged));

describe("model prompt parameter contract", () => {
  it("sends current values, field meaning and exact domains only for the selected builder", () => {
    const input: unknown = JSON.parse(modelPayload(builder, current, request.prompt));
    expect(input).toEqual(request);
    expect(() => {
      validateModelRequest(input);
    }).not.toThrow();
    expect(read('{"kind":"patch","values":{"foot":true,"finish":"gloss"}}')).toEqual({
      kind: "patch",
      values: { ...current, foot: true, finish: "gloss" },
    });
    expect(current.foot).toBe(false);
  });

  it("uses the same wire format for an independently installed pack with different parameter identities", () => {
    const ridges = {
      key: "survey/ridges",
      description: "A raised surface.",
      fields: [
        {
          kind: "range",
          key: "pitch",
          label: "Crest separation",
          min: 2,
          max: 200,
          step: 2,
          unit: "m",
        },
      ] as const,
    };
    const initial = { pitch: 8 };
    const input: unknown = JSON.parse(modelPayload(ridges, initial, "16 m between crests"));
    expect(input).toMatchObject({
      builder: ridges.key,
      parameters: { pitch: { value: 8, label: "Crest separation", range: [2, 200, 2], unit: "m" } },
    });
    expect(
      readModelReply('{"kind":"patch","values":{"pitch":16}}', initial, (v) =>
        checkedValues(ridges, v),
      ),
    ).toEqual({ kind: "patch", values: { pitch: 16 } });
  });

  it("admits only complete parameter domains and bounds the author text in UTF-8 bytes", () => {
    for (const invalid of [
      { ...request, endpoint: "https://example.org" },
      { ...request, kind: "world" },
      { ...request, builder: "../foreign" },
      { ...request, prompt: " \t" },
      { ...request, parameters: {} },
      ...[
        { value: false, unit: "cm" },
        { value: "bad", options: { good: "Good" } },
        { value: 3, range: [2, 8, 2] },
        { value: 4, range: [1, 2] },
        { value: 0, range: [-1, 1, 0] },
        { value: false, provider: "x" },
        { value: 2, options: { "2": "Two" } },
        { value: {} },
        { value: "good", options: { good: 3 } },
      ].map((field) => ({ ...request, parameters: { field } })),
    ])
      expect(() => {
        validateModelRequest(invalid);
      }).toThrow(ContractFault);
    expect(() => modelPayload(builder, current, "я".repeat(2_048))).not.toThrow();
    expect(() => modelPayload(builder, current, "я".repeat(2_049))).toThrow(/4 KiB/u);
  });

  it("rejects mixed or malformed patches before any field can be applied", () => {
    for (const invalid of [
      '{"kind":"patch","values":{"foot":true,"rimWidth":0.25}}',
      '{"kind":"patch","values":{"rimWidth":2}}',
      '{"kind":"patch","values":{"foot":"true"}}',
      '{"kind":"patch","values":{"finish":"gold"}}',
      '{"kind":"patch","values":{"unknown":1}}',
      '{"kind":"patch","values":{"__proto__":true}}',
      '{"kind":"patch","values":{"constructor":false}}',
      '{"kind":"patch","values":{"foot":true,"f\\u006fot":false}}',
      '{"kind":"patch","values":{}}',
      '{"kind":"patch","values":[]}',
      '{"kind":"patch","values":{"foot":true},"command":"build"}',
      '{"kind":"clarification","message":"Which?","values":{"foot":true}}',
      '{"kind":"unsupported","message":"  "}',
      JSON.stringify({ kind: "clarification", message: "a".repeat(513) }),
      '```json\n{"kind":"patch","values":{"foot":true}}\n```',
    ])
      expect(() => read(invalid)).toThrow(ContractFault);
    expect(read('{"kind":"clarification","message":"Which measurement?"}')).toEqual({
      kind: "clarification",
      message: "Which measurement?",
    });
    expect(read('{"kind":"unsupported","message":"No wheel controls."}')).toEqual({
      kind: "unsupported",
      message: "No wheel controls.",
    });
    expect(current).toEqual({ rimWidth: 0.3, foot: false, finish: "raw" });
  });
});
