# Esquinas redondeadas y sombra suave para las capturas del manual de usuario (img/u-*.png -> img/r/).
import glob, os
from PIL import Image, ImageDraw, ImageFilter
AQUI = os.path.dirname(os.path.abspath(__file__))
for f in glob.glob(os.path.join(AQUI, 'img', 'u-*.png')):
    im = Image.open(f).convert('RGB')
    im = im.crop((2, 2, im.width - 2, im.height - 2))
    w, h = im.size; r = 16; s = 18
    mask = Image.new('L', (w, h), 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=255)
    lienzo = Image.new('RGB', (w + 2 * s, h + 2 * s), 'white')
    sombra = Image.new('L', lienzo.size, 0); ImageDraw.Draw(sombra).rounded_rectangle((s, s + 4, s + w - 1, s + h + 3), r, fill=70)
    lienzo.paste(Image.new('RGB', lienzo.size, (21, 43, 69)), (0, 0), sombra.filter(ImageFilter.GaussianBlur(8)))
    lienzo.paste(im, (s, s), mask)
    ImageDraw.Draw(lienzo).rounded_rectangle((s, s, s + w - 1, s + h - 1), r, outline=(213, 220, 228), width=2)
    lienzo.save(os.path.join(AQUI, 'img', 'r', os.path.basename(f)))
