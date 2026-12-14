import { expect, test } from "@playwright/test";

test("a fresh page restores a saved generated chair without repeating World.Generate", async ({
  page,
  context,
}) => {
  // Store the committed logical recipe, not the rendered model or browser globals.
  await page.goto("/probe.html?static=1&inspect=checkpoint&checkpoint=save");
  const writer = page.getByRole("status", { name: "Foundation status" });
  await expect(writer).toHaveText("Checkpoint ready", { timeout: 60_000 });
  const digest = await writer.getAttribute("data-static-checkpoint");
  const recipe = await writer.getAttribute("data-static-recipe");
  if (!digest || !recipe) throw new Error("The real save did not publish its handles");
  expect(digest).toMatch(/^[0-9a-f]{64}$/u);
  const triangles = await writer.getAttribute("data-checkpoint-triangles");
  if (!triangles || Number(triangles) < 1) throw new Error("No real geometry was reconstructed");
  await page.close();

  // A new document in the same origin has no references to the old writer,
  // worker, renderer or transient support proof. It must recover the recipe
  // and original receipt from IndexedDB and materialize in its own timeline.
  const fresh = await context.newPage();
  await fresh.goto("/probe.html?static=1&inspect=checkpoint&checkpoint=" + digest);
  const reader = fresh.getByRole("status", { name: "Foundation status" });
  await expect(reader).toHaveText("Checkpoint ready", { timeout: 60_000 });
  await expect(reader).toHaveAttribute("data-static-recipe", recipe);
  await expect(reader).toHaveAttribute("data-static-revision", "1");
  await expect(reader).toHaveAttribute("data-static-owner", "fixture:chair");
  await expect(reader).toHaveAttribute("data-static-continuation", /^fixture:fork-/u);
  expect(await reader.getAttribute("data-static-contacts")).toBeNull();
  await expect(reader).toHaveAttribute("data-checkpoint-triangles", triangles);

  // Corrupt the stored bytes without changing the trusted handle. A replay
  // path that checks only the key or falls back to generation would go green.
  await fresh.evaluate(
    async (key) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("scenurgy.root-checkpoints", 1);
        request.onerror = () => {
          reject(request.error ?? new Error("Could not open fixture storage"));
        };
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("checkpoints", "readwrite");
          tx.objectStore("checkpoints").put(
            { format: "scenurgy.root-checkpoint.v1", checkpoint: {} },
            key,
          );
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error ?? new Error("Fault injection aborted"));
          };
        };
      }),
    digest,
  );
  await fresh.reload();
  await expect(reader).toHaveText("Foundation failed", { timeout: 45_000 });
  expect(await reader.getAttribute("data-static-owner")).toBeNull();
});
