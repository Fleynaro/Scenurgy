import { expect, it } from "vitest";
import { exportDirectorSchema } from "@scenurgy/contracts";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { siteVehicles } from "@scenurgy/vehicles-pack/site";
import {
  installSiteProviders,
  strataSitePack,
  cavernSitePack,
  traverseSitePack,
  regionalSitePack,
  riparianSitePack,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists/input";
import { site, siteAuthoring } from "../../../../apps/client/player/capabilities/site.player";
import {
  bundledSite,
  layeredSite,
  routeSite,
  siteForLock,
} from "../../../../apps/client/composition/site-installation";
import { promptWorld } from "../../../../apps/client/player/prompt-world";
import {
  validateWorldRequest,
  worldMessages,
} from "../../../../apps/world-host/director-translation/world-prompt";
import { packs } from "../../settlement/promenade-session";

const bytes = (s: string) => new TextEncoder().encode(s).length;
const brief =
  "Проложи дорогу от родника до убежища через дальний мост. На полуострове посади рощу, оставь точечное исключение.";
const suppliers = [
  ...packs,
  strataSitePack,
  siteBuildings,
  siteVehicles,
  cavernSitePack,
  traverseSitePack,
  riparianSitePack,
  regionalSitePack,
];
interface Projection {
  readonly rows: Record<string, unknown[][]>;
  readonly common?: Record<string, Record<string, unknown>>;
  readonly domains?: Record<string, string>;
  readonly notes: string[];
}
/** @param input - Unmodified discovery result.
 * @returns The Director table. Rebuild the ordinary presentation using only
 * the advertised legend, then compare every row with the independent additive
 * path for the very same terms. Neither path calls a translation provider. */
function compare(input: string) {
  const request = JSON.parse(input) as Record<string, unknown>;
  validateWorldRequest(request);
  expect(bytes(input)).toBeLessThanOrEqual(65536);
  const { kind, ...rest } = request;
  expect(kind).toBe("director");
  const ordinary = worldMessages(JSON.stringify({ ...rest, schema: exportDirectorSchema() }));
  const messages = worldMessages(input);
  const packed = JSON.parse(messages[1]?.content ?? "") as Projection;
  const original = JSON.parse(ordinary[1]?.content ?? "") as Projection;
  const restored = structuredClone(packed.rows);
  for (const [kind, rows] of Object.entries(restored)) {
    for (const row of rows) {
      const details = typeof row.at(-1) === "object" ? (row.pop() as Record<string, unknown>) : {};
      if (kind === "operation" && typeof details.a === "string") {
        details.a = Array.from(details.a, (letter) => packed.domains?.[letter]);
      }
      const fields = { ...packed.common?.[kind], ...details };
      if (Object.keys(fields).length) row.push(fields);
    }
  }
  expect(restored).toStrictEqual(original.rows);
  expect(packed.notes).toStrictEqual(original.notes);
  return { packed, text: messages.map((m) => m.content).join("\n") };
}

/** @param kit - Explicit isolated authority; only its discovery response is used.
 * @returns The exact request that the local relay would see. */
async function director(kit: SiteInstallation) {
  const candidate = { ...site, ...siteAuthoring(() => Promise.resolve(kit)) };
  let input = "";
  const result = await promptWorld(
    brief,
    "493171",
    "director",
    [candidate],
    candidate,
    {
      translate(text) {
        input = text;
        return Promise.resolve(JSON.stringify({ kind: "clarification", message: "Какой берег?" }));
      },
    },
    new AbortController().signal,
  );
  expect(result.kind).toBe("diagnosis");
  return compare(input);
}

it("retains each declared term under a broader private installation, without altering the three public tables", async () => {
  for (const kit of [await bundledSite(), await routeSite(), await layeredSite()]) {
    const { packed } = await director(kit);
    expect(packed.common).toBeUndefined();
    expect(packed.domains).toBeUndefined();
  }
  const kit = await installSiteProviders(suppliers);
  await expect(siteForLock(kit.metadata.lock)).rejects.toThrow(/Unlinked/u);
  const { packed, text } = await director(kit);
  expect(packed.common).toMatchObject({
    fieldChannel: { f: { dimension: "dimensionless", min: 0, max: 1 } },
    rule: { e: [["construct", "invariant", false]] },
  });
  expect(packed.domains).toMatchObject({ E: "entity", N: "number", G: "geometry", T: "text" });
  for (const key of [
    "strata:field",
    "promenade:along",
    "reach:cross",
    "reach:via",
    "traverse:via",
    "district:cross",
    "regional:frontage",
    "hollow:Subterranean",
    "built:Housing",
    "move:Road",
    brief,
  ])
    expect(text).toContain(key);
  // Gate exactly the joined provider messages (including system instructions,
  // example and UTF-8 user text), not the 64 KiB transport envelope.
  expect(bytes(text)).toBeLessThan(21000);
}, 30000);

it("keeps typed domains, dimensions, labels and dissenting rule effects literal", () => {
  const signatures = Array.from({ length: 140 }, (_, i) => ({
    kind: "operation",
    id: "train:pass" + String(i),
    label: "Перевезти салазки через мост номер " + String(i),
    usage: "Перевозка не меняет владельца груза " + String(i),
    signature: {
      args: [{ kind: "entity" }, { kind: "text" }, { kind: "entity" }],
      result: { kind: "boolean" },
    },
  }));
  const argument = { kind: "number", dimension: "length", max: 5, min: 0 };
  const symbols = [
    ...signatures,
    {
      kind: "operation",
      id: "train:distance",
      label: "Дальность",
      signature: {
        args: [argument, { kind: "entity" }],
        result: { kind: "number", dimension: "length" },
      },
    },
    ...[1, 2, 3].map((max) => ({
      kind: "fieldChannel",
      id: "train:f" + String(max),
      label: "Высота",
      fieldChannel: { dimension: "length", min: 0, max },
    })),
    ...[true, false].map((replaceable) => ({
      kind: "rule",
      id: "train:r" + String(replaceable),
      label: "Правило",
      effects: [{ id: "delivery", strength: "default", replaceable }],
    })),
  ];
  const { packed } = compare(
    JSON.stringify({
      kind: "director",
      draft: "{}",
      prompt: brief,
      setting: "train:scene",
      lock: "preview",
      symbols,
    }),
  );
  expect(packed.common).toBeUndefined();
  expect(packed.domains).toEqual({ E: "entity", T: "text" });
  expect(packed.rows.operation?.at(-1)).toStrictEqual([
    "train:distance",
    "Дальность",
    { a: [argument, "entity"], r: "length" },
  ]);
});
