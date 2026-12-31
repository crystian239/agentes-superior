#!/usr/bin/env python3
"""Gera os cartazes de filme do cinema a partir do cartaz original
do jogo (cine_pstr_2, The Rabbit): mesma moldura prateada, tamanho
e inclinação aprovados pelo Crystian em 27/12/2026, com o cartaz
oficial de cada filme dentro, sem deformar a moldura.

Entrada: mundo-nitro/cartazes-fonte/<slug>.jpg (cartaz oficial)
Saída:   mundo-nitro/assets/furniture/cine_cartaz_<slug>.nitro
         + entradas em assets/gamedata/FurnitureData.json (ids 20001+)
         + folha de contato em your_files/previas-agentes-v3.30/
"""
import io, json, os, struct, zlib
from PIL import Image, ImageDraw

RAIZ = os.path.expanduser('~/workspace/agentes-superior')
FONTE = os.path.join(RAIZ, 'mundo-nitro/cartazes-fonte')
FURNI = os.path.join(RAIZ, 'mundo-nitro/assets/furniture')
GAMEDATA = os.path.join(RAIZ, 'mundo-nitro/assets/gamedata/FurnitureData.json')

# slug do arquivo-fonte -> (classname, id, título)
CARTAZES = [
    ('marvel-vingadores-ultimato', 'cine_cartaz_marvel_vingadores_ultimato', 20001, 'Vingadores: Ultimato'),
    ('marvel-homem-aranha', 'cine_cartaz_marvel_homem_aranha', 20002, 'Homem-Aranha: Sem Volta Para Casa'),
    ('marvel-deadpool-wolverine', 'cine_cartaz_marvel_deadpool_wolverine', 20003, 'Deadpool & Wolverine'),
    ('marvel-guardioes-3', 'cine_cartaz_marvel_guardioes_3', 20004, 'Guardiões da Galáxia Vol. 3'),
    ('dc-batman', 'cine_cartaz_dc_batman', 20005, 'Batman'),
    ('dc-superman', 'cine_cartaz_dc_superman', 20006, 'Superman'),
    ('dc-coringa', 'cine_cartaz_dc_coringa', 20007, 'Coringa'),
    ('avatar-caminho-agua', 'cine_cartaz_avatar_caminho_agua', 20008, 'Avatar: O Caminho da Água'),
    ('avatar-1', 'cine_cartaz_avatar_1', 20009, 'Avatar'),
    ('terror-it', 'cine_cartaz_terror_it', 20010, 'It: A Coisa'),
    ('terror-invocacao-mal', 'cine_cartaz_terror_invocacao_mal', 20011, 'Invocação do Mal: O Último Ritual'),
    ('terror-lugar-silencioso', 'cine_cartaz_terror_lugar_silencioso', 20012, 'Um Lugar Silencioso'),
    ('aventura-jumanji', 'cine_cartaz_aventura_jumanji', 20013, 'Jumanji: Bem-Vindo à Selva'),
    ('aventura-jurassic-world', 'cine_cartaz_aventura_jurassic_world', 20014, 'Jurassic World'),
    ('aventura-indiana-jones', 'cine_cartaz_aventura_indiana_jones', 20015, 'Indiana Jones e a Relíquia do Destino'),
    ('aventura-duna-2', 'cine_cartaz_aventura_duna_2', 20016, 'Duna: Parte Dois'),
    ('era-gelo-ponto-ebulicao', 'cine_cartaz_era_gelo_ponto_ebulicao', 20017, 'A Era do Gelo: Ponto de Ebulição'),
    ('era-gelo-big-bang', 'cine_cartaz_era_gelo_big_bang', 20018, 'A Era do Gelo: O Big Bang'),
    ('era-gelo-big-bang', 'cine_cartaz_era_gelo_big_bang_1', 20019, 'A Era do Gelo: O Big Bang'),
]

