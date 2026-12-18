import type {Ink} from "../../../construction/observed-model";
import {surveyedHouse,type HouseReview,type ReviewedWall,type SurveyedHouse} from "./surveyed-house";
import {field} from "./registered-openings";

/** Ordinary external forms in the public street scene. Never inherit actor,
 * access, or equipment records from an attached building part. */
export function ordinaryExterior(source:SurveyedHouse,label:string,review:HouseReview){
 if(source.doors.length)throw Error("Outside-only record must not contain access points");
 const model=surveyedHouse(source,review);
 return {...model,card:{...model.card,name:"Кондратово, "+label,category:"Пермь / Кондратово / Северный квартал",
   tags:[...model.card.tags,"наружный вид"]}};
}
export function drip(w:ReviewedWall,id:string,ink:Ink,width=.115){
 if(w.length<.4)return;
 if(w.lod==="far")field(w,id,ink,0,w.length,w.h-.21,w.h-.035,.037);
 else w.box(id,"weatheredRoofEdge",ink,w.length/2,w.h-.078,w.length,.111,width);
}
