import { expect,test } from "@playwright/test";
test("Models equips original shoes02, changes only trousers, and removes shoes",async({page},info)=>{
  await page.addInitScript({path:"tools/provider-fixtures/no-gamepads.js"});
  await page.goto("/models.html?model=characters%2Fhuman");
  const canvas=page.getByLabel("3D model",{exact:true}),viewer=page.locator(".model-viewer");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const ready=()=>expect(canvas).toHaveAttribute("data-ready","true",{timeout:26000});
  const shirt="wardrobe.ara-male-casual01-shirt",jeans="wardrobe.ara-male-casual01-jeans";
  const shorts="wardrobe.ara-casual02-shorts",starter="wardrobe.ara-shoes01",newPair="wardrobe.ara-shoes02";
  const state=async(expected:readonly string[])=>{
    await expect.poll(async()=> (await viewer.getAttribute("data-equipped")??"").split(" ").sort(),
      {timeout:26000}).toEqual([...expected].sort());
    await ready();
  };
  await expect(viewer).toHaveAttribute("data-model","characters/human",{timeout:26000});
  await state([shirt,jeans,starter]);
  await button("Outfit").click();
  const choices=page.getByLabel("Wearable or outfit");
  await choices.selectOption({label:"Ara · Low-profile wide-sole shoes · Original Ara"});
  await button("Replace & equip").click();
  await state([shirt,jeans,newPair]);
  await choices.selectOption({label:"Ara · tailored shorts · Original Ara"});
  await button("Replace & equip").click();
  await state([shirt,shorts,newPair]);
  await canvas.screenshot({path:info.outputPath("shoes02-models-real.png")});
  await button("Remove Ara · Low-profile wide-sole shoes").click();
  await state([shirt,shorts]);
});
