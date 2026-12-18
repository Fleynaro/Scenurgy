"""Compile the existing Kondratovo archive inventory into independent 96 m gameplay cells.

Authoritative source sheets stay unchanged, in cm ENU. Gameplay keys xI-zJ use floor(E/96), floor(N/96).
A complete building has one center-of-whole-bounds owner; cross-boundary walls are not cut. Ground uses
identical integer intersections at all shared borders. Everything here is derived from sanitized inventory:
no photographs, precise sensitive access records, source downloads, or web requests.
Requires Shapely >= 2.1 as an offline compiler dependency, not in the engine.
"""
from __future__ import annotations

import argparse
from collections import defaultdict
from fractions import Fraction
from hashlib import sha256
import json
from pathlib import Path

import shapely
from shapely.geometry import LineString, Polygon, box

ROOT = Path(__file__).resolve().parents[1]
DESTINATION = Path(__file__).resolve().parent
CELL = 9_600
DETAIL_PAD = 200


def geometry_parts(geometry, kind):
    if geometry.is_empty:
        return
    if geometry.geom_type == kind:
        yield geometry
    elif hasattr(geometry, "geoms"):
        for part in geometry.geoms:
            yield from geometry_parts(part, kind)


def decode_shape(shape):
    polygon = Polygon(shape["rings"][0], shape["rings"][1:])
    return polygon if polygon.is_valid else shapely.make_valid(polygon)


def decode_line(points):
    return LineString(points)


def encode_shape(polygon):
    # Constrained geometry on quantized boundaries, never a fan across a courtyard or a hole.
    rings = []
    for r in (polygon.exterior, *polygon.interiors):
        pts = []
        for x, z in list(r.coords)[:-1]:
            v = [round(x), round(z)]
            if not pts or pts[-1] != v:
                pts.append(v)
        if pts and pts[0] == pts[-1]:
            pts.pop()
        if len(set(map(tuple, pts))) >= 3:
            rings.append(pts)
        elif not rings:
            return []
    quantized = Polygon(rings[0], rings[1:])
    if not quantized.is_valid:
        valid = shapely.make_valid(quantized)
        return [item for p in geometry_parts(valid, "Polygon") for item in encode_shape(p)]
    if quantized.area < 1:
        return []
    points = [p for ring in rings for p in ring]
    ix = {tuple(v): i for i, v in enumerate(points)}
    extra = []
    roof = []
    for tri in geometry_parts(shapely.constrained_delaunay_triangles(quantized), "Polygon"):
        ids = []
        for x, z in list(tri.exterior.coords)[:3]:
            pt = (round(x), round(z))
            if pt not in ix:
                ix[pt] = len(points) + len(extra)
                extra.append(list(pt))
            ids.append(ix[pt])
        if len(set(ids)) == 3:
            roof.extend(ids)
    return [{"rings": rings, "roof": roof, **({"extra": extra} if extra else {})}] if roof else []


