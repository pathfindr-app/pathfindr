"""Create slope-following engraving strokes from the pinned HMRG elevation grid."""
from pathlib import Path
import json
import numpy as np
from shapely.geometry import shape,Point
from shapely.ops import unary_union
from shapely.prepared import prep
root=Path(__file__).resolve().parents[1];src=root/'output/print-studio/hawaii-source'
a=np.genfromtxt(src/'maui-elevation.csv',delimiter=',',skip_header=2)
y=np.unique(a[:,0]);x=np.unique(a[:,1]);z=a[:,2].reshape(len(y),len(x));gy,gx=np.gradient(z,300,300)
land=unary_union([shape(f['geometry'])for f in json.loads((src/'coastline.geojson').read_text())['features']if f['properties'].get('water')==0])
land=prep(land)
strokes=[]
for j in range(1,len(y)-1,2):
 for i in range(1,len(x)-1,2):
  if not np.isfinite(z[j,i]) or z[j,i]<80:continue
  slope=np.hypot(gx[j,i],gy[j,i])
  if not np.isfinite(slope) or slope<.045 or not land.contains(Point(x[i],y[j])):continue
  length=.0045+min(slope,.8)*.009
  ox=x[i]+(((i*73+j*31)%101)/100-.5)*.0025
  oy=y[j]+(((i*29+j*67)%103)/102-.5)*.0025
  dx=gx[j,i]/slope*length;dy=gy[j,i]/slope*length
  # Slightly varied stroke lengths follow measured downslope, not invented ridges.
  strokes.append({'points':[[round(ox-dx*.4,6),round(oy-dy*.4,6)],[round(ox+dx*.4,6),round(oy+dy*.4,6)]],'weight':round(min(.75,.2+slope),2)})
p=root/'prints/data/maui-relief.json';p.write_text(json.dumps(strokes,separators=(',',':'),allow_nan=False))
p=root/'prints/data/maui.json';d=json.loads(p.read_text());d['hachures']=strokes;p.write_text(json.dumps(d,ensure_ascii=False,separators=(',',':'),allow_nan=False))
print(len(strokes),'slope-following hachures')
