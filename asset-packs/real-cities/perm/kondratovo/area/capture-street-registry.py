"""Index sanitized general-public parking and traffic-control observations. No photos.
Run via python capture-street-registry.py --manifest <area-public-v1.json> [--check].
A POI is NOT a measured parking stall, a mast pose or a head facing direction.
The original surfaces already live in per-source-tile archive-inventory.json.
"""
import argparse
import importlib.util
import json
from collections import defaultdict
from pathlib import Path
from shapely.geometry import Point, Polygon, shape

HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("kondratovo_area_core", HERE/"capture-area.py")
core=importlib.util.module_from_spec(spec)
spec.loader.exec_module(core)

def build(manifest):
    m=json.loads(manifest.read_text(encoding="utf-8-sig"))
    if m.get("frame",{}).get("id")!="perm-kondratovo-enu-v1":raise ValueError("Different local datum")
    boundary=shape(m["outlines"])
    if boundary.geom_type!="Polygon" or not boundary.is_valid:raise ValueError("Invalid selection")
    labels={}; signals={}; lots=defaultdict(list);lot_geom=defaultdict(list); digests={}
    for page in sorted(m["tiles"],key=lambda t:core.tile(t["key"])):
        key=page["key"]; doc=core.local_response(manifest.parent,page["sourcePath"])
        digest=doc.get("source",{}).get("vectorSha256")
        if doc.get("schema")!="maptogame.street-source.v1" or doc["tile"]!=key or digest!=page["vectorSha256"]:raise ValueError("Mismatched sanitized archive")
        digests[key]=digest
        for f in doc["features"]:
            ref=f["source"];layer=ref["layer"];cls=f.get("properties",{}).get("ft_type_name")
            out=labels if layer=="parking_p" and cls=="urban-roadnet-parking-free" else signals if layer=="roadnet_p" and cls=="urban-roadnet-traffic-light" else None
            if out is None or (g:=f.get("geometry",{})).get("type")!="Point":continue
            lon,lat=g["coordinates"][:2]
            if not boundary.covers(Point(lon,lat)):continue
            id=str(ref["id"]); p=[round(v*100) for v in core.enu(lon,lat)]
            rec=out.setdefault(id,{"id":id,"enCm":p,"refs":[]})
            if rec["enCm"]!=p:raise ValueError("Conflicting source anchor "+id)
            rec["refs"].append([key,ref["index"]])
        # Topology was already clipped and hole-aware by capture-area, preserving cross-tile lot ID.
        inv=core.ROOT/"chunks"/key.replace("/","-")/"archive-inventory.json"
        catalog=json.loads(inv.read_text(encoding="utf-8"))
        for f in catalog["streets"]:
            if f["kind"]!="parking":continue
            id=f["id"]
            for poly in f["polys"]:
                outer,*holes=poly["rings"];geom=Polygon(outer,holes)
                if not geom.is_valid or geom.is_empty:raise ValueError("Invalid existing parking surface "+id)
                lot_geom[id].append(geom)
                lots[id].append({"tile":key,"phase":f["ref"],"boundsCm":[int(v) for v in geom.bounds]})
    # Point-in-polygon only. Do not assign a label to the closest lot across an ordinary road.
    for rec in labels.values():
        point=Point(rec["enCm"])
        ids=sorted(id for id,parts in lot_geom.items() if any(p.covers(point) for p in parts))
        if ids:rec["onSurface"]=ids
    return {"schema":"kondratovo.street-evidence.v1","areaId":m["areaId"],"frame":m["frame"]["id"],
            "source":digests,"labels":[labels[k] for k in sorted(labels,key=int)],
            "signals":[signals[k] for k in sorted(signals,key=int)],
            "lots":[{"id":k,"pieces":lots[k]} for k in sorted(lots,key=int)]}
def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument("--manifest",required=True,type=Path);ap.add_argument("--check",action="store_true");o=ap.parse_args()
    res=build(o.manifest.resolve());blob=(core.compact(res)+"\n").encode()
    out=HERE/"parking-regulators.generated.json"
    if o.check:
        if not out.is_file() or out.read_bytes()!=blob:raise SystemExit("Stale public street observation registry")
    else:out.write_bytes(blob)
    print(f"{len(res['labels'])} parking labels, {len(res['lots'])} physical lots ({sum(len(r['pieces']) for r in res['lots'])} polygons), {len(res['signals'])} traffic-signal POIs; zero implied parking slots.")
if __name__=="__main__":main()
