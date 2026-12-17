import json
import os
from PIL import Image, ImageDraw, ImageFont
AQUI=os.path.dirname(os.path.abspath(__file__))
SRC=os.path.join(AQUI,'..','..','manual')+'/'; OUT=os.path.join(AQUI,'img')+'/'
AZUL=(40,120,199); F=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-Bold.otf',21)
M=json.load(open(SRC+'marcadores.json'))
nombres={'10-olvide-contrasena.png':'u-olvide','11-contrasena-nueva.png':'u-contrasena-nueva','12-confirmar-baja.png':'u-confirmar-baja','13-aprobar-excepcion.png':'u-aprobar-excepcion',
        '05a-colaboradores-lista.png':'u-colaboradores-lista','05b-colaborador-detalle.png':'u-colaborador-detalle','05c-baja.png':'u-baja',
        '06-comparar.png':'u-comparar','07-perfiles.png':'u-perfiles','08a-excepcion-pedir.png':'u-excepcion-pedir',
        '08b-excepcion-lista.png':'u-excepcion-lista','09a-mis-permisos.png':'u-mis-permisos','09b-cambiar-contrasena.png':'u-cambiar-contrasena'}
PAD=30
for archivo,salida in nombres.items():
    im=Image.open(SRC+archivo).convert('RGB')
    w,h=im.size
    lienzo=Image.new('RGB',(w+2*PAD,h+2*PAD),(242,245,248)); lienzo.paste(im,(PAD,PAD))
    d=ImageDraw.Draw(lienzo)
    vistos=set(); puestos=[]
    for m in M[archivo]:
        x0,y0=m['x']+PAD,m['y']+PAD; x1,y1=x0+m['ancho'],y0+m['alto']
        d.rounded_rectangle((x0-4,y0-4,x1+4,y1+4),radius=9,outline=AZUL,width=3)
    # un círculo por etiqueta, en la esquina superior derecha de la primera caja con esa etiqueta
    for m in M[archivo]:
        if m['etiqueta'] in vistos: continue
        vistos.add(m['etiqueta'])
        x1=m['x']+PAD+m['ancho']+4; y0=m['y']+PAD-4; r=17
        while any(abs(x1-px)<36 and abs(y0-py)<36 for px,py in puestos): x1-=40  # no tapar otro círculo
        puestos.append((x1,y0))
        d.ellipse((x1-r,y0-r,x1+r,y0+r),fill=AZUL,outline='white',width=3)
        d.text((x1,y0+1),m['etiqueta'],font=F,fill='white',anchor='mm')
    marco=Image.new('RGB',(lienzo.width+4,lienzo.height+4),(213,220,228)); marco.paste(lienzo,(2,2))
    marco.save(OUT+salida+'.png'); print(salida, marco.size)
