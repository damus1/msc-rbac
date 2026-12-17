import sys
from PIL import Image, ImageDraw, ImageFont
import os
AQUI=os.path.dirname(os.path.abspath(__file__))
SRC=os.path.join(AQUI,'..','..','manual')+'/'
OUT=os.path.join(AQUI,'img')+'/'
AZUL=(40,120,199); BORDE=(213,220,228)
F=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-Bold.otf',21)

def hacer(nombre, src, crop, marcas):
    im=Image.open(SRC+src).convert('RGB').crop(crop)
    ox,oy=crop[0],crop[1]
    d=ImageDraw.Draw(im)
    for m in marcas:
        et,(x0,y0,x1,y1)=m[0],m[1]
        pos=m[2] if len(m)>2 else 'tl'
        caja=m[3] if len(m)>3 else True
        x0-=ox;x1-=ox;y0-=oy;y1-=oy
        if caja:
            d.rounded_rectangle((x0-5,y0-5,x1+5,y1+5),radius=9,outline=AZUL,width=3)
        r=17
        if pos=='tl': cx,cy=x0-5,y0-5
        elif pos=='l': cx,cy=x0-5-r-6,(y0+y1)/2
        elif pos=='r': cx,cy=x1+5+r+6,(y0+y1)/2
        elif pos=='tr': cx,cy=x1+5,y0-5
        elif pos=='tc': cx,cy=(x0+x1)/2,y0-5
        d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=AZUL,outline=(255,255,255),width=3)
        d.text((cx,cy+1),et,font=F,fill='white',anchor='mm')
    w,h=im.size
    marco=Image.new('RGB',(w+4,h+4),BORDE); marco.paste(im,(2,2))
    marco.save(OUT+nombre+'.png')
    print(nombre, marco.size)

hacer('u-ingreso','01-ingreso.png',(380,40,900,556),[
 ('1',(451,209,829,257),'tr'),('2',(451,295,829,341),'tr'),('3',(451,355,829,399),'tr'),
 ('A',(451,420,601,440),'r',False),('B',(451,455,668,474),'r',False),
 ('C',(451,489,751,508),'r',False),('D',(451,524,649,543),'r',False)])
hacer('u-solicitud-enviada','02-solicitar-acceso.png',(400,160,880,525),[('3',(451,370,829,435),'tr')])
hacer('u-crear-contrasena','04-activar-cuenta.png',(380,45,900,640),[
 ('A',(451,278,829,324),'tr'),('6',(451,363,829,494),'tr'),('7',(451,508,829,552),'tr')])
hacer('u-solicitudes','03-solicitudes.png',(0,0,1262,300),[
 ('1',(12,76,228,120),'tr'),('2',(707,210,995,254),'tc'),('3',(1011,209,1102,254),'tc'),('A',(1110,209,1213,254),'tc')])
# Las capturas del Hito 2 (colaboradores, comparar, perfiles, excepciones, mis permisos) se anotan desde
# marcadores.json con anotar_json.py.
