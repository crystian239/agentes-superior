#!/usr/bin/env python3
"""Gera as plaquinhas das salas do cinema moldadas na plaquinha VIP
original do jogo (cine_vipsign): mesma moldura dourada, poste e base,
mesma cara verde-azulada; so o miolo muda para o numero da sala,
VIP 1/2 ou simbolo do banheiro, no mesmo estilo branco do original.
Nada de numero desenhado por cima da tela (relato de Crystian,
28/12/2026): a placa e um movel de verdade no corredor.

Saida: mundo-nitro/assets/furniture/cine_placa_*.nitro
       + entradas em assets/gamedata/FurnitureData.json (ids 20020+)
"""
import io, json, os, struct, zlib
from PIL import Image, ImageDraw, ImageFont

RAIZ = os.path.expanduser('~/workspace/agentes-superior')
FURNI = os.path.join(RAIZ, 'mundo-nitro/assets/furniture')
GAMEDATA = os.path.join(RAIZ, 'mundo-nitro/assets/gamedata/FurnitureData.json')
FONTE = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

# classname, id, linhas [(texto, tamanho)], nome no catalogo
PLACAS = [
    ('cine_placa_sala_1', 20020, [('SALA', 30), ('1', 84)], 'Plaquinha Sala 1'),
    ('cine_placa_sala_2', 20021, [('SALA', 30), ('2', 84)], 'Plaquinha Sala 2'),
    ('cine_placa_sala_3', 20022, [('SALA', 30), ('3', 84)], 'Plaquinha Sala 3'),
    ('cine_placa_sala_4', 20023, [('SALA', 30), ('4', 84)], 'Plaquinha Sala 4'),
    ('cine_placa_sala_5', 20024, [('SALA', 30), ('5', 84)], 'Plaquinha Sala 5'),
    ('cine_placa_sala_6', 20025, [('SALA', 30), ('6', 84)], 'Plaquinha Sala 6'),
    ('cine_placa_vip_1', 20026, [('VIP', 44), ('1', 72)], 'Plaquinha VIP 1'),
    ('cine_placa_vip_2', 20027, [('VIP', 44), ('2', 72)], 'Plaquinha VIP 2'),
    ('cine_placa_banheiro_m', 20028, [('♂', 78), ('WC', 34)], 'Plaquinha banheiro masculino'),
    ('cine_placa_banheiro_f', 20029, [('♀', 78), ('WC', 34)], 'Plaquinha banheiro feminino'),
]

# Miolo verde medido no sprite original 48x127, por quadro do atlas:
# quadros 0 e 2 inclinam para um lado, 1 e 3 para o outro.
QUADS = [
    [(9, 25), (38, 15), (38, 44), (9, 54)],
    [(9, 15), (38, 25), (38, 54), (9, 44)],
    [(9, 25), (38, 15), (38, 44), (9, 54)],
    [(9, 15), (38, 25), (38, 54), (9, 44)],
]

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

def arte_placa(linhas):
    """Cara da placa em 4x: verde-azulado do original, filete branco
    por dentro e texto branco grosso, igual ao VIP original."""
    arte = Image.new('RGB', (116, 116), (13, 105, 108))
    d = ImageDraw.Draw(arte)
    d.rectangle([3, 3, 112, 112], outline=(245, 248, 248), width=5)
    alturas = []
    for texto, tam in linhas:
        fonte = ImageFont.truetype(FONTE, tam)
        caixa = d.textbbox((0, 0), texto, font=fonte)
        alturas.append((texto, fonte, caixa))
    total = sum(c[3] - c[1] for _, _, c in alturas) + 6 * (len(linhas) - 1)
    y = (116 - total) / 2
    for texto, fonte, caixa in alturas:
        w = caixa[2] - caixa[0]; h = caixa[3] - caixa[1]
        d.text(((116 - w) / 2 - caixa[0], y - caixa[1]), texto,
               font=fonte, fill=(250, 252, 252))
        y += h + 6
    return arte

def deformar_para_quad(arte, quad, tamanho=(48, 127)):
    import numpy as np
    src = [(0, 0), (arte.width, 0), (arte.width, arte.height), (0, arte.height)]
    A = []
    for (x, y), (u, v) in zip(quad, src):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    coef = np.linalg.solve(np.array(A, float),
                           np.array([c for uv in src for c in uv], float))
    return arte.transform(tamanho, Image.PERSPECTIVE, tuple(coef), Image.BICUBIC)

