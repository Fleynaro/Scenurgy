import sourceCell from "../../../stream-data/cells/x3-z1.json";
import {streetCanopy,type StreetCanopyRecipe} from "./street-canopy";

export const orangeCanopy:StreetCanopyRecipe={
 id:"4353383166",title:"Кондратово · оранжевый навес",
 highEasting:-1,fall:.39,rafters:"darkBlue",roof:"shopCharcoal",
 witnesses:["1408436944_648980431_23_1758789100","1408439086_648978668_23_1758789095","1408434898_648982036_23_1759222467"],
 sides:[
  {edge:1,boards:["storeOrange","terra","shutterBuff","storeOrange"],plinth:"terra",screenTop:1.69},
  {edge:2,boards:["terra","storeOrange","storeOrange"],plinth:"darkBlue",screenTop:1.72},
 ],
};
export const house=streetCanopy(sourceCell,orangeCanopy);
