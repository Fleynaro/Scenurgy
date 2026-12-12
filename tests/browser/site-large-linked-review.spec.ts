import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";
import type * as ReviewFixture from "./site-large-linked-review.fixture";
import { newReviewHue, surveyMin } from "../integration/player/large-linked-review-input";

test("ordinary large linked reopen hashes only the original and independent round trip", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "chromium-production",
    "Portable input uses the dev module server.",
  );
  test.setTimeout(140_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  const status = page.getByRole("status", { name: "World status" });
  await page.goto("/world.html?type=site");
  const source =
    "/@fs/" + fileURLToPath(new URL("./site-large-linked-review.fixture.ts", import.meta.url));
  const preset = await page.evaluate(async (path) => {
    const fixture = (await import(path)) as typeof ReviewFixture;
    return fixture.linkedPreset();
  }, source);
  await page.locator("#preset-file").setInputFiles({
    name: "linked-large-survey.json",
    mimeType: "application/json",
    buffer: Buffer.from(preset),
  });
  await expect(page.locator("#preset-status")).toHaveText("Preset loaded for review.", {
    timeout: 30000,
  });
  const digest = await page.evaluateHandle(() => {
    const prototype = SubtleCrypto.prototype;
    const original = Object.getOwnPropertyDescriptor(prototype, "digest");
    if (!original || typeof original.value !== "function")
      throw Error("Missing world hash function");
    const call = original.value as (
      this: SubtleCrypto,
      algorithm: AlgorithmIdentifier,
      input: BufferSource,
    ) => Promise<ArrayBuffer>;
    const reader = new TextDecoder();
    const start = performance.now();
    let count = 0,
      bytes = 0;
    Object.defineProperty(prototype, "digest", {
      ...original,
      value(this: SubtleCrypto, algorithm: AlgorithmIdentifier, input: BufferSource) {
        // Count normalized World admissions, not catalog digests, asset or save work.
        // No request content is retained or exported by this test probe.
        const raw = reader.decode(input);
        if (raw.includes('"effectiveSeed":') && raw.includes('"op":"World.Generate"')) {
          count++;
          bytes += input.byteLength;
        }
        return call.call(this, algorithm, input);
      },
    });
    return {
      stop: () => {
        Object.defineProperty(prototype, "digest", original);
        return { count, bytes, milliseconds: performance.now() - start };
      },
    };
  });
  let proof: { count: number; bytes: number; milliseconds: number };
  try {
    await action("Edit spatial sketch").click();
    await expect(status).toHaveText("Spatial sketch and linked requirements are both active.");
  } finally {
    proof = await digest.evaluate((monitor) => monitor.stop());
    await digest.dispose();
  }
  console.log("large-linked-review", JSON.stringify(proof));
  await info.attach("admission-work", {
    body: JSON.stringify(proof),
    contentType: "application/json",
  });
  await expect(page.getByRole("grid", { name: "Site grid" })).toHaveAttribute(
    "aria-rowcount",
    "43",
  );
  await page.getByText("Landscape & appearance", { exact: true }).click();
  const hue = page.getByLabel("Palette hue (°)");
  await hue.fill(String(newReviewHue));
  await hue.press("Tab");
  const build = action("Build JSON draft");
  if (!(await build.isVisible())) await page.getByText("Director JSON", { exact: true }).click();
  await build.click();
  const raw = page.getByLabel("World.Generate JSON");
  await expect(raw).toBeEnabled();
  expect(await raw.inputValue()).toContain(surveyMin);
  // The independent coordinator test commits and cold-restores these same typed
  // fields. Do not include native WebGL/worker startup in the reopen gate.
  expect(proof.count).toBe(2);
  expect(proof.bytes).toBeGreaterThan(0);
});
