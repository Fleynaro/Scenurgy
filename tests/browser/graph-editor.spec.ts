import { expect, test } from "@playwright/test";

test("compose room connections, keep the map active and correct a rejected graph without replacing a preset", async ({
  page,
}, info) => {
  await page.goto("/world.html?type=site");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Start empty").click();
  await page.getByLabel("Goal or object").selectOption("rooms:Interior");
  await page.getByLabel("New object name").fill("venue");
  await button("Add to sketch").click();
  await page.getByText("Object settings", { exact: true }).click();
  await page.getByLabel("Floors", { exact: true }).fill("2");
  await button("Apply object settings").click();
  const dialog = page.getByRole("dialog", { name: "Structured requirements" });
  await button("Edit structured requirements").click();
  await dialog.locator("#requirement-row").selectOption("");
  await dialog.getByLabel("Requirement ID").fill("paths");
  if (!(await dialog.getByLabel("Search operations").isVisible()))
    await dialog.getByText("Find catalog operations", { exact: true }).click();
  await dialog.getByLabel("Search operations").fill("rooms:circulation");
  await button("Search catalog").click();
  await dialog.getByLabel("Catalog operation").selectOption("rooms:circulation");
  await dialog.getByText("Find catalog operations", { exact: true }).click();
  await expect(dialog.getByLabel("Graph name")).toBeVisible();
  await dialog.getByLabel("Argument 1 · entity").selectOption('{"ref":"venue"}');
  await dialog.getByLabel("Graph name").fill("wings");
  await dialog.getByLabel("Node names").fill("entry, hall, loft, study, stacks");
  const links = [
    ["entry", "hall"],
    ["entry", "loft"],
    ["loft", "study"],
    ["loft", "stacks"],
  ] as const;
  for (const [i, [from, to]] of links.entries()) {
    await button("Add edge").click();
    const label = "Edge " + String(i + 1);
    await dialog.getByLabel(label + " from").fill(from);
    await dialog.getByLabel(label + " to").fill(to);
  }
  await dialog.screenshot({ path: info.outputPath("named-graph.png") });
  await button("Apply requirement").click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("grid", { name: "Site grid" })).toBeVisible();
  await page.getByText("Linked requirements (2)", { exact: true }).click();
  await expect(page.locator(".linked-requirements")).toContainText("Shape · wings");
  await page.getByText("Custom presets", { exact: true }).click();
  const downloading = page.waitForEvent("download");
  await button("Download custom preset").click();
  const file = await downloading;
  await page.getByLabel("Open preset file").setInputFiles(await file.path());
  await expect(page.getByRole("status", { name: "Preset status" })).toHaveText(
    "Preset loaded for review.",
  );
  const json = page.getByLabel("World.Generate JSON");
  const before = await json.inputValue();
  const restored: unknown = JSON.parse(before);
  expect(restored).toMatchObject({
    shapes: {
      wings: { kind: "graph", directed: true, edges: links.map(([from, to]) => ({ from, to })) },
    },
    constraints: expect.arrayContaining([
      {
        id: "paths",
        op: "rooms:circulation",
        args: [{ ref: "venue" }, { shape: "wings" }],
        strength: "hard",
      },
    ]),
  });
  await button("Edit structured requirements").click();
  await dialog.locator("#requirement-row").selectOption("paths");
  await button("Edit this graph").click();
  await button("Add edge").click();
  await dialog.getByLabel("Edge 5 from").fill("study");
  await dialog.getByLabel("Edge 5 to").fill("entry");
  await button("Apply requirement").click();
  await expect(dialog.getByRole("status")).toContainText("directed tree");
  expect(await json.inputValue()).toBe(before);
  await button("Remove edge 5").click();
  await button("Apply requirement").click();
  await expect(dialog).toBeHidden();
  expect(page.workers()).toHaveLength(0);
});