# Quadros internos medidos no sprite original 65x146 (dir 2 e dir 4):
# arte dentro da moldura, cantos TL, TR, BR, BL.
QUADS = [
    [(5, 31), (59, 4), (59, 112), (5, 139)],    # direção 2
    [(5, 4), (59, 31), (59, 139), (5, 112)],    # direção 4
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

def recortar_cartaz(im):
    """Recorta no formato do cartaz (2:3) sem deformar: corta o
    excesso das laterais/topo mantendo o centro e o título."""
    im = im.convert('RGB')
    alvo = 2 / 3
    w, h = im.size
    if w / h > alvo:
        nw = int(h * alvo); x = (w - nw) // 2
        im = im.crop((x, 0, x + nw, h))
    elif w / h < alvo:
        nh = int(w / alvo); y = max(0, (h - nh) // 3)
        im = im.crop((0, y, w, y + nh))
    return im.resize((216, 324), Image.LANCZOS)

def deformar_para_quad(arte, quad, tamanho=(65, 146)):
    """Perspectiva da arte plana para o quad inclinado da parede."""
    # PIL PERSPECTIVE: coeficientes da inversa (saída -> entrada)
    import numpy as np
    src = [(0, 0), (arte.width, 0), (arte.width, arte.height), (0, arte.height)]
    A = []
    for (x, y), (u, v) in zip(quad, src):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); A.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    coef = np.linalg.solve(np.array(A, float),
                           np.array([c for uv in src for c in uv], float))
    return arte.transform(tamanho, Image.PERSPECTIVE, tuple(coef), Image.BICUBIC)

def encolher_quad(quad, margem):
    cx = sum(p[0] for p in quad) / 4; cy = sum(p[1] for p in quad) / 4
    saida = []
    for x, y in quad:
        dx, dy = cx - x, cy - y
        dist = (dx * dx + dy * dy) ** 0.5
        saida.append((x + dx / dist * margem, y + dy / dist * margem))
    return saida

def montar_sprite(original, arte):
    """Atlas 65x320: dir2, dir4 e ícone, moldura original intacta."""
    atlas = original.copy()
    for i, quad in enumerate(QUADS):
        y0 = i * 146
        sprite = original.crop((0, y0, 65, y0 + 146))
        deformada = deformar_para_quad(arte, quad).convert('RGBA')
        mascara = Image.new('L', (65, 146), 0)
        ImageDraw.Draw(mascara).polygon(encolher_quad(quad, 1.2), fill=255)
        sprite.paste(deformada, (0, 0), mascara)
        atlas.paste(sprite, (0, y0))
    icone = arte.resize((14, 28), Image.LANCZOS).convert('RGBA')
    atlas.paste(icone, (0, 292))
    return atlas

def main():
    base = ler_nitro(os.path.join(FURNI, 'cine_pstr_2.nitro'))
    original = Image.open(io.BytesIO(base['cine_pstr_2.png'])).convert('RGBA')
    modelo_json = json.loads(base['cine_pstr_2.json'])
    folha = Image.new('RGB', (65 * 5 * 2, 146 * 4 * 2), (30, 30, 30))
    faltando = []
    for idx, (slug, classname, cid, titulo) in enumerate(CARTAZES):
        caminho_fonte = os.path.join(FONTE, slug + '.jpg')
        if not os.path.exists(caminho_fonte):
            faltando.append(slug); continue
        arte = recortar_cartaz(Image.open(caminho_fonte))
        atlas = montar_sprite(original, arte)
        buf = io.BytesIO(); atlas.save(buf, 'PNG', optimize=True)
        spec = json.loads(json.dumps(modelo_json).replace('cine_pstr_2', classname))
        gravar_nitro(os.path.join(FURNI, classname + '.nitro'),
                     [(classname + '.json', json.dumps(spec).encode()),
                      (classname + '.png', buf.getvalue())])
        # folha de contato (direção 2, ampliada 2x sem suavizar)
        sprite = atlas.crop((0, 0, 65, 146)).resize((130, 292), Image.NEAREST)
        folha.paste(sprite, ((idx % 5) * 130, (idx // 5) * 292))
        print('ok', classname, cid, titulo)
    if faltando:
        print('FALTANDO fonte:', ', '.join(sorted(set(faltando)))); return 1
    pasta_previa = os.path.expanduser('~/workspace/your_files/previas-agentes-v3.30')
    os.makedirs(pasta_previa, exist_ok=True)
    folha.save(os.path.join(pasta_previa, 'cartazes-folha.png'))
    # FurnitureData: entradas novas (sem duplicar ao rodar de novo)
    dados = json.load(open(GAMEDATA))
    tipos = dados['wallitemtypes']['furnitype']
    modelo = next(t for t in tipos if t['classname'] == 'cine_pstr_2')
    existentes = {t['classname'] for t in tipos}
    for slug, classname, cid, titulo in CARTAZES:
        if classname in existentes: continue
        novo = dict(modelo); novo.update(id=cid, classname=classname,
            name='Cartaz: ' + titulo, description='Cartaz do filme em cartaz no cinema.')
        tipos.append(novo)
    json.dump(dados, open(GAMEDATA, 'w'), ensure_ascii=False)
    print('FurnitureData atualizado:', len(tipos), 'itens de parede')
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
