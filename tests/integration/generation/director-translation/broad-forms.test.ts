import { expect, it } from "vitest";
import {
  installSiteProviders,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists/input";
import { site, siteAuthoring } from "../../../../apps/client/player/capabilities/site.player";
import { playerCapabilities } from "../../../../apps/client/player/capabilities/registry";
import {
  bundledSite,
  routeSite,
  layeredSite,
} from "../../../../apps/client/composition/site-installation";
import { promptWorld } from "../../../../apps/client/player/prompt-world";
import {
  validateWorldRequest,
  worldMessages,
} from "../../../../apps/world-host/director-translation/world-prompt";
import { suppliers, brief, bytes } from "./broad-survey";

type Descriptor = string | readonly [string, string, (readonly string[])?];
type Form = readonly [string, string, Record<string, Descriptor>, Record<string, string[]>?];
/** @param text - The complete compact-provider task. The reader here uses
 * only the guide in the message, never a production expansion helper.
 * @returns The original form metadata, including every editable field. */
function unpack(text: string) {
  const { forms, ...rest } = JSON.parse(text) as { forms: Record<string, Form> };
  return {
    ...rest,
    forms: Object.fromEntries(
      Object.entries(forms).map(([key, [title, hint, specs, extensions]]) => {
        const fields = Object.fromEntries(
          Object.entries(specs).map(([name, field]): readonly [string, unknown] => {
            if (typeof field === "string") return [name, { object: field, required: true }];
            const [label, value, options] = field;
            return [name, { label, default: value, ...(options ? { options } : { number: true }) }];
          }),
        );
        return [key, { title, hint, fields, ...(extensions && { extensions }) }] as const;
      }),
    ),
  };
}
/** @param kit - Explicit host installation, not a registration.
 * @param scope - All forms or only the selected tool.
 * @returns A complete compact request without any live network call. */
async function capture(kit: SiteInstallation, scope: "selected" | "auto") {
  const candidate = { ...site, ...siteAuthoring(() => Promise.resolve(kit)) };
  let input = "";
  const result = await promptWorld(
    brief,
    "493171",
    scope,
    playerCapabilities.map((c) => (c === site ? candidate : c)),
    candidate,
    {
      translate(request) {
        input = request;
        return Promise.resolve(
          JSON.stringify({ kind: "clarification", message: "Какую область выделить?" }),
        );
      },
    },
    new AbortController().signal,
  );
  expect(result.kind).toBe("diagnosis");
  validateWorldRequest(JSON.parse(input));
  expect(bytes(input)).toBeLessThanOrEqual(65536);
  const messages = worldMessages(input);
  // This gate includes both messages and JSON string escapes inside the
  // provider request. Counting only JavaScript characters underprices Cyrillic.
  expect(bytes(JSON.stringify(messages))).toBeLessThan(10000);
  return { input, content: messages[1]?.content ?? "", legend: messages[0]?.content ?? "" };
}
it("preserves deployed form text and losslessly unpacks all fields in the broader private installation", async () => {
  for (const kit of [await bundledSite(), await routeSite(), await layeredSite()]) {
    const { input, content } = await capture(kit, "auto");
    expect(content).toBe(input);
  }
  const kit = await installSiteProviders(suppliers);
  const selected = await capture(kit, "selected");
  expect(selected.content).toBe(selected.input);
  const { input, content, legend } = await capture(kit, "auto");
  expect(legend).toContain("[title,hint,fields,extensions?]");
  expect(unpack(content)).toStrictEqual(JSON.parse(input));
  for (const word of [
    "via?:river",
    "via?:deck",
    "along:{",
    "frontages[]",
    "zoneFields[]",
    "hollow:Subterranean",
    "built:Housing",
    brief,
  ])
    expect(content).toContain(word);
}, 30000);

it("keeps extra field qualifiers, unknown controls and precise numeric defaults in their original text", () => {
  const familiar = Array.from(
    { length: 145 },
    (_, i) =>
      [
        "units" + String(i),
        { label: "Какое расстояние до воды?", default: "0.17", number: true },
      ] as const,
  );
  for (const spec of [
    { label: "Width", default: "0.100", number: true, min: 0 },
    { object: "width", required: false },
    { label: "Model", default: "red", pattern: "red|blue" },
    { label: "Width", default: 0.123456789, number: true },
  ]) {
    const form = {
      title: "Проход",
      hint: "Оставить у входа",
      fields: { ...Object.fromEntries(familiar), different: spec },
    };
    const input = JSON.stringify({
      kind: "world",
      forms: { page: form, extra: { title: "Сосед", hint: "Отдельная форма", fields: {} } },
      prompt: brief,
    }).replace("0.123456789", "0.123456789123456789");
    validateWorldRequest(JSON.parse(input));
    expect(worldMessages(input)[1]?.content).toBe(input);
  }
});
