#!/usr/bin/env python3
"""Gera as pecas da Loja do Filme Vingadores Doom moldadas em moveis
originais do jogo (relato de Crystian, 28/12/2026: nada de imagem
grande jogada por cima do saguao; a loja tem que ser feita peca por
peca igual ao Habbo).

Cada item novo e um movel de verdade (.nitro) moldado num original:
balde de pipoca, copo de refrigerante, bandeja, pilha de livros,
haltere, manequim, pilha de roupas, doces e a plaquinha VIP para
letreiro e precos. So a cor/arte do miolo muda, no tema verde/dourado
do Doom e azul do Thor; forma, tamanho e animacao sao do jogo.

Saida: mundo-nitro/assets/furniture/cine_loja_*.nitro
       + entradas em assets/gamedata/FurnitureData.json (ids 20031+)
"""
import colorsys, io, json, os, struct, zlib
from PIL import Image, ImageDraw, ImageFont

RAIZ = os.path.expanduser('~/workspace/agentes-superior')
FURNI = os.path.join(RAIZ, 'mundo-nitro/assets/furniture')
GAMEDATA = os.path.join(RAIZ, 'mundo-nitro/assets/gamedata/FurnitureData.json')
FONTE = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

def ler_nitro(caminho):
    d = open(caminho, 'rb').read(); off = 0
    n = struct.unpack_from('>H', d, off)[0]; off += 2; saida = {}
    for _ in range(n):
        ln = struct.unpack_from('>H', d, off)[0]; off += 2
        nome = d[off:off+ln].decode(); off += ln
        ln2 = struct.unpack_from('>I', d, off)[0]; off += 4
        saida[nome] = zlib.decompress(d[off:off+ln2]); off += ln2
    return saida

def gravar_nitro(caminho, arquivos):
    out = struct.pack('>H', len(arquivos))
    for nome, dados in arquivos:
        comp = zlib.compress(dados, 9)
        out += struct.pack('>H', len(nome)) + nome.encode()
        out += struct.pack('>I', len(comp)) + comp
    open(caminho, 'wb').write(out)

def trocar_cor(im, de, para, sat_min=0.25, escurecer=1.0):
    """Troca a faixa de cor `de` (graus HSV) pela cor `para`, mantendo
    luz e sombra do sprite original."""
    im = im.convert('RGBA')
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a < 40:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            graus = h * 360
            dentro = (de[0] <= graus <= de[1]) if de[0] <= de[1] else (graus >= de[0] or graus <= de[1])
            if dentro and s >= sat_min:
                nr, ng, nb = colorsys.hsv_to_rgb(para / 360, min(1, s * 1.05), v * escurecer)
                px[x, y] = (int(nr * 255), int(ng * 255), int(nb * 255), a)
    return im

def tingir_claros(im, cor, forca=0.75):
    """Manequim branco vira verde do Doom: claros ganham a cor,
    sombras continuam sombras."""
    im = im.convert('RGBA'); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a < 40:
                continue
            luz = (r + g + b) / 765
            px[x, y] = (int(r * (1 - forca) + cor[0] * luz * forca),
                        int(g * (1 - forca) + cor[1] * luz * forca),
                        int(b * (1 - forca) + cor[2] * luz * forca), a)
    return im

VERMELHO = (345, 18)
# classname, id, base original, transformacao, nome no catalogo
PECAS = [
    ('cine_loja_balde', 20033, 'cine_bigcorn',
     lambda im: trocar_cor(im, VERMELHO, 140, escurecer=0.8), 'Balde Doom'),
    ('cine_loja_copo', 20034, 'cine_soda',
     lambda im: trocar_cor(im, VERMELHO, 215), 'Copo Thor'),
    ('cine_loja_combo', 20035, 'party_tray',
     lambda im: trocar_cor(trocar_cor(im, VERMELHO, 140, escurecer=0.85), (35, 65), 45),
     'Combo Heroi'),
    ('cine_loja_ingresso', 20036, 'antique_c21_books',
     lambda im: trocar_cor(trocar_cor(im, (15, 45), 45), VERMELHO, 140, escurecer=0.8),
     'Ingresso colecionavel'),
    ('cine_loja_chaveiro', 20037, 'uni_dumbells',
     lambda im: tingir_claros(im, (150, 155, 165), 0.55), 'Chaveiro martelo'),
    ('cine_loja_boneco', 20038, 'boutique_mannequin1',
     lambda im: tingir_claros(im, (18, 110, 55), 0.85), 'Boneco Doom'),
    ('cine_loja_camiseta', 20039, 'boutique_clothingpile',
     lambda im: tingir_claros(trocar_cor(im, (0, 360), 140, sat_min=0.15, escurecer=0.55),
                              (10, 60, 35), 0.5), 'Camiseta do filme'),
    ('cine_loja_doces', 20040, 'dessertcafe_c17_mochi',
     lambda im: trocar_cor(im, (300, 345), 140, escurecer=0.9), 'Doces do filme'),
    ('cine_loja_pipoca_doce', 20041, 'cine_bigcorn',
     lambda im: trocar_cor(im, VERMELHO, 325), 'Pipoca doce'),
    ('cine_loja_pipoca_salgada', 20042, 'cine_bigcorn',
     lambda im: trocar_cor(im, VERMELHO, 45), 'Pipoca salgada'),
]

