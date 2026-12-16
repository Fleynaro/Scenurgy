import { checkedGalleryValues, type GalleryField, type GalleryValues } from "@scenurgy/asset-sdk";
import { eta2Anakin, type Eta2Controls } from "../parameters";
import { defaults, type Refinement } from "../refit/controls";
import { astromechDefaults, type AstromechControls } from "../../../shared/astromech-well";

export type ExactSettings = Eta2Controls & Refinement & AstromechControls &
 { readonly lod:"near"|"mid"|"far" };

/** Authored hero defaults, deliberately kept separate from the v1 / flight recipe. */
export const exactDefaults: ExactSettings = {
 ...eta2Anakin,...defaults,...astromechDefaults,
 cover:false,collar:true,portSocket:false,gear:false,domeTurn:51,lod:"near",
 paintColor:0xbb922b,bodyColor:0x605e5d,frameColor:0x63615e,foilColor:0xbc942e,
 seatColor:0x303336,insertColor:0x45494e,lensColor:0x324451,opacity:38,wear:64,polish:34,
};

/**
 * @param fields - Same signed Gallery fields used by the existing recipe.
 * @param requested - A sparse edit to the frozen default values.
 * @returns Complete bounded controls. Source geometry doesn't accept a URL or raw recipe.
 */
export function exactSettings(fields:readonly GalleryField[],requested:GalleryValues):ExactSettings {
 const all={...exactDefaults,...requested};
 checkedGalleryValues({fields},all);
 // Both maps are constrained by the complete old Gallery field table and exact defaults.
 return all as ExactSettings;
}

