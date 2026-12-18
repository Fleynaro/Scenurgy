import type {Survey} from "../../../../construction/observed-model";
import {lowTwo} from "./surveyed-houses/low-two-south";
/** This group replaces a neutral mass only if the viewer exposes a separate
 * explicitly provisional layer. It must not increase the photo-verified total. */
export const southernLowProvisionalIds=["1580484734"] as const;
export const southernLowProvisionalCards=[{...lowTwo.card,name:"Кондратово, малоэтажный дом 2 (частичный вид)"}] as const;
export const drawSouthernLowProvisional=(d:Survey,mode:"archive"|"panorama"="panorama")=>lowTwo.place(d,mode);