# Plaquinha VIP original moldada: letreiro da loja e precos.
QUADS_PLACA = [
    [(9, 25), (38, 15), (38, 44), (9, 54)],
    [(9, 15), (38, 25), (38, 54), (9, 44)],
    [(9, 25), (38, 15), (38, 44), (9, 54)],
    [(9, 15), (38, 25), (38, 54), (9, 44)],
]
PLACAS = [
    ('cine_loja_letreiro', 20031, [('LOJA', 40), ('DO FILME', 26)], 'Letreiro Loja do Filme'),
    ('cine_loja_letreiro_doom', 20032, [('DOOM', 44), ('★ ★ ★', 26)], 'Letreiro Doom'),
] + [
    (f'cine_loja_preco_{preco}', 20044 + i, [(str(preco), 52), ('MOEDAS', 22)],
     f'Preco {preco} moedas')
    for i, preco in enumerate([400, 80, 150, 200, 60, 250, 180, 120, 40])
]

def arte_placa(linhas):
    arte = Image.new('RGB', (116, 116), (10, 74, 40))
    d = ImageDraw.Draw(arte)
    d.rectangle([3, 3, 112, 112], outline=(255, 215, 94), width=5)
    itens = []
    for texto, tam in linhas:
        fonte = ImageFont.truetype(FONTE, tam)
        caixa = d.textbbox((0, 0), texto, font=fonte)
        itens.append((texto, fonte, caixa))
    total = sum(c[3] - c[1] for _, _, c in itens) + 6 * (len(linhas) - 1)
    y = (116 - total) / 2
    for texto, fonte, caixa in itens:
        w = caixa[2] - caixa[0]; h = caixa[3] - caixa[1]
        d.text(((116 - w) / 2 - caixa[0], y - caixa[1]), texto,
               font=fonte, fill=(255, 240, 190))
        y += h + 6
    return arte

def deformar(arte, quad, tamanho):
    import numpy as np
    src = [(0, 0), (arte.width, 0), (arte.width, arte.height), (0, arte.height)]
    A = []
    for (x, y), (u, v) in zip(quad, src):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    coef = np.linalg.solve(np.array(A, float),
                           np.array([c for uv in src for c in uv], float))
    return arte.transform(tamanho, Image.PERSPECTIVE, tuple(coef), Image.BICUBIC)

def gerar_placa(classname, linhas):
    base = ler_nitro(os.path.join(FURNI, 'cine_vipsign.nitro'))
    original = Image.open(io.BytesIO(base['cine_vipsign.png'])).convert('RGBA')
    atlas = original.copy()
    arte = arte_placa(linhas)
    for i, quad in enumerate(QUADS_PLACA):
        y0 = i * 127
        sprite = original.crop((0, y0, 48, y0 + 127))
        deformada = deformar(arte, quad, (48, 127)).convert('RGBA')
        mascara = Image.new('L', (48, 127), 0)
        ImageDraw.Draw(mascara).polygon(quad, fill=255)
        sprite.paste(deformada, (0, 0), mascara)
        atlas.paste(sprite, (0, y0))
    icone = arte.resize((22, 22), Image.LANCZOS).convert('RGBA')
    atlas.paste(Image.new('RGBA', (48, 30), (0, 0, 0, 0)), (0, 508))
    atlas.paste(icone, (13, 512))
    buf = io.BytesIO(); atlas.save(buf, 'PNG', optimize=True)
    spec = json.loads(json.dumps(json.loads(base['cine_vipsign.json']))
                      .replace('cine_vipsign', classname))
    gravar_nitro(os.path.join(FURNI, classname + '.nitro'),
                 [(classname + '.json', json.dumps(spec).encode()),
                  (classname + '.png', buf.getvalue())])
    return atlas

def gerar_peca(classname, base_nome, transformar):
    base = ler_nitro(os.path.join(FURNI, base_nome + '.nitro'))
    atlas = Image.open(io.BytesIO(base[base_nome + '.png'])).convert('RGBA')
    novo = transformar(atlas)
    buf = io.BytesIO(); novo.save(buf, 'PNG', optimize=True)
    spec = json.loads(json.dumps(json.loads(base[base_nome + '.json']))
                      .replace(base_nome, classname))
    gravar_nitro(os.path.join(FURNI, classname + '.nitro'),
                 [(classname + '.json', json.dumps(spec).encode()),
                  (classname + '.png', buf.getvalue())])
    return novo

