"""Basic dimensions/black-region guard; tinted compositor defects require visual review."""
from pathlib import Path
from PIL import Image
sizes={'desktop-playing':(1366,900),'desktop-menu':(1366,900),'desktop-search':(1366,900),'drawing-head':(1366,900),'search-pink':(1366,900),'desktop-results':(1366,900),'phone-playing':(390,844),'phone-menu':(390,844),'phone-search':(390,844),'phone-results':(390,844),'phone-small':(320,740),'landscape-menu':(844,390)}
for name,size in sizes.items():
    path=Path('output/interface-unification')/(name+'.png')
    image=Image.open(path).convert('RGB')
    assert image.size==size,(name,image.size,size)
    black=sum(n for n,c in image.getcolors(image.width*image.height) if max(c)<3)/(image.width*image.height)
    assert black<.02,(name,'unexpected black GPU region',black)
    print(name,'unrendered-black fraction',round(black,6))
