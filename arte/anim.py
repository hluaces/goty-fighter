import sys; sys.path.insert(0,'.')
from retro import *
H=88; YEL=[(250,196,30),(196,140,14)]
def load(k):
    im,b=poses(f'{k}/hoja.png'); base=[x[3]-x[2] for x in b]; ref=base[0] if k!='andar' else int(np.median(base))
    print(k,im.size,len(b),'fotogramas; alturas',base,'suelo',[x[3] for x in b]); return im,b,ref
S={k:load(k) for k in ('andar','golpe','orbe')}
# Paleta común: 22 colores del personaje más dos amarillos fijos
allp=[]
for im,b,_ in S.values():
    a=np.array(im); allp.append(a[a[...,3]>200][:,:3][::23])
px=np.concatenate(allp); q=Image.fromarray(px[None].astype('uint8')).quantize(22); pal=[tuple(q.getpalette()[i*3:i*3+3]) for i in range(22)]+YEL
P=Image.new('P',(1,1)); P.putpalette([c for t in pal for c in t]+list(pal[0])*(256-len(pal)))
CW,CH=150,100; strips={}
for k,(im,b,ref) in S.items():
    fr=[]
    for x0,x1,y0,y1 in b:
        c=im.crop((x0,y0,x1,y1)); s,_=pixelate(c,max(1,round((y1-y0)*H/ref)),pal=P); a=np.array(s)[...,3]>0; h=a.shape[0]
        # Ancla: caderas al andar, pie de atrás en los ataques
        ax=np.nonzero(a[int(h*.45):int(h*.6)])[1].mean()-55 if k=='andar' else np.nonzero(a[int(h*.9):])[1].min()-30
        f=Image.new('RGBA',(CW,CH)); f.paste(s,(round(-ax),CH-4-h),s); fr.append(f)
    strips[k]=fr
    t=Image.new('RGBA',(CW*len(fr),CH)); [t.paste(f,(i*CW,0)) for i,f in enumerate(fr)]; t.save(f'{k}.png')
D={'andar':[110]*6,'golpe':[160,90,50,170,110],'orbe':[160,170,60,300,140]}; K=4
def big(f): 
    g=Image.new('RGBA',f.size,(90,120,150,255)); g.alpha_composite(f); return g.resize((CW*K,CH*K),0).convert('RGB')
for k,fr in strips.items():
    g=[big(f) for f in fr]; g[0].save(f'{k}.gif',save_all=True,append_images=g[1:],duration=(D[k]*2)[:len(g)],loop=0)
W=Image.new('RGB',(150*6*2,300*2),(90,120,150))
for r,k in enumerate(strips): t=Image.open(f'{k}.png'); t=t.resize((t.width*2,t.height*2),0); W.paste(t,(0,r*200),t)
W.save('tiras.png')
