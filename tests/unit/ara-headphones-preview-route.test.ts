import { expect,it } from "vitest";
import characters from "@scenurgy/characters-pack/gallery";
import { discover } from "../../apps/client/gallery/catalog";
import { discoverWardrobe } from "../../apps/client/gallery/wardrobe-registry";
import {
  araShortHairPreviewTag,fittingBody,initialLook,isGarment,piece,readLook,saveLook,
} from "../../apps/client/gallery/wardrobe";
import wardrobe from "../../asset-packs/wardrobe/wearables";

it("uses a real compatible Ara head only for the tagged standalone headphone preview",async()=>{
  const discovered=await discoverWardrobe(discover({
    "./characters/gallery.ts":async()=>({default:characters}),
  }),{
    "./wardrobe/wearables.ts":async()=>({default:wardrobe}),
  });
  const {catalog}=discovered;
  const human=catalog.items.find(c=>c.key==="characters/human");
  const headset=catalog.items.filter(isGarment).find(c=>c.wearable.id==="wardrobe.ara-headphones");
  const ordinary=catalog.items.filter(isGarment).find(c=>c.wearable.id==="wardrobe.ara-male-casual01-shirt");
  if(!human||!headset||!ordinary)throw Error("Missing real installed Ara models");
  expect(headset.tags).toContain(araShortHairPreviewTag);
  expect(ordinary.tags).not.toContain(araShortHairPreviewTag);
  expect(initialLook(catalog,human).values.hair).toBe("crop");
  expect(initialLook(catalog,ordinary).values.hair).toBe("crop");
  const linked=initialLook(catalog,headset);
  const authored=human.presets.find(p=>p.name==="Pavel");
  expect(authored?.values.hair).toBe("buzz");
  expect(linked.key).toBe(human.key);
  expect(linked.values).toEqual(authored?.values);
  expect(linked.outfit.some(p=>p.provider===headset.wearable.id)).toBe(true);
  const explicit={...initialLook(catalog,human),outfit:[piece(headset)]};
  expect(readLook(catalog,human,saveLook(explicit)).values.hair).toBe("crop");
  const restricted={...human,presets:human.presets.filter(p=>p.values.hair==="crop")};
  expect(fittingBody({items:[restricted,headset],warnings:[]},headset)).toBeUndefined();
  expect(fittingBody({items:[restricted,ordinary],warnings:[]},ordinary)?.key).toBe(human.key);
});