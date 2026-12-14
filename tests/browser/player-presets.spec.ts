import { expect, test } from "@playwright/test";
import type { Download } from "@playwright/test";

/** @param download - A real browser attachment, not a message from application JS.
 * @returns The downloaded file as bytes for an independent, cold editor to open. */
async function readDownload(download: Download): Promise<Buffer> {
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    if (!Buffer.isBuffer(chunk)) throw Error("Expected file bytes");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

test("a custom preset travels between player documents with a fresh root and exact editable intent", async ({
  page,
  context,
}, info) => {
  await page.goto("/world.html");
  await page.getByLabel("World seed").fill("98765");
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const original = page.getByLabel("World.Generate JSON");
  await expect(original).toBeEnabled();
  const command = (await original.inputValue()).replace(
    '"value":0.001',
    '"value":0.00100000000000000001',
  );
  await original.fill(command);
  const oldWorld = /"world":"([^"]+)"/u.exec(command)?.[1];
  if (!oldWorld) throw Error("Missing source World");
  await page.getByText("Custom presets", { exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download custom preset" }).click();
  const file = {
    name: "saved-edition.json",
    mimeType: "application/json",
    buffer: await readDownload(await download),
  };
  const portable = file.buffer.toString("utf8");
  expect(portable).toContain('"defaultSeed":"98765"');
  expect(portable).toContain('"value":0.00100000000000000001');
  expect(portable).not.toContain(oldWorld);
  await page.close();

  // No thumbnail, model, generation service or checkpoint is needed to interpret the file.
  const cold = await context.newPage();
  const network: string[] = [];
  cold.on("request", (request) => {
    network.push(request.url());
  });
  await cold.goto("/world.html");
  await cold.getByLabel("World type").selectOption("terrain-portal");
  await cold.getByText("Custom presets", { exact: true }).click();
  const upload = cold.getByLabel("Open preset file");
  const status = cold.getByRole("status", { name: "Preset status" });
  await upload.setInputFiles(file);
  await expect(status).toHaveText("Preset loaded for review.");
  await expect(cold.getByLabel("World seed")).toHaveValue("98765");
  await expect(cold.getByLabel("World type")).toHaveValue("terrain");
  const json = cold.getByLabel("World.Generate JSON"),
    rebound = await json.inputValue();
  expect(rebound).not.toContain(oldWorld);
  expect(rebound).toContain('"value":0.00100000000000000001');
  expect(rebound).toContain('"commandId":"player:generate-');
  expect(cold.workers()).toHaveLength(0);
  expect(network.filter((url) => url.includes("/api/director/translate"))).toEqual([]);
  await cold
    .locator("#preset-tools")
    .screenshot({ path: info.outputPath("player-custom-preset.png") });

  // Reject the entire file. Never partially install a seed or abandon the valid draft.
  await upload.setInputFiles({
    ...file,
    buffer: Buffer.from(portable.replace('"intent":{', '"intent":{"world":"other:root",')),
  });
  await expect(status).toContainText("Preset rejected");
  expect(await json.inputValue()).toBe(rebound);
  await upload.setInputFiles(file);
  await expect(status).toHaveText("Preset loaded for review.");
  const again = await json.inputValue();
  expect(/"commandId":"([^"]+)"/u.exec(again)?.[1]).not.toBe(
    /"commandId":"([^"]+)"/u.exec(rebound)?.[1],
  );
  // The primary Generate action must honor the imported draft, even though the coarse
  // form controls do not represent every legal Director expression or decimal.
  await cold.getByRole("button", { name: "Generate world", exact: true }).click();
  const ready = cold.getByRole("status", { name: "World status" });
  await expect(ready).toHaveText("Terrain ready", { timeout: 45000 });
  await expect(ready).toHaveAttribute("data-world-seed", "98765");
  await expect(ready).toHaveAttribute("data-world-id", /"world":"([^"]+)"/u.exec(again)?.[1] ?? "");
});

test("a delayed preset read blocks generation until a newer edit supersedes it", async ({
  page,
}) => {
  await page.goto("/world.html");
  await page.getByText("Custom presets", { exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download custom preset" }).click();
  const bytes = await readDownload(await download);
  // Hold the real File bytes after the user has chosen them. This makes the stale-order
  // check deterministic without depending on file size, filesystem speed or browser timers.
  await page.evaluate(() => {
    File.prototype.arrayBuffer = async function (this: File) {
      document.body.dataset.presetReading = "true";
      await new Promise<void>((resolve) => {
        window.addEventListener(
          "release-preset-read",
          () => {
            resolve();
          },
          { once: true },
        );
      });
      return this.slice().arrayBuffer();
    };
  });
  await page
    .getByLabel("Open preset file")
    .setInputFiles({ name: "held.json", mimeType: "application/json", buffer: bytes });
  await expect(page.locator("body")).toHaveAttribute("data-preset-reading", "true");
  const generate = page.getByRole("button", { name: "Generate world", exact: true });
  await expect(generate).toBeDisabled();
  // Exercise the form submission handler even if the Generate button is disabled.
  const form = page.locator("#world-form");
  await form.evaluate((element: HTMLFormElement) => {
    element.requestSubmit();
  });
  await expect(form).toBeVisible();
  expect(page.workers()).toHaveLength(0);
  const seed = page.getByLabel("World seed");
  await seed.fill("2002");
  await expect(generate).toBeEnabled();
  await page.evaluate(() => {
    window.dispatchEvent(new Event("release-preset-read"));
  });
  // A later explicit export after release must contain the newer seed, and no import status
  // or advanced editor from the retired read may subsequently become visible.
  const again = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download custom preset" }).click();
  expect((await readDownload(await again)).toString("utf8")).toContain('"defaultSeed":"2002"');
  await expect(seed).toHaveValue("2002");
  await expect(page.getByLabel("World.Generate JSON")).toBeDisabled();
  expect(page.workers()).toHaveLength(0);
});
