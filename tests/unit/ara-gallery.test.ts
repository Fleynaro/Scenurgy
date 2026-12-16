import { expect, it } from "vitest";
import {checkedGalleryValues} from "@scenurgy/asset-sdk";
import { discover,animationCard,acceptsKey } from "../../apps/client/gallery/catalog";
import { initialLook } from "../../apps/client/gallery/wardrobe";
import { discoverWardrobe,buildPreview } from "../../apps/client/gallery/wardrobe-registry";

it("admits every Ara preset and correctly routes each actual installed generation through Models",async()=>{
  const installed=await discoverWardrobe(discover({
    "../../asset-packs/characters-deprecated/gallery.ts":()=>import("@scenurgy/characters-deprecated-pack/gallery"),
    "../../asset-packs/characters/gallery.ts":()=>import("@scenurgy/characters-pack/gallery"),
  }),{
    "../../asset-packs/characters-deprecated/wearables.ts":()=>import("@scenurgy/characters-deprecated-pack/wearables"),
    "../../asset-packs/wardrobe-deprecated/wearables.ts":()=>import("@scenurgy/wardrobe-deprecated-pack/wearables"),
    "../../asset-packs/wardrobe/wearables.ts":()=>import("@scenurgy/wardrobe-pack/wearables"),
  });
  const {items,warnings}=installed.catalog;
  expect(warnings).toEqual([]);
  expect(animationCard(items)?.key).toBe("characters/human");
  const actors=items.filter(c=>c.pack==="characters");
  expect(actors.map(c=>c.key)).toEqual(["characters/human","characters/species"]);
  expect(actors.map(c=>c.presets.length)).toEqual([15,30]);
  for(const item of items){
    expect(!!item.deprecated).toBe(item.pack.endsWith("-deprecated"));
    for(const preset of item.presets)expect(checkedGalleryValues(item,preset.values)).toEqual(preset.values);
    if(item.wearable){
      const look=initialLook(installed.catalog,item);
      expect(look.key.startsWith("characters-deprecated/")).toBe(!!item.deprecated);
    }
  }
  expect(items.filter(c=>acceptsKey(c,"characters/human")).map(c=>c.key)).toEqual(["characters/human"]);
  const articleIds=["wardrobe.ara-male-casual01-shirt","wardrobe.ara-male-casual01-jeans","wardrobe.ara-shoes01"];
  for(const actor of actors){
    const look=initialLook(installed.catalog,actor);
    expect(look.outfit.map(entry=>entry.provider).sort()).toEqual([...articleIds].sort());
    expect(look.values).not.toHaveProperty("top");
    expect(look.values).not.toHaveProperty("bottom");
    for(const key of ["height","fat","muscle","femininity","african","asian","caucasian","orc","saurian"])
       expect(look.values,key).toHaveProperty(key);
    const model=await buildPreview(installed,look.key,look);
    expect(model.facts?.Equipped).toBe(3);
    expect(model.rig?.channels).toHaveLength(52);
    expect(model.rig?.joints.length).toBeGreaterThanOrEqual(61);
    for(const id of articleIds)expect(model.meshes.some(mesh=>mesh.part.startsWith(id+"/")),id).toBe(true);
  }
},30000);
