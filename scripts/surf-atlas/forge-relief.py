"""Render an actual, north-up Forge3D relief pass for the atlas proofs."""
from pathlib import Path
import numpy as np
import forge3d as f
from forge3d.terrain_demo import _build_colormap, _build_params
from PIL import Image

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'output/surf-atlas'
# Small, neutral Radiance environment. The directional sun supplies the relief.
hdr=OUT/'sources/neutral.hdr'
hdr.write_bytes(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 4 +X 4\n'+bytes([128,128,128,129])*16)
for name,source,bounds,size,span,zscale in [
 ('hawaii',OUT/'sources/hawaii-elevation.csv',(-160.6,18.7,-154.5,22.7),(2400,1575),640000,3.0),
 ('north-shore',ROOT/'output/print-studio/island-source/oahu-elevation-expanded.csv',(-158.185,21.535,-157.935,21.76),(1800,1740),25900,1.3),
]:
 a=np.genfromtxt(source,delimiter=',',skip_header=2)
 xs=np.unique(a[:,1]);ys=np.unique(a[:,0]);z=a[:,2].reshape(len(ys),len(xs))
 # Source rows ascend south to north; texture rows must ascend top to bottom.
 ix=(xs>=bounds[0])&(xs<=bounds[2]);iy=(ys>=bounds[1])&(ys<=bounds[3])
 z=np.ascontiguousarray(np.flipud(np.nan_to_num(z[iy][:,ix],nan=-5000)),dtype=np.float32)
 np.save(OUT/f'sources/{name}-height.npy',z)
 cm=_build_colormap((-6000,4500),'#b5b5b5,#b5b5b5',interpolate_custom=True)
 params=_build_params(size,1.0,span,1,zscale,1.0,(-6000,4500),cm,
   albedo_mode='colormap',colormap_strength=1,ibl_enabled=True,ibl_intensity=.4,
   light_azimuth_deg=315,light_elevation_deg=38,sun_intensity=2.2,
   camera_mode='screen',pom_enabled=False,cam_theta_deg=0,lambert_contrast=.3)
 session=f.Session(window=False)
 renderer=f.TerrainRenderer(session)
 ibl=f.IBL.from_hdr(str(hdr),intensity=.4);ibl.set_base_resolution(16)
 frame=renderer.render_terrain_pbr_pom(material_set=f.MaterialSet.terrain_default(),env_maps=ibl,params=params,heightmap=z,target=None)
 if hasattr(frame,'to_numpy'):frame=frame.to_numpy()
 pixels=np.asarray(frame)
 Image.fromarray(pixels).save(OUT/f'{name}-forge-relief.png')
 if np.max(np.std(pixels[...,:3].reshape(-1,3),axis=0))<.01:
  raise RuntimeError('Forge3D returned a uniform diagnostic frame. Do not use this output as terrain. Use the independently verified DEM proof renderer.')
 print(name,'Forge3D render saved',flush=True)
