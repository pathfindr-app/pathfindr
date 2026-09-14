"""Source-derived hillshade, reprojected to the print's Mercator map grid.
Requires NumPy and the cached AWS Skadi tiles in output/ibiza/source.
"""
from pathlib import Path
import gzip,json
import numpy as np
ROOT=Path(__file__).resolve().parent.parent
SRC=ROOT/'output/ibiza/source'
bounds=[1.18,38.82,1.65,39.14]
w,h=1800,1580
x=np.linspace(bounds[0],bounds[2],w)
merc=lambda lat:np.log(np.tan(np.pi/4+np.radians(lat)/2))
y=np.degrees(2*np.arctan(np.exp(np.linspace(merc(bounds[3]),merc(bounds[1]),h)))-np.pi/2)
z=np.zeros((h,w))
for lat in (38,39):
 raw=np.frombuffer(gzip.decompress((SRC/f'N{lat}E001.hgt.gz').read_bytes()),dtype='>i2');n=int(np.sqrt(raw.size));raw=raw.reshape(n,n)
 rows=np.where((y>=lat)&(y<=lat+1))[0]
 u=(x-1)*(n-1);v=(lat+1-y[rows])*(n-1)
 xi=np.clip(u.astype(int),0,n-2);yi=np.clip(v.astype(int),0,n-2)
 fx=u-xi;fy=v-yi
 top=raw[yi[:,None],xi]*(1-fx)+raw[yi[:,None],xi+1]*fx
 bot=raw[yi[:,None]+1,xi]*(1-fx)+raw[yi[:,None]+1,xi+1]*fx
 z[rows]=top*(1-fy[:,None])+bot*fy[:,None]
z=np.maximum(z,0)
# Grid spacing in ground meters at the center of the small island extent.
lat=np.mean(bounds[1::2]);dx=6371000*np.cos(np.radians(lat))*np.radians(bounds[2]-bounds[0])/(w-1)
dy=6371000*np.cos(np.radians(lat))*(merc(bounds[3])-merc(bounds[1]))/(h-1)
south,east=np.gradient(z,dy,dx);north=-south
# Northwest illumination, 45 degree solar altitude; modest 1.7× vertical exaggeration.
east*=1.7;north*=1.7
norm=np.sqrt(1+east*east+north*north)
light=(-east*(-.5)-north*.5+np.sqrt(.5))/norm
flat=np.sqrt(.5)
shade=np.clip((flat-light)/flat*.82+np.hypot(east,north)*.065,0,.64)
rgba=np.zeros((h,w,4),dtype=np.uint8);rgba[:,:,:3]=[79,72,48];rgba[:,:,3]=(shade*255).astype(np.uint8)
rgba.tofile(SRC/'hillshade.rgba')
(SRC/'hillshade.json').write_text(json.dumps(dict(width=w,height=h,bounds=bounds,azimuth=315,altitude=45,verticalExaggeration=1.7)))
print('Hillshade:',w,h,'alpha maximum',rgba[:,:,3].max())

# Encode the measured RGBA field; no illustration or invented terrain is drawn.
import subprocess
subprocess.run(['node','-e',"const sharp=require('sharp'),fs=require('fs'),m=require('./output/ibiza/source/hillshade.json');sharp(fs.readFileSync('output/ibiza/source/hillshade.rgba'),{raw:{width:m.width,height:m.height,channels:4}}).png().toFile('prints/assets/editions/ibiza-hillshade.png').catch(e=>{console.error(e);process.exitCode=1});"],cwd=ROOT,check=True)
