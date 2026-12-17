import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("discovers exterior-only amusement examples and reimports the surveyed drawing", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/generation.html");
  const examples=page.getByRole("combobox",{name:"Example"});
  const layers=page.getByRole("group",{name:"Map features"});
  const select=(name:string)=>examples.selectOption({label:name});
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  await expect(page.getByRole("application",{name:"Vector drawing board"})).toBeVisible();
  await select("Amusement · Garden fair");
  await layers.getByRole("button",{name:/^fair\b/}).click();
  const pointClass=page.getByLabel("Object class");
  await expect(pointClass).toHaveValue("amusement-court");
  await expect(pointClass).toHaveAttribute("list","eligible-classes");
  await expect(page.locator('datalist#eligible-classes option[value="amusement-court"]')).toHaveCount(1);
  await layers.getByRole("button",{name:/^garden-district\b/}).click();
  await button("+ Require an object").click();
  await expect(page.getByLabel("Object class")).toHaveAttribute("list","eligible-area-classes");
  await expect(page.locator('datalist#eligible-area-classes option[value="amusement-court"]')).toHaveCount(0);

  await select("Amusement · Boardwalk fair");
  const pending=page.waitForEvent("download");
  await button("Export").click();
  const download=await pending;
  const path=await download.path();
  if(!path)throw Error("Editor did not download an admitted vector document");
  const exported=JSON.parse(await readFile(path,"utf8"));
  expect(exported.seed).toBe(717);
  expect(exported.features.find((f:{id:string})=>f.id==="avenue").points).toEqual([{x:5,z:51.265},{x:123,z:51.265}]);
  expect(exported.features.find((f:{id:string})=>f.id==="fair").need).toEqual({
    classId:"amusement-court",yaw:0,params:{radius:19.6,cabins:16,length:8.4,mirror:true},
  });
  await button("Clear").click();
  await page.locator("input[type=file]").setInputFiles(path);
  await expect(page.getByRole("status")).toContainText("Imported 3 features");
  await layers.getByRole("button",{name:/^fair\b/}).click();
  await expect(pointClass).toHaveValue("amusement-court");
  expect(errors).toEqual([]);
});
