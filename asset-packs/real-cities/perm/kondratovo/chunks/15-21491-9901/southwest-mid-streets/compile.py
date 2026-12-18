"""Compile local HTTP-receipted public lines to seamless game-cell surfaces."""
from __future__ import annotations
import argparse
import importlib.util
import json
import math
import sys
from pathlib import Path
import shapely
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box
from shapely.ops import substring, unary_union, transform

here = Path(__file__).parent
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('archive', here.parents[2] / 'area/capture-area.py')
arc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(arc)


def polygons(value):
    return arc.geoms(value, 'Polygon')


def main():
    args = argparse.ArgumentParser()
    args.add_argument('--check', action='store_true')
    check = args.parse_args().check
    survey = json.loads((here / 'survey.json').read_text(encoding='utf-8'))
    west, south, east, north = survey['boundsWgs84']
    region = transform(arc.enu, Polygon([(west,south),(east,south),(east,north),(west,north)]))
    # The two streets shared with the northern package close at exact
    # perpendicular cap lines. One side of such a cap can project past the
    # division line by <3 m without transferring an outside road axis.
    extended = transform(arc.enu, Polygon([(west,south),(east,south),(east,north+.00005),(west,north+.00005)]))
    old_doc = json.loads((here.parent / 'northeast-expansion/first-public-block.generated.json').read_text(encoding='utf-8'))
    prior_road, prior_walk = [], []
    for value in old_doc['cells'].values():
        prior_road += [Polygon(x) for x in value.get('sideStreet', [])]
        for k in ('northWalk','southWalk'):
            prior_walk.extend(Polygon(x) for x in value.get(k, []))
    prior_road.append(LineString(survey['alreadyRendered']['mainRoad']).buffer(3.25, cap_style='flat', join_style='mitre'))
    road_old = unary_union(prior_road)
    walk_old = unary_union(prior_walk)
    route_parts = {'road':[], 'walk':[]}
    axes = {}
    for route in survey['source']:
        link = survey['handovers'].get(route['id'])
        kind = route['kind']
        parts = []
        meters = 0.
        for points in route['lines']:
            raw = LineString(points)
            if link:
                stop = raw.project(Point(link['stop']))
                # The north cap is a selected point on the source line,
                # not a new curve or a rotation towards an arbitrary edge.
                if abs(points[0][1]-points[-1][1]) < 1:
                    raise ValueError(f'No directed north reach for {route["id"]}')
                if raw.distance(Point(link['stop'])) > .005:
                    raise ValueError(f'Seam cap moved off source axis: {route["id"]}')
                raw = substring(raw, 0, stop) if points[0][1] < points[-1][1] else substring(raw, stop, raw.length)
            for segment in arc.geoms(raw.intersection(extended if link else region), 'LineString'):
                if segment.length < .1:
                    continue
                pts = [[round(x,3), round(z,3)] for x,z in segment.coords]
                parts.append(pts)
                meters += segment.length
                buffered = segment.buffer(route['widthM']/2, cap_style='flat', join_style='mitre', mitre_limit=3)
                if link: buffered = shapely.snap(buffered, MultiPoint(link['cap']), .012)
                # Clip the ordinary width around the source footprint at outer
                # borders, but never slice the coordinated north cap diagonally.
                route_parts[kind].append(buffered.intersection(extended if link else region))
        if parts:
            axes[route['id']]=dict(kind=kind,axisM=round(meters,3),parts=parts)
    road_full=unary_union(route_parts['road'])
    road = road_full.difference(road_old)
    walk = unary_union(route_parts['walk']).difference(road_full.union(road_old).union(walk_old))
    bounds = {}
    cells = {}
    bad = []
    for kind,g in [('road',road),('walk',walk)]:
        x,z,X,Z = g.bounds
        for east_cell in range(math.floor(x/96),math.floor(X/96)+1):
            for north_cell in range(math.floor(z/96), math.floor(Z/96)+1):
                a, b = east_cell*96, north_cell*96
                patch=g.intersection(box(a,b,a+96,b+96))
                triangles=[]
                for p in polygons(patch):
                    if p.area<=.00005:
                        continue
                    for tri in polygons(shapely.constrained_delaunay_triangles(p)):
                        if tri.area<=.000005:
                            continue
                        q=[[round(x,3),round(z,3)] for x,z in list(tri.exterior.coords)[:3]]
                        if len(set(map(tuple,q)))!=3 or Polygon(q).area<=.000002:
                            continue
                        triangles.append(q)
                if not triangles:
                    continue
                k=f'x{east_cell}-z{north_cell}'
                cells.setdefault(k,{})[kind]=triangles
                pts=[t for q in triangles for t in q]
                xx=[p[0] for p in pts]; zz=[p[1] for p in pts]
                lo, ln, hi, hn=bounds.get(k,[math.inf,math.inf,-math.inf,-math.inf])
                bounds[k]=[min(lo,*xx),min(ln,*zz),max(hi,*xx),max(hn,*zz)]
    # Confirm that both mathematically shared cap endpoints survive millimetre
    # quantization. No straight strip ending at the latitude cut can pass.
    available=set(tuple(p) for cell in cells.values() for tri in cell.get('road',[]) for p in tri)
    for id,cap in survey['handovers'].items():
        if not all(tuple(p) in available for p in cap['cap']):
            bad.append(id)
    if bad:
        raise ValueError(f'Missing exact north cap {bad}')
    out = {'bounds':bounds,'cells':cells,'axes':axes, 'roadM2':round(road.area,3),'walkM2':round(walk.area,3)}
    content=json.dumps(out,separators=(',',':'),sort_keys=True)+'\n'
    filename=here/'surfaces.generated.json'
    if check:
        if not filename.exists() or filename.read_text(encoding='utf-8')!=content:
            raise SystemExit('Compiled public surfaces are stale')
    else:
        filename.write_text(content,encoding='utf-8',newline='\n')
    print(len(axes),sum(x['kind']=='walk' for x in axes.values()),len(cells),out['roadM2'],out['walkM2'])


if __name__ == '__main__':
    main()