def gerar_cartaz():
    """Cartaz Vingadores Doom na moldura original cine_pstr_2."""
    classname, cid = 'cine_loja_cartaz', 20043
    base = ler_nitro(os.path.join(FURNI, 'cine_pstr_2.nitro'))
    original = Image.open(io.BytesIO(base['cine_pstr_2.png'])).convert('RGBA')
    arte = Image.open(os.path.join(
        RAIZ, 'mundo-nitro/assets/loja-doom/cartaz.jpg')).convert('RGB')
    alvo = 2 / 3; w, h = arte.size
    if w / h > alvo:
        nw = int(h * alvo); x = (w - nw) // 2; arte = arte.crop((x, 0, x + nw, h))
    else:
        nh = int(w / alvo); arte = arte.crop((0, 0, w, nh))
    arte = arte.resize((216, 324), Image.LANCZOS)
    quads = [[(5, 31), (59, 4), (59, 112), (5, 139)],
             [(5, 4), (59, 31), (59, 139), (5, 112)]]
    atlas = original.copy()
    for i, quad in enumerate(quads):
        y0 = i * 146
        sprite = original.crop((0, y0, 65, y0 + 146))
        deformada = deformar(arte, quad, (65, 146)).convert('RGBA')
        mascara = Image.new('L', (65, 146), 0)
        ImageDraw.Draw(mascara).polygon(quad, fill=255)
        sprite.paste(deformada, (0, 0), mascara)
        atlas.paste(sprite, (0, y0))
    buf = io.BytesIO(); atlas.save(buf, 'PNG', optimize=True)
    spec = json.loads(json.dumps(json.loads(base['cine_pstr_2.json']))
                      .replace('cine_pstr_2', classname))
    gravar_nitro(os.path.join(FURNI, classname + '.nitro'),
                 [(classname + '.json', json.dumps(spec).encode()),
                  (classname + '.png', buf.getvalue())])
    print('ok', classname, cid, 'Cartaz Vingadores Doom (parede)')
    return classname, cid

def main():
    folha_itens = []
    for classname, cid, linhas, nome in PLACAS:
        folha_itens.append((nome, gerar_placa(classname, linhas)))
        print('ok', classname, cid, nome)
    for classname, cid, base_nome, transformar, nome in PECAS:
        folha_itens.append((nome, gerar_peca(classname, base_nome, transformar)))
        print('ok', classname, cid, nome, '<- moldado em', base_nome)
    cartaz = gerar_cartaz()

    dados = json.load(open(GAMEDATA))
    tipos = dados['roomitemtypes']['furnitype']
    existentes = {t['classname'] for t in tipos}
    bases = {c: b for c, _, b, _, _ in PECAS}
    for classname, cid, nome in [(c, i, n) for c, i, _, n in PLACAS] + \
            [(c, i, n) for c, i, _, _, n in PECAS]:
        if classname in existentes:
            continue
        modelo_nome = bases.get(classname, 'cine_vipsign')
        modelo = next(t for t in tipos if t['classname'] == modelo_nome)
        novo = dict(modelo)
        novo.update(id=cid, classname=classname, name=nome,
                    description='Peca da Loja do Filme moldada em movel original do jogo.')
        tipos.append(novo)
    parede = dados['wallitemtypes']['furnitype']
    if not any(t['classname'] == cartaz[0] for t in parede):
        modelo = next(t for t in parede if t['classname'] == 'cine_pstr_2')
        novo = dict(modelo)
        novo.update(id=cartaz[1], classname=cartaz[0],
                    name='Cartaz Vingadores Doom',
                    description='Cartaz na moldura original do cinema.')
        parede.append(novo)
    json.dump(dados, open(GAMEDATA, 'w'), ensure_ascii=False)
    print('FurnitureData atualizado:', len(tipos), 'chao,', len(parede), 'parede')

    pasta = os.path.expanduser('~/workspace/your_files/previas-agentes-v3.57')
    os.makedirs(pasta, exist_ok=True)
    cols, cell = 6, 200
    folha = Image.new('RGB', (cols * cell, ((len(folha_itens) + cols - 1) // cols) * cell),
                      (35, 35, 35))
    d = ImageDraw.Draw(folha)
    for i, (nome, atlas) in enumerate(folha_itens):
        im = atlas.copy(); im.thumbnail((cell - 16, cell - 36))
        x, y = (i % cols) * cell, (i // cols) * cell
        folha.paste(im, (x + 8, y + 28), im)
        d.text((x + 8, y + 8), nome, fill=(255, 230, 120))
    folha.save(os.path.join(pasta, 'pecas-loja-doom-folha.png'))
    print('folha:', os.path.join(pasta, 'pecas-loja-doom-folha.png'))

if __name__ == '__main__':
    raise SystemExit(main())
