"""Build disjoint, source-derived elevation/depth bands from cached PacIOOS grids.
Requires numpy, shapely and contourpy. No new elevation source or interpolation claim.
"""
import json
from pathlib import Path
import numpy as np
import contourpy
from shapely.geometry import Polygon, box, mapping
from shapely.ops import unary_union
ROOT=Path(__file__).resolve().parent.parent

def polygons(g):
    if g.is_empty: return []
    if g.geom_type=='Polygon': return [g]
    return [p for child in getattr(g,'geoms',[]) for p in polygons(child)]

for island in ['maui','oahu','kauai','hawaii','molokai','lanai','niihau','kahoolawe']:
    target=ROOT/f'prints/data/{island}.json'
    data=json.loads(target.read_text())
    grid=ROOT/('output/print-studio/hawaii-source/maui-elevation.csv' if island=='maui' else f'output/print-studio/island-source/{island}-elevation-expanded.csv')
    a=np.genfromtxt(grid,delimiter=',',skip_header=2)
    xs=np.unique(a[:,1]);ys=np.unique(a[:,0]);z=np.ma.masked_invalid(a[:,2].reshape(len(ys),len(xs)))
    gen=contourpy.contour_generator(x=xs,y=ys,z=z,fill_type='OuterOffset')
    land=unary_union([Polygon(rings[0],rings[1:]).buffer(0) for rings in data['landPolygons']])
    water=box(float(xs.min()),float(ys.min()),float(xs.max()),float(ys.max())).difference(land)
    bands=[]
    for kind,levels,clip in [('land',[0,250,750,1500,3000,6000],land),('ocean',[0,100,500,1500,3000,12000],water)]:
        for index,(low,high) in enumerate(zip(levels,levels[1:])):
            points,offsets=gen.filled(low if kind=='land' else -high,high if kind=='land' else -low)
            parts=[]
            for pts,off in zip(points,offsets):
                rings=[pts[off[i]:off[i+1]] for i in range(len(off)-1)]
                geom=Polygon(rings[0],rings[1:]).buffer(0).intersection(clip).simplify(.00016,preserve_topology=True)
                for poly in polygons(geom):
                    if poly.area<.0000001: continue
                    parts.append([[[round(x,6),round(y,6)] for x,y in ring] for ring in mapping(poly)['coordinates']])
            bands.append({'kind':kind,'index':index,'min':low,'max':high,'polygons':parts})
    data['reliefBands']=bands
    data['reliefSource']={'source':'UH HMRG / PacIOOS cached bathymetry/topography','units':'m','method':'disjoint filled contour bands clipped to existing shoreline','grid':grid.name}
    target.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
    print(island,sum(len(b['polygons']) for b in bands),'relief polygons',flush=True)
