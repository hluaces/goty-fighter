"""Convierte las hojas de arte/v3 en los ficheros de game/public/art, en versión hd (doble tamaño) y px (píxel).

Lee v3/<nombre>.webp, con las poses en fila. Escribe art/{hd,px}/<nombre>.webp y src/art.json.
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
HERE=os.path.dirname(os.path.abspath(__file__)); SRC=HERE+'/v3/'; OUT=HERE+'/../game/public/art/'; os.makedirs(OUT+'hd',exist_ok=True); os.makedirs(OUT+'px',exist_ok=True)
meta={'sheets':{},'images':[]}

def load(k): return Image.open(SRC+k+'.webp').convert('RGBA')
def poses(im,n):
    """Las n piezas más grandes, de izquierda a derecha. Los trozos sueltos van con la pieza más cercana."""
    # Dilata la máscara opaca para unir trozos casi pegados y numera cada mancha.
    a=np.array(im)[...,3]>40; lab,k=ndimage.label(ndimage.binary_dilation(a,iterations=3)); size=ndimage.sum(a,lab,range(1,k+1)); ob=ndimage.find_objects(lab)
    if k<n or np.sort(size)[-n]<.05*np.median(np.sort(size)[-n:]): raise SystemExit(f'no hay {n} poses separadas: quizá dos se tocan')
    big=sorted(np.argsort(size)[-n:],key=lambda i:ob[i][1].start); own={i:[i] for i in big}; mid=lambda i:(ob[i][1].start+ob[i][1].stop)/2
    for i in range(k):
        if i not in own and size[i]>30: own[min(big,key=lambda b:max(ob[b][1].start-mid(i),mid(i)-ob[b][1].stop,0))].append(i)
    out=[]
    for b in big:
        m=np.isin(lab,[i+1 for i in own[b]]); p=np.array(im); p[...,3]=np.where(m,p[...,3],0); q=Image.fromarray(p); out.append(q.crop(q.getbbox()))
    return out
def resize(im,w,h):
    """Escala con alfa premultiplicado para no dejar halos en el borde."""
    a=np.array(im).astype(float); a[...,:3]*=a[...,3:]/255; s=np.array(Image.fromarray(a.round().astype('uint8')).resize((max(1,round(w)),max(1,round(h))),Image.LANCZOS)).astype(float)
    s[...,:3]=np.clip(s[...,:3]*255/np.maximum(s[...,3:],1),0,255); return Image.fromarray(s.astype('uint8'))
# Colores fijos para detalles pequeños que la paleta corta perdería (chaqueta, lágrimas, luz del mando, trofeo, pegatinas, corazones).
GOLD=[(255,205,40),(214,150,10)]; TEARS=[(120,215,245)]; LIGHT=[(20,120,255),(110,200,255)]; PINK=[(235,110,160)]; GREEN=[(50,105,40)]; PURPLE=[(110,40,140)]
FIXED={'pochos':GOLD,'envidioso':[(225,30,40),(240,182,130),(205,140,95),(150,75,175)],'b_pc':[(255,205,40),(214,150,10),(215,40,25),(40,80,190),(150,255,20)],'heroe':[(255,196,0),(204,140,0)],'pipera':TEARS,'mando':LIGHT,'director':GREEN,'comercial':PINK,'galan':GOLD+PURPLE,'jefes':GOLD+PINK+GREEN+PURPLE+TEARS}
def save(k,hd,colors):
    hd.save(f'{OUT}hd/{k}.webp',quality=86,method=5)
    # La versión px mide 1/4, tiene paleta limitada y su alfa es todo o nada.
    s=resize(hd,hd.width/4,hd.height/4); al=np.array(s)[...,3]; rgb=s.convert('RGB'); q=rgb.quantize(colors,dither=0)
    if k in FIXED: pal=Image.new('P',(1,1)); pal.putpalette((q.getpalette()[:colors*3]+[v for c in FIXED[k] for v in c]+[0]*768)[:768]); q=rgb.quantize(palette=pal,dither=0)
    q=q.convert('RGBA'); q.putalpha(Image.fromarray(((al>120)*255).astype('uint8')))
    q.save(f'{OUT}px/{k}.webp',lossless=True)
def sheet(k,frames,w,h,ox,oy,colors,cols=8):
    """Cada elemento de `frames` es (imagen, ancla x dentro de la imagen, altura sobre el suelo)."""
    # -(-a//b) es la división redondeada hacia arriba, para contar las filas.
    S=Image.new('RGBA',(w*min(cols,len(frames)),h*-(-len(frames)//cols)))
    for i,(im,ax,up) in enumerate(frames):
        c=Image.new('RGBA',(w,h)); x,y=round(ox-ax),round(oy-im.height-up)
        if x<0 or y<0 or x+im.width>w or y+im.height>h: print('recorte',k,i,(x,y,x+im.width,y+im.height))
        c.paste(im,(x,y)); S.paste(c,(i%cols*w,i//cols*h))
    meta['sheets'][k]=dict(w=w,h=h,n=len(frames),ox=ox,oy=oy); save(k,S,colors)
def feet(im):
    """x del punto medio de los pies, medido en la franja inferior."""
    a=np.array(im)[...,3]>120; x=np.nonzero(a[int(len(a)*.92):].any(0))[0]; return (x[0]+x[-1])/2
# x del centro de masa de los píxeles opacos.
def mass(im): a=np.array(im)[...,3]>120; return float((a.sum(0)*np.arange(a.shape[1])).sum()/a.sum())

# Cada tupla es (hoja, número de poses, referencia, fotogramas en el aire, corrección).
# La referencia es la pose en guardia, que pasa a medir GUARD. None toma la más alta y un nombre usa la guardia de esa hoja.
# La corrección ajusta las hojas donde la cabeza salió de otro tamaño.
# En `h_shoryu` el juego pone la altura y las poses van pegadas al suelo.
GUARD=380; hero=[]
# Ancla x de la patada baja, en fracción del ancho de la pose. La mano apoyada desplazaría el punto medio de los pies.
ANCHOR={('h_agachado',3):.6,('h_agachado',4):.3}
for k,n,ref,air,fix in [('h_reposo',4,0,(),.95),('h_andar',6,None,(),1.06),('h_cadena',6,0,(),1),('h_gancho',6,3,(4,5),1),('h_salto',6,'h_gancho',(1,2),1),('h_orbe',6,0,(),1.02),('h_agachado',6,'h_gancho',(),1),('h_shoryu',6,'h_gancho',(2,3,4),1)]:
    ps=poses(load(k),n); base=poses(load(ref),6)[3].height if isinstance(ref,str) else max(p.height for p in ps) if ref is None else ps[ref].height
    base/=fix
    for i,p in enumerate(ps):
        q=resize(p,p.width*GUARD/base,p.height*GUARD/base); fly=i in air
        hero.append((q,q.width*ANCHOR[k,i] if (k,i) in ANCHOR else mass(q) if fly or k=='h_andar' else feet(q),50 if fly and k!='h_shoryu' else 0))
sheet('heroe',hero,512,528,204,520,40)
for k,n,tall in (('pipero',8,330),('periodista',9,350),('revendedor',8,330),('pipera',8,325),('ofendido',8,340)):
    ps=poses(load(k),n); f=tall/ps[0].height
    sheet(k,[(q:=resize(p,p.width*f,p.height*f),mass(q),40 if i==6 else 0) for i,p in enumerate(ps)],480,440,240,432,32)
# Enemigos especiales, algo más grandes. El lienzo es mayor para que quepan el sello, la caja y el destello.
for k in ('director','comercial','galan','envidioso'):
    ps=poses(load(k),9); f=380/ps[0].height
    sheet(k,[(q:=resize(p,p.width*f,p.height*f),mass(q),40 if i==6 else 0) for i,p in enumerate(ps)],640,600,320,592,32)
# Se ancla por los pies para que el presentador de la gala no baile entre poses.
ps=poses(load('pochos'),9); f=380/ps[0].height; sheet('pochos',[(q:=resize(p,p.width*f,p.height*f),feet(q),0) for p in ps],640,600,320,592,32)
for k in ('b_prensa','b_consola','b_gala','b_pc','b_remake'):
    ps=poses(load(k),4); f=min(540/ps[0].width,690/ps[0].height)
    sheet(k,[(q:=resize(p,p.width*f,p.height*f),q.width/2,0) for p in ps],640,720,320,712,40,4)
ps=poses(load('zoom'),6); sheet('zoom',[(q:=resize(p,920,920),460,0) for p in ps],928,928,464,464+460,40,3)
meta['sheets']['zoom']['oy']=464
# Poses de una hoja de dos filas con `n` por fila, primero las de arriba.
def rows(k,n): im=load(k); half=im.height//2; return [p for y in (0,half) for p in poses(im.crop((0,y,im.width,y+half)),n)]
# Retratos de los luchadores bloqueados, en dos filas de cuatro. Van difuminados en el propio fichero.
faces=rows('caras',4)
def blur(p):
    # Alfa premultiplicado también al difuminar, para que el borde no se oscurezca.
    f=300/max(p.size); c=Image.new('RGBA',(320,320)); q=resize(p,p.width*f,p.height*f); c.paste(q,((320-q.width)//2,320-q.height))
    a=np.array(c).astype(float); a[...,:3]*=a[...,3:]/255; s=np.array(Image.fromarray(a.round().astype('uint8')).filter(ImageFilter.GaussianBlur(11))).astype(float)
    s[...,:3]=np.clip(s[...,:3]*255/np.maximum(s[...,3:],1),0,255); return Image.fromarray(s.astype('uint8'))
sheet('caras',[(blur(p),160,0) for p in faces],320,320,160,320,40,4)
# Director, comercial y galán en la pantalla de victoria. La primera fila son los derrotados y la segunda los victoriosos.
# Los añadidos van al final, primero el derrotado, para no mover índices. `envidioso` ocupa 6 y 7, y `pochos` 8 y 9.
sheet('jefes',[(q:=resize(p,p.width*580/max(p.size),p.height*580/max(p.size)),q.width/2,0) for p in rows('jefes',3)+poses(load('jefes_envidioso'),2)+poses(load('jefes_pochos'),2)],600,600,300,600,40,3)
def img(k,im,colors): meta['images'].append(k); save(k,im,colors)
for k,p in zip(('maletin','fps','sobre','pase','orbe','impacto'),poses(load('objetos'),6)): img(k,resize(p,p.width*176/p.height,176),20)
# La primera pieza de `balas` no se usa.
for k,p in zip(('grito','aviso'),poses(load('balas'),3)[1:]): img(k,resize(p,p.width*176/p.height,176),20)
for k,p in zip(('mando','avion','bandera'),poses(load('varios'),3)): img(k,resize(p,p.width*176/p.height,176),20)
for k,p in zip(('p_dia1','p_pro','p_pobre','p_sanfroilan','p_chusma'),poses(load('recogibles'),5)): img(k,resize(p,p.width*176/p.height,176),24)
for k,h in (*((f'retrato_gana{i}',680) for i in (1,2,3,4)),('goty_mano',680),('retrato_pierde',680),('phil',800),('sasel_ira',1000)): im=load(k); im=im.crop(im.getchannel('A').point(lambda v:255*(v>40)).getbbox()); img(k,resize(im,im.width*h/im.height,h),40)
def cover(im,w,h): f=max(w/im.width,h/im.height); im=im.resize((round(im.width*f),round(im.height*f)),Image.LANCZOS); x,y=(im.width-w)//2,(im.height-h)//2; return im.crop((x,y,x+w,y+h))
for k in ('f_consola','f_gala','f_bonus','f_remake','titulo'): img(k,cover(load(k),1920,1080),56)
# Los ficheros de `mapa` los escribe mapa.py.
meta['images'].append('mapa')
img('f_abella',cover(load('f_abella'),1080,1080),56)
for k,p in zip(('av_remaster','av_remake','av_10','chip'),poses(load('anuncios'),4)): img(k,resize(p,p.width*176/p.height,176),24)
for k,p in zip(('av_premiere','av_anuncio','nota'),poses(load('anuncios_gala'),3)): img(k,resize(p,p.width*176/p.height,176),24)
# Rastro del shoryuken.
im=load('estela'); img('estela',resize(im,im.width*520/im.height,520),20)
json.dump(meta,open(HERE+'/../game/src/art.json','w'),indent=1); open(HERE+'/../game/src/art.json','a').write('\n')
