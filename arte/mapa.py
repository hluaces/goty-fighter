"""Dibuja el mapa de Lugo de la pantalla de selección, con el aire del mapamundi de Street Fighter 2.

Uso: python3 mapa.py               dibuja con mapa_lugo.json y escribe v3/mapa.webp y game/public/art/{hd,px}/mapa.webp
     python3 mapa.py respuesta.json  rehace antes mapa_lugo.json con una respuesta de Overpass

Datos © OpenStreetMap contributors, licencia ODbL. Consulta para https://overpass-api.de/api/interpreter:

[out:json][timeout:50][bbox:42.985,-7.605,43.035,-7.505];
(way[highway~"^(motorway|trunk|primary|secondary|tertiary)$"];way[waterway=river];way[railway=rail];
way[leisure=park];way[natural=wood];way[landuse=forest];relation[natural=wood];
way[landuse=residential];relation[barrier=city_wall];);
out geom;
"""
import json, math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw
HERE=os.path.dirname(os.path.abspath(__file__)); DATA=HERE+'/mapa_lugo.json'; ART=HERE+'/../game/public/art/'
W,H,CELL=1920,1080,20
# LAT y LON son el centro de la muralla y se dibujan en el píxel CENTER. El panel de luchadores tapa el tercio inferior.
LAT,LON,CENTER,METRES=43.01157,-7.55784,(800,300),3

def project(p): return (CENTER[0]+(p['lon']-LON)*111320*math.cos(math.radians(LAT))/METRES, CENTER[1]-(p['lat']-LAT)*111320/METRES)
def thin(pts,tol):
    """Douglas-Peucker: quita los puntos que se apartan menos de `tol` píxeles de la recta."""
    if len(pts)<3: return pts
    (ax,ay),(bx,by)=pts[0],pts[-1]; n=math.hypot(bx-ax,by-ay)
    dist=[abs((bx-ax)*(ay-y)-(ax-x)*(by-ay))/n if n else math.hypot(x-ax,y-ay) for x,y in pts]
    i=max(range(len(pts)),key=dist.__getitem__)
    return thin(pts[:i+1],tol)[:-1]+thin(pts[i:],tol) if dist[i]>tol else [pts[0],pts[-1]]
def seen(pts): return any(-80<x<W+80 and -80<y<H+80 for x,y in pts)
def hull(pts):
    """Envolvente convexa de los tramos sueltos de la muralla, como [(x, y), ...]."""
    pts=sorted(set(pts)); out=[]
    for seq in (pts,pts[::-1]):
        part=[]
        for p in seq:
            while len(part)>1 and (part[-1][0]-part[-2][0])*(p[1]-part[-2][1])<=(part[-1][1]-part[-2][1])*(p[0]-part[-2][0]): part.pop()
            part.append(p)
        out+=part[:-1]
    return out
