import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
export const hammerDesign=starKey("hammerhead-corvette-v1");
export const hammerProvider=starKey("hammerheadCorvette");
const labels={spar:"Axial cargo hold",bow:"Command hull",keel:"Vertical bow jaw",bridge:"Bridge",window:"Viewport",stern:"Engineering housing",panel:"Access panel",drive:"Drive bell",rim:"Engine lip",exhaust:"Emitter",mast:"Communications aerial",rib:"Spar rib",conduit:"Pipe"} as const;
export type Role=keyof typeof labels;
export const substances={enamel:"alloy",structure:"alloy",stripe:"alloy",conduit:"alloy",dark:"alloy",glow:"lens"} as const;
export type Finish=keyof typeof substances;
/** @param x - Logical occurrence. @returns Qualified feature type. */
export const kind=(x:Role)=>starKey("hammer."+x);
/** @param x - Intrinsic finish. @returns Qualified appearance. */
export const paint=(x:Finish)=>starKey("hammer-coat."+x);
const settings=[starKey("galaxy")],type=starKey("Corvette");
export const hammerSymbols:readonly SymbolDefinition[]=[
  {id:hammerDesign,kind:"design",label:"Hammerhead Corvette",aliases:["Hammerhead","Sphyrna"],design:{type,edition:"v1"},settings},
  {id:hammerProvider,kind:"provider",label:"Hammerhead Corvette",outputs:[type],settings},
  ...(Object.keys(labels) as Role[]).map((label):SymbolDefinition=>({id:kind(label),kind:"type",label:"Hammerhead "+labels[label],settings})),
  ...(Object.keys(substances) as Finish[]).map((f):SymbolDefinition=>({id:paint(f),kind:"value",label:"Hammerhead "+f,settings})),
];

