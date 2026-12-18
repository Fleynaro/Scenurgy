import type {XZ} from "../../../../construction/observed-model";
export interface CrossingPaint{
 readonly id:string;readonly roadId:string;readonly sourceTiles:readonly string[];
 readonly axis:readonly [XZ,XZ];readonly centre:XZ;readonly width:number;readonly depth:number;
 readonly bands:number;readonly barWidth:number;readonly colour:"clear"|"faded";
 readonly countConfidence:"resolved"|"inferred-spacing";readonly witness:readonly string[];
}