def cells(polys,cover):
    """Celdas [columna, fila] de CELL píxeles con al menos `cover` de su superficie dentro de los polígonos."""
    m=Image.new('L',(W,H)); d=ImageDraw.Draw(m)
    for p in polys: d.polygon(p,fill=255)
    a=np.array(m).reshape(H//CELL,CELL,W//CELL,CELL).mean((1,3))/255
    return [[int(x),int(y)] for y,x in np.argwhere(a>=cover)]
def simplify(path):
    """Se queda con formas sueltas en píxeles, sin nombres, identificadores ni edificios."""
    g={k:[] for k in ('muralla','mino','rio','autovia','avenida','calle','tren','parque','bosque','casas')}
    for e in json.load(open(path))['elements']:
        t=e['tags']; road=t.get('highway')
        kind=('muralla' if t.get('barrier')=='city_wall' else 'mino' if t.get('waterway') and 'Miño' in t.get('name','') else 'rio' if t.get('waterway')
            else 'autovia' if road in ('motorway','trunk') else 'avenida' if road in ('primary','secondary') else 'calle' if road=='tertiary' else 'tren' if t.get('railway')
            else 'parque' if t.get('leisure')=='park' else 'bosque' if t.get('natural')=='wood' or t.get('landuse')=='forest' else 'casas' if t.get('landuse')=='residential' else None)
        if not kind: continue
        for line in [e['geometry']] if 'geometry' in e else [m['geometry'] for m in e['members'] if 'geometry' in m]:
            pts=[project(p) for p in line]
            if len(pts)>1 and seen(pts): g[kind].append(pts)
    rnd=lambda ls,tol,size=0: [[[round(x),round(y)] for x,y in thin(l,tol)] for l in ls if max(max(c)-min(c) for c in zip(*l))>=size]
    return {'muralla':rnd([hull([p for l in g['muralla'] for p in l])],2)[0],'parque':[l for l in rnd(g['parque'],3,45) if len(l)>3],
        **{k:rnd(g[k],1.2,4) for k in ('mino','rio','autovia','avenida','calle','tren')},
        'bosque':cells([l for l in g['bosque'] if len(l)>2],.45),'casas':cells([l for l in g['casas'] if len(l)>2],.4)}

if len(sys.argv)>1: json.dump(simplify(sys.argv[1]),open(DATA,'w'),separators=(',',':')); open(DATA,'a').write('\n')
geo=json.load(open(DATA)); rng=random.Random(7)
# Se dibuja al doble y se reduce al final para suavizar los bordes.
S=2; im=Image.new('RGB',(W*S,H*S),'#58a03c'); d=ImageDraw.Draw(im); INK='#16202c'
def sc(pts): return [(x*S,y*S) for x,y in pts]
def stroke(lines,w,color):
    for l in lines:
        d.line(sc(l),fill=color,width=round(w*S),joint='curve')
        for x,y in (l[0],l[-1]): disc(x,y,w/2,color)
def disc(x,y,r,color): d.ellipse([(x-r)*S,(y-r)*S,(x+r)*S,(y+r)*S],fill=color)
def poly(pts,color,ink=2.5): d.polygon(sc(pts),fill=color); d.line(sc(pts+pts[:2]),fill=INK,width=round(ink*S),joint='curve')

# Campos: parches de dos verdes con el borde irregular.
for _ in range(420):
    x,y,r=rng.uniform(0,W),rng.uniform(0,H),rng.uniform(18,60); a=rng.uniform(0,3)
    d.polygon(sc([(x+r*math.cos(a+k*1.57)*rng.uniform(.8,1.3),y+r*.6*math.sin(a+k*1.57)*rng.uniform(.8,1.3)) for k in range(4)]),fill=rng.choice(['#68b445','#4c9136','#78c04c']))
for p in geo['parque']: poly([tuple(q) for q in p],'#8fd65a')
for w,c in ((14,INK),(9,'#3f9fe8')): stroke(geo['rio'],w,c)
for w,c in ((64,INK),(56,'#e9d79a'),(49,'#1f6fd0'),(34,'#3f9fe8')): stroke(geo['mino'],w,c)
# Olas sueltas repartidas a lo largo del río.
for l in geo['mino']:
    for (ax,ay),(bx,by) in zip(l,l[1:]):
        n=math.hypot(bx-ax,by-ay)
        for k in range(int(n//17)):
            t=(k+.5)*17/n; o=rng.uniform(-15,15); x,y=ax+(bx-ax)*t-(by-ay)/n*o,ay+(by-ay)*t+(bx-ax)/n*o
            d.line(sc([(x-8,y+2),(x-4,y-1),(x,y+2),(x+4,y-1),(x+8,y+2)]),fill=rng.choice(['#c8ecff','#7cc4f5']),width=2*S,joint='curve')
stroke(geo['tren'],7,INK)
for l in geo['tren']:
    for (ax,ay),(bx,by) in zip(l,l[1:]):
        n=math.hypot(bx-ax,by-ay)
        for k in range(int(n//14)): t=(k*14+3)/n; u=min(1,t+7/n); d.line(sc([(ax+(bx-ax)*t,ay+(by-ay)*t),(ax+(bx-ax)*u,ay+(by-ay)*u)]),fill='#e8e8e8',width=3*S)
for k,w,c in (('calle',9,'#e6e0cc'),('avenida',12,'#ffd75e'),('autovia',13,'#ff9d3c')): stroke(geo[k],w+5,INK)
for k,w,c in (('calle',9,'#e6e0cc'),('avenida',12,'#ffd75e'),('autovia',13,'#ff9d3c')): stroke(geo[k],w,c)

# Las piezas con altura se guardan como (y del suelo, función) y se pintan de arriba abajo.
busy=Image.new('L',(W,H)); b=ImageDraw.Draw(busy)
for k,w in (('mino',70),('rio',18),('autovia',20),('avenida',20),('calle',16),('tren',14)):
    for l in geo[k]: b.line([tuple(p) for p in l],fill=255,width=w)
wall=[tuple(p) for p in geo['muralla']]; inside=Image.new('L',(W,H)); ImageDraw.Draw(inside).polygon(wall,fill=255)
def free(x,y): return 0<=x<W and 0<=y<H and not busy.getpixel((int(x),int(y)))
things=[]
def house(x,y,w,h,roof,front):
    def draw():
        d.rectangle([(x-w/2-2)*S,(y-h-w*.45-2)*S,(x+w/2+2)*S,(y+2)*S],fill=INK)
        d.rectangle([(x-w/2)*S,(y-h)*S,(x+w/2)*S,y*S],fill=front); d.rectangle([(x-w/2)*S,(y-h-w*.45)*S,(x+w/2)*S,(y-h)*S],fill=roof)
        for k in range(int(w//5)): d.rectangle([(x-w/2+2+k*5)*S,(y-h+3)*S,(x-w/2+4+k*5)*S,(y-3)*S],fill='#3a4a63')
    things.append((y,draw))
def tree(x,y,r):
    def draw(): disc(x,y-r*.6,r+2,INK); disc(x,y-r*.6,r,'#23702c'); disc(x-r*.25,y-r*.95,r*.55,'#3f9a3a')
    things.append((y,draw))
ROOFS=['#56637c','#68768f','#c8603c','#48546c']; FRONTS=['#f6ecd2','#ead0a0','#ffffff','#f2b98a']
def block(x,y): house(x,y,rng.uniform(12,18),rng.uniform(6,12),rng.choice(ROOFS),rng.choice(FRONTS))
ring=wall+wall[:1]
for ax,ay in geo['casas']:
    x,y=(ax+.5)*CELL+rng.uniform(-3,3),(ay+.9)*CELL
    if free(x,y) and not inside.getpixel((int(x),int(y))): block(x,y)
cx,cy=CENTER
for gy in range(-7,8):
    for gx in range(-8,9):
        x,y=cx+gx*19+rng.uniform(-3,3),cy+gy*18
        # Dentro de la muralla se deja un hueco para la catedral y otro para el rótulo.
        near=min(math.hypot(x-(ax+(bx-ax)*t),y-(ay+(by-ay)*t)) for (ax,ay),(bx,by) in zip(ring,ring[1:]) for t in (0,.25,.5,.75,1))
        if 0<=x<W and inside.getpixel((int(x),int(y))) and near>20 and not (abs(x-cx+30)<46 and -12<y-cy<85): block(x,y)
for ax,ay in geo['bosque']:
    x,y=(ax+rng.uniform(.2,.8))*CELL,(ay+rng.uniform(.5,1))*CELL
    if free(x,y): tree(x,y,rng.uniform(8,13))
parks=Image.new('L',(W,H)); pd=ImageDraw.Draw(parks)
for p in geo['parque']: pd.polygon([tuple(q) for q in p],fill=255)
for _ in range(2600):
    x,y=rng.uniform(0,W),rng.uniform(0,H); lawn=parks.getpixel((int(x),int(y)))
    if (lawn or rng.random()<.12) and rng.random()<.45 and free(x,y) and not inside.getpixel((int(x),int(y))): tree(x,y,rng.uniform(6,10))
# Muralla: lienzos con altura y torres redondas repartidas por el perímetro.
UP=15
for (ax,ay),(bx,by) in zip(ring,ring[1:]):
    n=max(1,round(math.hypot(bx-ax,by-ay)/36))
    for k in range(n):
        p,q=[(ax+(bx-ax)*t,ay+(by-ay)*t) for t in (k/n,(k+1)/n)]
        def span(p=p,q=q):
            face=[p,q,(q[0],q[1]-UP),(p[0],p[1]-UP)]; d.line(sc(face+face[:1]),fill=INK,width=12*S,joint='curve'); d.polygon(sc(face),fill='#a8865a')
            d.line(sc([p,q]),fill='#a8865a',width=6*S); d.line(sc(face[2:]),fill='#f0d49a',width=8*S)
        def tower(x=p[0],y=p[1]):
            disc(x,y,10,INK); d.rectangle([(x-10)*S,(y-UP-5)*S,(x+10)*S,y*S],fill=INK); disc(x,y,7.5,'#8c6c46'); d.rectangle([(x-7.5)*S,(y-UP-5)*S,(x+7.5)*S,y*S],fill='#b8956a')
            disc(x,y-UP-5,10,INK); disc(x,y-UP-5,7.5,'#ffe6b0')
        things+=[(max(p[1],q[1]),span),(p[1]+7,tower)]
def cathedral(x=cx-30,y=cy+68):
    def box(x0,y0,x1,y1,c): d.rectangle([(x0-2.5)*S,(y0-2.5)*S,(x1+2.5)*S,(y1+2.5)*S],fill=INK); d.rectangle([x0*S,y0*S,x1*S,y1*S],fill=c)
    box(x-14,y-34,x+14,y,'#e8c98a')
    for s in (-1,1): box(x+s*20-7,y-50,x+s*20+7,y,'#f6dca0'); poly([(x+s*20-9,y-50),(x+s*20+9,y-50),(x+s*20,y-74)],'#56637c'); box(x+s*20-2,y-40,x+s*20+2,y-32,'#3a4a63')
    poly([(x-15,y-34),(x+15,y-34),(x,y-48)],'#56637c'); disc(x,y-24,7,INK); disc(x,y-24,4.5,'#8fd0ff'); box(x-4,y-11,x+4,y,'#5a3520')
things.append((cy+68,cathedral))
for _,draw in sorted(things,key=lambda t:t[0]): draw()

out=im.resize((W,H),Image.LANCZOS); out.save(HERE+'/v3/mapa.webp',quality=92,method=5)
# Mismo empaquetado que `save` en empaquetar.py, solo para este fondo.
out.save(ART+'hd/mapa.webp',quality=86,method=5)
out.resize((W//4,H//4),Image.LANCZOS).quantize(56,dither=0).convert('RGBA').save(ART+'px/mapa.webp',lossless=True)
