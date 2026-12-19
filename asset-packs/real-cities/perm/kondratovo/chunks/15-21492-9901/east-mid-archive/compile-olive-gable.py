"""Compile hand-described paint fields to disjoint triangles; no images needed.

Coordinates are facade fractions (u from image left; v down from eave).
Use Shapely >= 2.1: python compile-olive-gable.py [--check]
"""
import json
from pathlib import Path
import sys
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon, box

PANEL = box(0, 0, 1, 1)

# Boundary-clipped, large-scale fields observed on the 21 m blank SW gable.
# No photography is sampled or needed to reconstruct the material.
FIELDS = [
    ("oxide", [(.0,.83),(.07,.82),(.18,.85),(.29,.92),(.42,.93),(.50,.86),(.64,.89),(.73,.88),(.85,.76),(1,.72),(1,1),(0,1)]),
    ("oxide", [(.50,0),(1,0),(1,.126),(.90,.145),(.79,.191),(.65,.142),(.63,.079)]),
    ("orange", [(.064,0),(.193,0),(.26,.061),(.257,.099),(.179,.128),(.094,.101),(.063,.054)]),
    ("orange", [(0,.154),(.107,.145),(.18,.171),(.179,.211),(.104,.244),(0,.218)]),
    ("orange", [(.29,.163),(.413,.126),(.57,.154),(.641,.188),(.644,.25),(.469,.307),(.34,.284),(.261,.224)]),
    ("oxide", [(.322,.15),(.435,.134),(.494,.164),(.491,.213),(.41,.236),(.319,.218),(.291,.183)]),
    ("orange", [(.84,.206),(.926,.19),(1,.203),(1,.272),(.919,.292),(.836,.263)]),
    ("orange", [(.68,.27),(.82,.296),(.953,.345),(.948,.397),(.826,.39),(.721,.402),(.553,.355),(.555,.31)]),
    ("orange", [(.095,.404),(.193,.419),(.229,.456),(.219,.491),(.13,.497),(.075,.46)]),
    ("orange", [(.603,.457),(.719,.422),(.86,.442),(.868,.521),(.741,.568),(.61,.532)]),
    ("orange", [(.971,.402),(1,.399),(1,.572),(.96,.54),(.955,.43)]),
    ("orange", [(.097,.557),(.192,.539),(.283,.578),(.281,.612),(.198,.639),(.109,.617)]),
    ("orange", [(.615,.564),(.721,.576),(.836,.624),(.973,.602),(1,.652),(.892,.679),(.78,.718),(.676,.728),(.528,.688),(.528,.624)]),
    ("oxide", [(.6,.615),(.693,.605),(.791,.631),(.794,.666),(.71,.682),(.618,.653)]),
    ("orange", [(.385,.667),(.476,.679),(.486,.721),(.415,.75),(.338,.733),(.336,.699)]),
    ("orange", [(.187,.805),(.238,.831),(.215,.866),(.149,.866),(.131,.829)]),
    ("orange", [(.355,.762),(.446,.757),(.475,.798),(.447,.841),(.368,.853),(.29,.824),(.29,.783)]),
    ("orange", [(.556,.752),(.628,.779),(.655,.81),(.613,.832),(.541,.827),(.5,.8),(.505,.765)]),
    ("orange", [(.682,.935),(.804,.899),(.884,.927),(.886,1),(.678,1)]),
    ("orange", [(.861,.816),(.969,.78),(1,.801),(1,.844),(.953,.866),(.894,.848)]),
    ("deepOlive", [(.882,.247),(.906,.275),(1,.276),(1,.388),(.933,.369),(.93,.306),(.835,.291),(.805,.272),(.831,.249)]),
    ("deepOlive", [(.458,.376),(.669,.426),(.677,.547),(.471,.601),(.273,.543),(.273,.433)]),
    ("deepOlive", [(.765,.384),(.846,.402),(.862,.445),(.778,.474),(.687,.457),(.68,.418)]),
    ("deepOlive", [(.817,.525),(.926,.544),(.926,.602),(.822,.636),(.699,.605),(.695,.55)]),
    ("deepOlive", [(.075,.606),(.251,.662),(.246,.746),(.079,.804),(0,.78),(0,.634)]),
    ("deepOlive", [(.455,.63),(.499,.644),(.495,.678),(.458,.695),(.397,.679),(.394,.648)]),
    ("deepOlive", [(.95,.665),(1,.653),(1,.742),(.903,.725),(.897,.693)]),
    ("deepOlive", [(.767,.773),(.846,.797),(.848,.832),(.777,.858),(.678,.842),(.678,.795)]),
    ("deepOlive", [(.383,.846),(.510,.879),(.51,.937),(.46,.953),(.46,1),(.235,1),(.235,.947),(.279,.932),(.279,.88)]),
]

def compile_fields():
    remaining = PANEL
    colors = {}
    for color, vertices in reversed(FIELDS):
        taken = remaining.intersection(Polygon(vertices))
        if not taken.is_empty:
            colors.setdefault(color, []).append(taken)
            remaining = remaining.difference(taken)
    colors["olive"] = [remaining]
    out = {}
    for key in ("olive", "oxide", "orange", "deepOlive"):
        out[key] = sorted(
            [round(v, 6) for xz in list(tri.exterior.coords)[:3] for v in xz]
            for part in colors[key] for tri in constrained_delaunay_triangles(part).geoms
            if tri.area > 1e-10
        )
    return out

if __name__ == "__main__":
    path = Path(__file__).with_name("observed-yablokova-olive-gable.generated.json")
    value = json.dumps(compile_fields(), separators=(",", ":"), sort_keys=True) + "\n"
    if "--check" in sys.argv:
        if path.read_text(encoding="utf-8").replace("\r\n", "\n") != value:
            raise SystemExit("Paint field mesh is stale")
    else:
        path.write_text(value, encoding="utf-8")