def key_at(e, n):
    return int(e // CELL), int(n // CELL)


def cell_id(cell):
    return f"x{cell[0]}-z{cell[1]}"


def grid_box(cell):
    e, n = cell
    return e*CELL, n*CELL, (e+1)*CELL, (n+1)*CELL


def grid_over(bounds):
    lo_x, lo_z = key_at(*bounds[:2])
    hi_x, hi_z = key_at(*bounds[2:])
    for x in range(lo_x, hi_x+1):
        for z in range(lo_z, hi_z+1):
            yield x,z


def split_line(line):
    # Work on exact ratios so an ENU seam intersection is literally the same integer point on
    # both sides, even when a line crosses two axes at once. A line on a grid edge gets one owner
    # (the east/north cell), not two coincident ribbons. Never reverse original vertex ordering.
    active = None
    fragment = []
    for a,b in zip(line,line[1:]):
        delta = [b[k]-a[k] for k in range(2)]
        if delta == [0,0]:
            continue
        params = {Fraction(0),Fraction(1)}
        for k in range(2):
            lo,hi = sorted([a[k],b[k]])
            for g in range(lo//CELL+1,(hi-1)//CELL+1):
                params.add(Fraction(g*CELL-a[k],delta[k]))
        cuts = sorted(params)
        for t,u in zip(cuts,cuts[1:]):
            m = (t+u)/2
            cell = key_at(*(a[k]+m*delta[k] for k in range(2)))
            p,q = ([round(a[k]+v*delta[k]) for k in range(2)] for v in (t,u))
            if p == q:
                continue
            if cell != active or (fragment and fragment[-1] != p):
                if len(fragment)>1:
                    yield active, fragment
                active, fragment = cell,[p]
            fragment.append(q)
    if len(fragment)>1:
        yield active, fragment


def overview_tile(tile):
    buildings = []
    for group in tile["buildings"]:
        parts = []
        for p in group["parts"]:
            polys = []
            for shape in p["polys"]:
                for poly in geometry_parts(decode_shape(shape), "Polygon"):
                    if poly.area >= 135_000:
                        polys.extend(encode_shape(poly.simplify(140, preserve_topology=True)))
            if polys:
                parts.append({**p,"polys":polys})
        if parts:
            buildings.append({**group,"parts":parts})
    streets = []
    for f in tile["streets"]:
        if f["kind"] == "green":
            polys = []
            for shape in f.get("polys",[]):
                for poly in geometry_parts(decode_shape(shape), "Polygon"):
                    if poly.area >= 3_000_000:
                        polys.extend(encode_shape(poly.simplify(260,preserve_topology=True)))
            if polys:
                streets.append({**f,"polys":polys})
        elif f["kind"] == "road":
            lines=[]
            for line in f.get("lines", []):
                if len(line) < 2:
                    continue
                geom = decode_line(line)
                if geom.length >= 600:
                    lines.append([[round(x),round(z)] for x,z in geom.simplify(130).coords])
            if lines:
                streets.append({**f,"lines":lines})
    return {**tile,"buildings":buildings,"streets":streets,"sourceCount":len(buildings)+len(streets)}


def load_inventory(root):
    manifest = json.loads((root/"area"/"manifest.json").read_text(encoding="utf-8"))
    if manifest["frame"] != "perm-kondratovo-enu-v1" or manifest["unitsPerMetre"] != 100:
        raise ValueError("Expected the authoritatively clipped Kondratovo ENU cm inventories.")
    tiles, sources = [],[]
    for source in sorted(manifest["tiles"],key=lambda x:x["key"]):
        if not source["available"]:
            continue
        p=root/"chunks"/source["key"].replace("/","-")/"archive-inventory.json"
        raw=p.read_bytes().replace(b"\r\n", b"\n")
        digest=sha256(raw).hexdigest()
        if digest!=source["receiptSha256"]:
            raise ValueError(f"Inventory {p.name} disagrees with its receipt for {source['key']}.")
        tile=json.loads(raw)
        if source["key"]!=tile["key"] or tile["available"]!=source["available"]:
            raise ValueError("Wrong area inventory")
        tiles.append(tile)
        sources.append({"key":tile["key"],"sha256":digest})
    return tiles,sources


def encode(tiles):
    homes = {}
    data = defaultdict(dict)
    bounds = {}
    # Geometry bounds of the original source footprint, not the game or source tile.
    def add_bounds(cell, content, pad=0):
        core=grid_box(cell)
        old=bounds.setdefault(cell,list(core))
        for k in range(2):
            old[k]=min(old[k],content[k]-pad)
            old[k+2]=max(old[k+2],content[k+2]+pad)

    def tile_at(cell,tile):
        return data[cell].setdefault(tile["key"],{"key":tile["key"],"available":True,"sourceCount":0,"buildings":[],"streets":[]})

    expected_surfaces=set()
    emitted_surfaces=set()
    line_loss=0.0
    clipped_turns=0
    area_loss=0.0
    for tile in tiles:
        for g in tile["buildings"]:
            pts=[p for part in g["parts"] for shape in part["polys"] for ring in shape["rings"] for p in ring]
            if not pts or g["id"] in homes:
                raise ValueError(f"Missing footprint or multiple source owners for {g['id']}")
            e,n=zip(*pts)
            rect=(min(e),min(n),max(e),max(n))
            cell=key_at(Fraction(rect[0]+rect[2],2),Fraction(rect[1]+rect[3],2))
            homes[g["id"]]=cell
            tile_at(cell,tile)["buildings"].append(g)
            add_bounds(cell,rect,DETAIL_PAD)
        for feature in tile["streets"]:
            f=tile["key"],feature["id"],feature["kind"],feature["ref"]
            expected_surfaces.add(f)
            payload={k:v for k,v in feature.items() if k not in ("lines","polys","joins")}
            owned={}
            def stream(cell):
                emitted_surfaces.add(f)
                if cell not in owned:
                    owned[cell]=dict(payload)
                    tile_at(cell,tile)["streets"].append(owned[cell])
                return owned[cell]
            for line in feature.get("lines",[]):
                if len(line)<2:
                    continue
                all_parts=list(split_line(line))
                before=decode_line(line).length
                after=sum(decode_line(part).length for _,part in all_parts)
                line_loss+=abs(before-after)
                for cell, part in all_parts:
                    # Roads extrude outside their centerlines by up to six metres.
                    pad={"road":605,"walk":81,"crossing":13}.get(feature["kind"],0)
                    add_bounds(cell,decode_line(part).bounds,pad)
                    stream(cell).setdefault("lines",[]).append(part)
                for a,p,b in zip(line,line[1:],line[2:]):
                    if a==p or p==b or (p[0]%CELL and p[1]%CELL):continue
                    cut_a=key_at(*(Fraction(k*1_048_575+j,1_048_576) for j,k in zip(a,p)))
                    cut_b=key_at(*(Fraction(k*1_048_575+j,1_048_576) for j,k in zip(b,p)))
                    # Report exact-seam source bends so changes in future data cannot silently
                    # turn a filtered join into a gap in the existing line ribbon renderer.
                    if cut_a!=cut_b and (p[0]-a[0])*(b[1]-p[1])!=(p[1]-a[1])*(b[0]-p[0]):
                        clipped_turns+=1
                        cell=key_at(*p)
                        pad={"road":605,"walk":81,"crossing":13}.get(feature["kind"],0)
                        add_bounds(cell,[*p,*p],pad)
                        stream(cell).setdefault("joins",[]).append([a,p,b])
            for shape in feature.get("polys",[]):
                g=decode_shape(shape)
                rounded_area=0.0
                for cell in grid_over(g.bounds):
                    intersection=g.intersection(box(*grid_box(cell)))
                    for poly in geometry_parts(intersection,"Polygon"):
                        for p in encode_shape(poly):
                            rounded_area+=decode_shape(p).area
                            add_bounds(cell,poly.bounds)
                            stream(cell).setdefault("polys",[]).append(p)
                area_loss+=abs(g.area-rounded_area)
    if emitted_surfaces!=expected_surfaces:
        raise ValueError(f"Lost source features: {sorted(expected_surfaces-emitted_surfaces)}")
    cells={}
    manifest=[]
    for cell in sorted(data):
        members=sorted(data[cell].values(),key=lambda t:t["key"])
        owners=sorted(g["id"] for t in members for g in t["buildings"])
        if any(homes[id]!=cell for id in owners):
            raise AssertionError("Inconsistent whole-house cell")
        for t in members:
            t["buildings"].sort(key=lambda g:g["id"])
            t["streets"].sort(key=lambda f:(f["kind"],f["id"],f["ref"]))
            t["sourceCount"]=len(t["buildings"])+len(t["streets"])
        id=cell_id(cell)
        cells[id]={"tiles":members,"homes":owners}
        manifest.append({"id":id,"box":[round(x/100,2) for x in bounds[cell]],"owners":owners})
    overview=list(map(overview_tile,tiles))
    report={"sourceBuildings":len(homes),"sourceSurfaces":len(expected_surfaces),"gameCells":len(cells),"overviewBuildingGroups":sum(len(t["buildings"]) for t in overview),"overviewSurfaces":sum(len(t["streets"]) for t in overview),"splitLineQuantizationDriftM":round(line_loss/100,3),"splitPolygonQuantizationDriftM2":round(area_loss/10000,3),"exactBoundaryTurns":clipped_turns}
    return manifest,cells,overview,report


def scene_box(tiles):
    # A bounded support board below source geometry, not a synthesized lot. Use
    # source vertices instead of the zero-padded cells from the streaming index.
    limits=[float("inf"),float("inf"),float("-inf"),float("-inf")]
    def add(r,pad=0):
        for e,n in r:
            limits[0]=min(limits[0],e-pad)
            limits[1]=min(limits[1],n-pad)
            limits[2]=max(limits[2],e+pad)
            limits[3]=max(limits[3],n+pad)
    for t in tiles:
        for g in t["buildings"]:
            for p in g["parts"]:
                for shape in p["polys"]:
                    for r in shape["rings"]:
                        add(r)
        for f in t["streets"]:
            for p in f.get("polys",[]):
                for r in p["rings"]:
                    add(r)
            widths={"1":600,"2":600,"3":465,"4":465,"5":370,"6":370,"7":325}
            line_pad=widths.get(f["cls"],210) if f["kind"]=="road" else 80 if f["kind"]=="walk" else 12
            for line in f.get("lines",[]):
                add(line,line_pad)
    return [round(v/100,2) for v in limits]


def as_bytes(data):
    return (json.dumps(data,ensure_ascii=False,separators=(",",":"),allow_nan=False)+"\n").encode("utf-8")


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root",type=Path,default=ROOT)
    parser.add_argument("--destination",type=Path,default=DESTINATION)
    parser.add_argument("--check",action="store_true",help="Verify existing files without rebuilding")
    options=parser.parse_args()
    dest=options.destination.resolve()
    tiles,sources=load_inventory(options.root.resolve())
    manifest,cells,overview,report=encode(tiles)
    files={f"cells/{name}.json":as_bytes(obj) for name,obj in cells.items()}
    files["manifest.json"]=as_bytes(manifest)
    files["overview.json"]=as_bytes(overview)
    report={**report,"sourceBytes":sum(len(as_bytes(t)) for t in tiles),"manifestBytes":len(files["manifest.json"]),"overviewBytes":len(files["overview.json"]),"completeDetailPayloadBytes":sum(len(files[f"cells/{name}.json"]) for name in cells),"largestCellBytes":max(len(files[f"cells/{name}.json"]) for name in cells),"gridMetres":CELL//100,"frame":"east/up/north until Babylon conversion","sceneBox":scene_box(tiles),"sourceReceipts":sources}
    files["receipt.json"]=as_bytes(report)
    if (dest/"cells").exists():
        extra={str(p.relative_to(dest)).replace("\\","/") for p in (dest/"cells").glob("*.json")}-files.keys()
        if extra:
            raise ValueError("Extra generated cells from a different version: "+", ".join(sorted(extra)))
    for relative,content in files.items():
        p=dest/relative
        if p.is_file() and p.read_bytes().replace(b"\r\n",b"\n")==content:
            continue
        if options.check:
            raise ValueError("Stale cell data: "+relative)
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_bytes(content)
    print(json.dumps(report,ensure_ascii=False))


if __name__=="__main__":
    main()
