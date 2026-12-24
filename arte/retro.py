import sys
from PIL import Image
import numpy as np
from scipy import ndimage
def poses(path, n=None):
    """Separa los personajes de una fila por columnas vacías y los ordena de izquierda a derecha."""
    im=Image.open(path).convert('RGBA'); a=np.array(im)[...,3]>60
    lab,k=ndimage.label(ndimage.binary_dilation(a,iterations=6)); out=[]
    for i,s in enumerate(ndimage.find_objects(lab),1):
        if (a[s]&(lab[s]==i)).sum()<a.sum()*0.02: continue
        out.append((s[1].start,s[1].stop,s[0].start,s[0].stop))
    out.sort(); return im,out
def pixelate(im, h, colors=24, pal=None):
    """Reduce a h píxeles de alto, con alfa duro y paleta corta."""
    w=max(1,round(im.width*h/im.height)); a=np.array(im).astype(float); a[...,:3]*=a[...,3:]/255
    s=np.array(Image.fromarray(a.astype('uint8')).resize((w,h),Image.BOX)).astype(float); al=s[...,3]
    rgb=np.clip(s[...,:3]/np.maximum(al[...,None],1)*255,0,255).astype('uint8'); r=Image.fromarray(rgb)
    q=r.quantize(palette=pal,dither=0) if pal else r.quantize(colors,dither=0)
    out=q.convert('RGBA'); out.putalpha(Image.fromarray(((al>120)*255).astype('uint8'))); return out,q
