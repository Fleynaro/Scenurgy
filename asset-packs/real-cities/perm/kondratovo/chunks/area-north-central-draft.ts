import {owner as g105867818} from "./15-21490-9902/north-central-draft/105867818";
import {owner as g105870552} from "./15-21490-9902/north-central-draft/105870552";
import {owner as g1580456504} from "./15-21490-9902/north-central-draft/1580456504";
import {owner as g1580616074} from "./15-21490-9902/north-central-draft/1580616074";
import {owner as g1580616954} from "./15-21490-9902/north-central-draft/1580616954";
import {owner as g1962756978} from "./15-21490-9902/north-central-draft/1962756978";
import {owner as g3904506790} from "./15-21490-9902/north-central-draft/3904506790";
import {owner as g4178825723} from "./15-21490-9902/north-central-draft/4178825723";
import {owner as g4346227766} from "./15-21490-9902/north-central-draft/4346227766";
import {owner as g57228724} from "./15-21490-9902/north-central-draft/57228724";
import {owner as g6992508280} from "./15-21490-9902/north-central-draft/6992508280";
import {owner as g772956005} from "./15-21490-9902/north-central-draft/772956005";
import type {Survey} from "../../../construction/observed-model";
export const northCentralDraftIds=["105867818","105870552","1580456504","1580616074","1580616954","1962756978","3904506790","4178825723","4346227766","57228724","6992508280","772956005"] as const;
export const northCentralDraftByGroup={"105867818":g105867818,"105870552":g105870552,"1580456504":g1580456504,"1580616074":g1580616074,"1580616954":g1580616954,"1962756978":g1962756978,"3904506790":g3904506790,"4178825723":g4178825723,"4346227766":g4346227766,"57228724":g57228724,"6992508280":g6992508280,"772956005":g772956005} as const;
export const northCentralDraftCards=northCentralDraftIds.map(id=>northCentralDraftByGroup[id].card);
export function drawNorthCentralDraft(draw:Survey,mode:"panorama"|"archive"="panorama"){return northCentralDraftIds.map(id=>northCentralDraftByGroup[id].place(draw,mode));}
