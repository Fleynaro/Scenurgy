import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import {
  exportGenerationPreset,
  readGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import { presetCards } from "../../../apps/client/player/examples/result-manifest";
import { examples } from "../../../apps/client/player/examples/catalog";
import { rebindPlayerPreset, bindPresetFiles } from "../../../apps/client/player/preset-files";

// Existing in-engine captures and measured sections predate preview receipts.
// Byte pins force review before a changed preset can inherit an old picture.
const documented: Readonly<Record<string, string>> = {
  "level-1": "9ef15c84fff0d409926e241d12e29c68bcebc73ba89c50176e9d0daf11863fd8",
  "level-6": "33d2546482e2e5f6692e30f29597e9487a786cbbcc8602cdc5ba80e5dfef8168",
  "level-7": "67ecdccc2ebde0c919aae10b7cafbeab25614db029e01e75cd39c2ef7198a7a8",
  "level-8": "d607a7e21026a17f833caf61e176fda70cbdbf29aa9a18c9ce778ad5c74ddf4b",
  "level-9": "5aca08a9f15d7fcab52912710e53e03c05b6201ef2c42bb4654930edefcde10a",
  workshop: "40028bf7829702cf4da2a1bc615c04f50d84148ae8319f786c5732e9a86d5e45",
  "turning-courts": "d56cffda409c1ba0019231193feea94fdc792c6da1d80c78b3def1da45c5b7de",
  "metric-rift": "5f678392bea82eae852c3e7c0b1f519351cf1c7ace7b20dd16d2464c4bb62aeb",
  "rock-ledge": "87fb78d075d38d075d4cc0f5f38fe3c105f35e9c22e5240b2b1051b608075ee2",
};
const receipts = import.meta.glob<{
  id: string;
  inputSha256: string;
  seed: string;
  catalogLock: string;
  kind: string;
  output: string;
}>("../../../apps/client/player/examples/results/*.provenance.json", {
  eager: true,
  import: "default",
});

it("matches the pictured input, rebinds every exact Player authority and recovers the unchanged Director request", async () => {
  for (const { example, image } of presetCards) {
    const { id, source } = example;
    const { seed, lock } = readGenerationPreset(source);
    if (image) {
      const digest = createHash("sha256").update(source).digest("hex");
      if (documented[id]) expect(digest, id).toBe(documented[id]);
      else {
        const proof = Object.values(receipts).find((r) => r.id === id);
        expect(proof, id).toMatchObject({
          catalogLock: lock,
          seed,
          inputSha256: digest,
          kind: image.kind.startsWith("CPU") ? "cpu" : "plan",
        });
        expect(image.url, id).toContain("/results/" + id + ".");
      }
    }
    const { capability, request } = await rebindPlayerPreset(source);
    const { metadata, authority } = await capability.admission(request);
    expect(metadata.lock, id).toBe(lock);
    const reviewed = await capability.review(request, request.command);
    expect(
      JSON.parse(await exportGenerationPreset(reviewed.command, metadata, authority)),
      id,
    ).toEqual(JSON.parse(source));
  }
}, 30000);

// Minimal event surface, not a browser or a renderer. Exercise the real
// delegated DOM listener, exact catalog read and competing-edit ticket.
class Control extends EventTarget {
  open = false;
  key: string | null = null;
  textContent = "";
  children: Control[] = [];
  append(...children: Control[]) {
    this.children.push(...children);
  }
  setAttribute() {}
  closest(selector: string) {
    return selector === "button[data-load-preset]" && this.key ? this : null;
  }
  contains(candidate: Control) {
    return this === candidate;
  }
  getAttribute(name: string) {
    return name === "data-load-preset" ? this.key : null;
  }
  querySelector() {
    return null;
  }
  close() {
    this.open = false;
  }
  click(key: string | null) {
    this.key = key;
    this.dispatchEvent(new Event("click"));
  }
}

it("ignores previews and unknown/closed keys, fences a superseded pick and hands off only an explicit load", async () => {
  const library = new Control(),
    legacy = new Control();
  const controls: Record<string, Control> = {
    "#preset-library": library,
    "#example-choices": legacy,
  };
  const applied: string[] = [],
    finished: number[] = [];
  let epoch = 0;
  for (const key of [
    "HTMLElement",
    "HTMLButtonElement",
    "HTMLInputElement",
    "HTMLDialogElement",
    "Element",
  ])
    vi.stubGlobal(key, Control);
  vi.stubGlobal("document", {
    querySelector: (key: string) => controls[key] ?? new Control(),
    createElement: () => new Control(),
  });
  try {
    bindPresetFiles(
      () => Promise.reject(Error("Browsing must not read the editor")),
      ({ request }, example) => {
        applied.push((example?.id ?? "") + ":" + request.seed);
      },
      () => ++epoch,
      (ticket) => {
        finished.push(ticket);
      },
      (ticket) => ticket === epoch,
      () => true,
    );
    expect(legacy.children).toHaveLength(examples.length);
    library.click("linked-turned");
    library.open = true;
    library.click(null);
    library.click("foreign/path.json");
    expect(epoch).toBe(0);
    expect(library.open).toBe(true);
    library.click("thicket-trail");
    expect(library.open).toBe(false);
    epoch++;
    library.open = true;
    library.click("linked-turned");
    await vi.waitFor(
      () => {
        expect(finished).toHaveLength(2);
      },
      { timeout: 12000 },
    );
    expect(applied).toEqual(["linked-turned:729"]);
  } finally {
    vi.unstubAllGlobals();
  }
}, 15000);
