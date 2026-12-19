import { expect, test } from "@playwright/test";

test("Models replaces only the existing boots and also wears the new pair with shorts", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/models.html?model=characters%2Fhuman");
  const canvas=page.getByLabel("3D model",{exact:true});
  const viewer=page.locator(".model-viewer");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const shirt="wardrobe.ara-male-casual01-shirt";
  const jeans="wardrobe.ara-male-casual01-jeans";
  const shorts="wardrobe.ara-casual02-shorts";
  const starter="wardrobe.ara-shoes01";
  const boots="wardrobe.ara-shoes03";
  const state=(expected:readonly string[])=>
    expect.poll(async()=> (await viewer.getAttribute("data-equipped")??"").split(" ").sort(),
      {timeout:30000}).toEqual([...expected].sort());

  await expect(viewer).toHaveAttribute("data-model","characters/human",{timeout:30000});
  await expect(canvas).toHaveAttribute("data-ready","true",{timeout:30000});
  await state([shirt,jeans,starter]);
  await button("Outfit").click();
  const choices=page.getByLabel("Wearable or outfit");
  await choices.selectOption({label:"Ara · lug-sole lace-up boots · Original Ara"});
  await button("Replace & equip").click();
  await state([shirt,jeans,boots]);
  await choices.selectOption({label:"Ara · tailored shorts · Original Ara"});
  await button("Replace & equip").click();
  await state([shirt,shorts,boots]);
  await canvas.screenshot({path:info.outputPath("ara-lug-boots-models.png")});
  await choices.selectOption({label:"Ara · lace-up ankle boots · Original Ara"});
  await button("Replace & equip").click();
  await state([shirt,shorts,starter]);
  await choices.selectOption({label:"Ara · lug-sole lace-up boots · Original Ara"});
  await button("Replace & equip").click();
  await state([shirt,shorts,boots]);
  await button("Remove Ara · lug-sole lace-up boots").click();
  await state([shirt,shorts]);
});
