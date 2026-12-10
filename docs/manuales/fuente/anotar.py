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
hacer('u-colaboradores-lista','05-colaboradores.png',(0,0,1262,690),[
 ('1',(12,122,228,166),'tr'),('2',(299,184,1221,230),'tr'),('3',(1144,476,1203,521),'l')])
hacer('u-colaborador-detalle','05-colaboradores.png',(262,700,1262,1250),[
 ('4',(302,851,1221,982),'tc'),('A',(1130,861,1208,904),'l',False),('5',(302,1015,1121,1059),'tc'),
 ('6',(1133,1015,1221,1059),'tc'),('7',(302,1080,1221,1236),'tc')])
hacer('u-baja','05-colaboradores.png',(262,1262,1262,1450),[('2',(302,1380,491,1424),'r')])
hacer('u-comparar','06-comparar.png',(0,0,1262,662),[
 ('1',(12,168,228,212),'tr'),('2',(299,206,1104,250),'l'),('3',(1116,206,1221,250),'tc'),
 ('4',(299,388,1221,430),'l'),('5',(299,586,1070,632),'l'),('6',(1082,588,1221,632),'tc')])
hacer('u-perfiles','07-perfiles.png',(0,0,1262,1135),[
 ('1',(12,214,228,258),'tr'),('2',(1066,341,1143,385),'l'),('3',(304,598,986,733),'l'),
 ('4',(302,750,1219,1022),'l'),('5',(302,1060,1012,1106),'l'),('6',(1024,1062,1221,1106),'tc')])
hacer('u-excepcion-pedir','08-excepciones.png',(0,0,1262,600),[
 ('1',(12,260,228,304),'tr'),('2',(299,221,1221,265),'l'),('3',(299,306,909,350),'l'),
 ('4',(923,304,1221,350),'tc'),('4',(299,389,1221,435),'l'),('5',(299,474,1221,518),'l'),('6',(299,532,499,576),'r')])
hacer('u-excepcion-lista','08-excepciones.png',(262,668,1262,995),[
 ('1',(1003,721,1221,765),'l'),('A',(1014,815,1221,893),'tc')])
hacer('u-mis-permisos','09-mis-permisos.png',(0,0,1262,312),[
 ('1',(12,76,228,120),'tr'),('2',(299,160,1221,286),'tc')])
hacer('u-cambiar-contrasena','09-mis-permisos.png',(262,322,1262,770),[
 ('1',(299,408,719,454),'r'),('2',(299,493,719,624),'r'),('3',(299,691,719,735),'r')])
