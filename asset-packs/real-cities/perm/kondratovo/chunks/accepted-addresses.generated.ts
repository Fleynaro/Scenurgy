// Generated from accepted-addresses.json. See source/emit-accepted-addresses.mjs; do not edit.
import {shortGreyWing as h0} from "./15-21490-9902/surveyed-houses/short-grey-wing";
import {northFifteenAHip as h1} from "./15-21490-9902/surveyed-houses/north-fifteen-a-hip";
import {eastOrangeStreetBox as h2} from "./15-21491-9902/surveyed-houses/east-orange-street-box";
import {smallRustVolume as h3} from "./15-21490-9902/surveyed-houses/small-rust-volume";
import {smallLogTop as h4} from "./15-21490-9902/surveyed-houses/small-log-top";
import type {Survey} from "../../../construction/observed-model";
export const acceptedAddressIds=["2048267340","3904205980","4137120736","4346531936","6799072834"] as const;
const houses=[h0,h1,h2,h3,h4] as const;
export const acceptedAddressCards=houses.map(h=>h.card);
export function drawAcceptedAddresses(s:Survey,mode:"panorama"|"archive"){for(const h of houses)h.place(s,mode);return houses.length;}