def montar_atlas(original, arte):
    atlas = original.copy()
    for i, quad in enumerate(QUADS):
        y0 = i * 127
        sprite = original.crop((0, y0, 48, y0 + 127))
        deformada = deformar_para_quad(arte, quad).convert('RGBA')
        mascara = Image.new('L', (48, 127), 0)
        ImageDraw.Draw(mascara).polygon(quad, fill=255)
        sprite.paste(deformada, (0, 0), mascara)
        atlas.paste(sprite, (0, y0))
    # icone: ultimo quadro do atlas (22x30 no original)
    icone = arte.resize((22, 22), Image.LANCZOS).convert('RGBA')
    atlas.paste(Image.new('RGBA', (48, 30), (0, 0, 0, 0)), (0, 508))
    atlas.paste(icone, (13, 512))
    return atlas


def gerar_porta_sem_numero():
    """Porta original do cinema (cine_teleport1) sem as camadas do
    digito dourado "1", que repetia em todas as salas. A plaquinha
    ao lado da porta diz o numero certo de cada sala."""
    base = ler_nitro(os.path.join(FURNI, 'cine_teleport1.nitro'))
    atlas = Image.open(io.BytesIO(base['cine_teleport1.png'])).convert('RGBA')
    spec = json.loads(base['cine_teleport1.json'])
    for chave, frame in spec['spritesheet']['frames'].items():
        if any(t in chave for t in ('_64_e_', '_64_f_')):
            f = frame['frame']
            atlas.paste(Image.new('RGBA', (f['w'], f['h']), (0, 0, 0, 0)),
                        (f['x'], f['y']))
    buf = io.BytesIO(); atlas.save(buf, 'PNG', optimize=True)
    novo = json.loads(json.dumps(spec).replace('cine_teleport1', 'cine_porta_cinema'))
    gravar_nitro(os.path.join(FURNI, 'cine_porta_cinema.nitro'),
                 [('cine_porta_cinema.json', json.dumps(novo).encode()),
                  ('cine_porta_cinema.png', buf.getvalue())])
    dados = json.load(open(GAMEDATA))
    tipos = dados['roomitemtypes']['furnitype']
    if not any(t['classname'] == 'cine_porta_cinema' for t in tipos):
        modelo = next(t for t in tipos if t['classname'] == 'cine_teleport1')
        item = dict(modelo)
        item.update(id=20030, classname='cine_porta_cinema',
                    name='Porta do cinema',
                    description='Porta original do cinema, sem numero repetido.')
        tipos.append(item)
        json.dump(dados, open(GAMEDATA, 'w'), ensure_ascii=False)
    print('ok cine_porta_cinema 20030 Porta do cinema sem numero')

def main():
    base = ler_nitro(os.path.join(FURNI, 'cine_vipsign.nitro'))
    original = Image.open(io.BytesIO(base['cine_vipsign.png'])).convert('RGBA')
    modelo_json = json.loads(base['cine_vipsign.json'])
    folha = Image.new('RGB', (48 * 5 * 3, 127 * 2 * 3), (30, 30, 30))
    for idx, (classname, cid, linhas, nome) in enumerate(PLACAS):
        atlas = montar_atlas(original, arte_placa(linhas))
        buf = io.BytesIO(); atlas.save(buf, 'PNG', optimize=True)
        spec = json.loads(json.dumps(modelo_json).replace('cine_vipsign', classname))
        gravar_nitro(os.path.join(FURNI, classname + '.nitro'),
                     [(classname + '.json', json.dumps(spec).encode()),
                      (classname + '.png', buf.getvalue())])
        sprite = atlas.crop((0, 127, 48, 254)).resize((144, 381), Image.NEAREST)
        folha.paste(sprite, ((idx % 5) * 144, (idx // 5) * 381))
        print('ok', classname, cid, nome)
    pasta = os.path.expanduser('~/workspace/your_files/previas-agentes-v3.55')
    os.makedirs(pasta, exist_ok=True)
    folha.save(os.path.join(pasta, 'placas-folha.png'))
    dados = json.load(open(GAMEDATA))
    tipos = dados['roomitemtypes']['furnitype']
    modelo = next(t for t in tipos if t['classname'] == 'cine_vipsign')
    existentes = {t['classname'] for t in tipos}
    for classname, cid, linhas, nome in PLACAS:
        if classname in existentes: continue
        novo = dict(modelo)
        novo.update(id=cid, classname=classname, name=nome,
                    description='Plaquinha do cinema moldada na plaquinha VIP original do jogo.')
        tipos.append(novo)
    json.dump(dados, open(GAMEDATA, 'w'), ensure_ascii=False)
    print('FurnitureData atualizado:', len(tipos), 'itens de chao')
    gerar_porta_sem_numero()
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
