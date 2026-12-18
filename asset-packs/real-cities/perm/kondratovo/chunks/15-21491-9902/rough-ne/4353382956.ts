import sourceCell from "../../../stream-data/cells/x3-z1.json";
import {streetCanopy,type StreetCanopyRecipe} from "./street-canopy";

export const greenCanopy:StreetCanopyRecipe={
 id:"4353382956",title:"Кондратово · зелёно-жёлтый навес",
 highEasting:1,fall:.32,rafters:"darkBlue",roof:"fadedZincRoof",
 witnesses:["1408439086_648978668_23_1758789095","1408436944_648980431_23_1758789100","1408441198_648976635_23_1758789091"],
 sides:[
  {edge:2,boards:["mustardPanel","faceGreen","mustardPanel","mustardPanel"],plinth:"storefrontGreen",screenTop:1.75},
  {edge:3,boards:["mustardPanel","mustardPanel","mustardPanel"],plinth:"storefrontGreen",screenTop:1.77},
 ],
};
export const house=streetCanopy(sourceCell,greenCanopy);
