#!/usr/bin/env python3
# Fantasias novas do Thor e do Doutor Destino, criadas no estilo do
# jogo a partir das pecas do boneco (nao sao arquivos originais do
# Habbo): barba loira, armadura prateada com circulos no peito e capa
# vermelha (Thor); mascara de metal prateada, capuz e capa verdes,
# armadura e cinto dourado (Doutor Destino); martelo Mjolnir na mao.
# Aprovadas por Crystian na previa de 28/12/2026 ("Exatamente isso").
# Idempotente: rodar de novo nao duplica sets/libs.
import io, json, os, struct, urllib.request, zlib
from PIL import Image, ImageDraw

RAIZ = os.path.join(os.path.dirname(__file__), '..', 'mundo-nitro')
FIG = os.path.join(RAIZ, 'assets', 'figure')
GAMEDATA = os.path.join(RAIZ, 'assets', 'gamedata')
FONTE_BARBA = ('https://raw.githubusercontent.com/sphynxkitten/'
               'nitro-assets/main/clothes/nitro/acc_face_U_beard1.nitro')

def ler_nitro(caminho):
    data = open(caminho, 'rb').read(); off = 0
    cnt = struct.unpack('>h', data[off:off+2])[0]; off += 2
    arquivos = {}
    for _ in range(cnt):
        nl = struct.unpack('>h', data[off:off+2])[0]; off += 2
        nome = data[off:off+nl].decode(); off += nl
        ln = struct.unpack('>i', data[off:off+4])[0]; off += 4
        arquivos[nome] = zlib.decompress(data[off:off+ln]); off += ln
    return arquivos

def gravar_nitro(caminho, arquivos):
    out = struct.pack('>h', len(arquivos))
    for nome, raw in arquivos.items():
        comp = zlib.compress(raw, 9)
        out += struct.pack('>h', len(nome)) + nome.encode()
        out += struct.pack('>i', len(comp)) + comp
    open(caminho, 'wb').write(out)

def lib_json_img(arquivos):
    nome_json = [n for n in arquivos if n.endswith('.json')][0]
    nome_png = [n for n in arquivos if n.endswith('.png')][0]
    return (json.loads(arquivos[nome_json]),
            Image.open(io.BytesIO(arquivos[nome_png])).convert('RGBA'))

def montar_lib(nome, spec, img):
    buf = io.BytesIO(); img.save(buf, format='PNG')
    spec['name'] = nome
    spec['spritesheet']['meta']['image'] = nome + '.png'
    spec['spritesheet']['meta']['size'] = {'w': img.width, 'h': img.height}
    gravar_nitro(os.path.join(FIG, nome + '.nitro'),
                 {nome + '.json': json.dumps(spec).encode(),
                  nome + '.png': buf.getvalue()})
    print('lib', nome, img.size)

def recolorir(img, funcao):
    px = img.load()
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = funcao(r, g, b) + (a,)
    return img

def roxo_para_verde(r, g, b):
    # capuz/manto roxos do demonio -> verde do Destino
    if b > r and b > g:
        return (int(g * 0.75 + r * 0.25), int(b * 0.72), int(g * 0.8))
    return (r, g, b)

def renomear(spec, trocas):
    # trocas: lista de (de, para) aplicadas nos nomes de assets/frames
    def novo(nome):
        for de, para in trocas:
            nome = nome.replace(de, para)
        return nome
    spec['assets'] = {novo(k): v for k, v in spec['assets'].items()}
    frames = spec['spritesheet']['frames']
    spec['spritesheet']['frames'] = {novo(k): v for k, v in frames.items()}
    return spec

# ---------- 1. Barba (peca do jogo, fonte que Crystian deu) ----------
destino_barba = os.path.join(FIG, 'acc_face_U_beard1.nitro')
if not os.path.exists(destino_barba):
    urllib.request.urlretrieve(FONTE_BARBA, destino_barba)
    print('baixou acc_face_U_beard1.nitro da fonte')

# ---------- 2. Armadura do Thor (peito do cavaleiro -> camisa) ----------
spec, img = lib_json_img(ler_nitro(os.path.join(FIG, 'jacket_M_knighttop.nitro')))
# turquesa -> aco escuro azulado; prateado continua prateado
def aco_thor(r, g, b):
    if g > 90 and b > 90 and r < 110:  # turquesa
        lum = int(0.35 * r + 0.45 * g + 0.2 * b)
        return (int(lum * 0.72), int(lum * 0.8), int(lum * 0.95))
    return (r, g, b)
img = recolorir(img, aco_thor)
spec = renomear(spec, [('_cc_2784_', '_ch_9101_'), ('_lc_2784_', '_ls_9101_'),
                       ('_rc_2784_', '_rs_9101_'), ('jacket_M_knighttop', 'shirt_M_thorarmor')])
# circulos prateados no peito (frente: direcoes 2 e 3, parado/carregando)
frames = spec['spritesheet']['frames']
for chave, f in list(frames.items()):
    if '_ch_9101_2_0' in chave or '_ch_9101_3_0' in chave:
        fr = f['frame']; d = ImageDraw.Draw(img)
        cx = fr['x'] + fr['w'] // 2; cy = fr['y'] + max(6, fr['h'] // 3)
        for dx, dy in [(-7, 0), (7, 0), (-6, 9), (6, 9)]:
            d.ellipse([cx+dx-3, cy+dy-3, cx+dx+3, cy+dy+3],
                      fill=(196, 205, 214, 255), outline=(70, 78, 88, 255))
# andando/sentado: reaproveita o peito parado com deslocamento do manto
spec_manto, _ = lib_json_img(ler_nitro(os.path.join(FIG, 'shirt_M_demoncloak.nitro')))
for acao in ['wlk', 'sit']:
    for dir_ in range(8):
        for quadro in range(4):
            chave = f'h_{acao}_ch_9101_{dir_}_{quadro}'
            base = f'h_std_ch_9101_{min(dir_, 3) if dir_ < 7 else 7}_0'
            ref_manto = f'h_{acao}_ch_2779_{dir_}_{quadro}'
            if chave in spec['assets'] or base not in spec['assets']:
                continue
            if acao == 'sit' and dir_ not in (0, 2):
                continue
            spec['assets'][chave] = dict(spec_manto['assets'].get(
                ref_manto, spec['assets'][base]))
            frames['shirt_M_thorarmor_' + chave] = \
                frames['shirt_M_thorarmor_' + base]
montar_lib('shirt_M_thorarmor', spec, img)

# ---------- 3. Capuz verde do Destino ----------
spec, img = lib_json_img(ler_nitro(os.path.join(FIG, 'hat_U_demonhood.nitro')))
img = recolorir(img, roxo_para_verde)
spec = renomear(spec, [('_ha_2777_', '_ha_9102_'), ('hat_U_demonhood', 'hat_U_doomhood')])
montar_lib('hat_U_doomhood', spec, img)

# ---------- 4. Mascara de metal do Destino ----------
spec, img = lib_json_img(ler_nitro(os.path.join(FIG, 'acc_eye_U_skullmask.nitro')))
def metal(r, g, b):
    lum = int(0.35 * r + 0.45 * g + 0.2 * b)
    if lum > 60:
        return (int(lum * 0.78), int(lum * 0.84), int(lum * 0.92))
    return (r, g, b)
img = recolorir(img, metal)
spec = renomear(spec, [('_ea_2231_', '_ea_9103_'), ('acc_eye_U_skullmask', 'acc_eye_U_doommask')])
montar_lib('acc_eye_U_doommask', spec, img)

# ---------- 5. Manto verde do Destino ----------
spec, img = lib_json_img(ler_nitro(os.path.join(FIG, 'shirt_M_demoncloak.nitro')))
img = recolorir(img, roxo_para_verde)
spec = renomear(spec, [('_ch_2779_', '_ch_9104_'), ('_ls_2779_', '_ls_9104_'),
                       ('_rs_2779_', '_rs_9104_'), ('shirt_M_demoncloak', 'shirt_M_doomcloak')])
montar_lib('shirt_M_doomcloak', spec, img)

# ---------- 6. Martelo Mjolnir na mao (item 9002) ----------
arquivos = ler_nitro(os.path.join(FIG, 'hh_human_item.nitro'))
spec, img = lib_json_img(arquivos)
if 'h_crr_ri_9002_2_0' not in spec['assets']:
    martelo = Image.new('RGBA', (26, 30), (0, 0, 0, 0))
    d = ImageDraw.Draw(martelo)
    d.rectangle([3, 2, 22, 13], fill=(178, 188, 198, 255), outline=(62, 70, 80, 255))
    d.rectangle([3, 2, 22, 5], fill=(215, 224, 233, 255))
    d.rectangle([10, 13, 15, 27], fill=(122, 82, 48, 255), outline=(70, 46, 26, 255))
    d.line([10, 18, 15, 18], fill=(70, 46, 26, 255))
    d.line([10, 22, 15, 22], fill=(70, 46, 26, 255))
    d.ellipse([10, 26, 15, 30], outline=(150, 110, 60, 255))
    novo = Image.new('RGBA', (img.width, img.height + 34), (0, 0, 0, 0))
    novo.paste(img, (0, 0)); novo.paste(martelo, (0, img.height + 2), martelo)
    for dir_ in range(8):
        ref = spec['assets'].get(f'h_crr_ri_80_{min(dir_, 5)}_0', {'x': -20, 'y': 40})
        chave = f'h_crr_ri_9002_{dir_}_0'
        spec['assets'][chave] = {'x': ref['x'] - 4, 'y': ref['y'] + 6}
        spec['spritesheet']['frames']['hh_human_item_' + chave] = {
            'frame': {'x': 0, 'y': img.height + 2, 'w': 26, 'h': 30},
            'rotated': False, 'trimmed': False,
            'spriteSourceSize': {'x': 0, 'y': 0, 'w': 26, 'h': 30},
            'sourceSize': {'w': 26, 'h': 30}, 'pivot': {'x': 0.5, 'y': 0.5}}
    montar_lib('hh_human_item', spec, novo)
else:
    print('martelo ja existe no hh_human_item')

# ---------- 7. FigureData / FigureMap ----------
fd = json.load(open(os.path.join(GAMEDATA, 'FigureData.json')))
fm = json.load(open(os.path.join(GAMEDATA, 'FigureMap.json')))

def garantir_set(tipo, set_id, partes, ocultas=None):
    for st in fd['setTypes']:
        if st['type'] == tipo:
            if any(s['id'] == set_id for s in st['sets']):
                return
            novo = {'id': set_id, 'gender': 'U', 'club': 0, 'colorable': True,
                    'selectable': True, 'preselectable': False, 'sellable': False,
                    'parts': [{'id': pid, 'type': pt, 'colorable': True,
                               'index': 0, 'colorindex': 1} for pid, pt in partes]}
            if ocultas:
                novo['hiddenLayers'] = [{'partType': h} for h in ocultas]
            st['sets'].append(novo); print('set', tipo, set_id); return

def garantir_lib(lib_id, partes):
    if any(l['id'] == lib_id for l in fm['libraries']):
        return
    fm['libraries'].append({'id': lib_id, 'revision': 1,
                            'parts': [{'id': pid, 'type': pt} for pid, pt in partes]})
    print('figuremap', lib_id)

garantir_set('fa', 3344, [(2585, 'fa')])
garantir_lib('acc_face_U_beard1', [(2585, 'fa')])
garantir_set('ch', 9101, [(9101, 'ch'), (9101, 'ls'), (9101, 'rs')])
garantir_lib('shirt_M_thorarmor', [(9101, 'ch'), (9101, 'ls'), (9101, 'rs')])
garantir_set('ha', 9102, [(9102, 'ha')], ocultas=['hrb'])
garantir_lib('hat_U_doomhood', [(9102, 'ha')])
garantir_set('ea', 9103, [(9103, 'ea')])
garantir_lib('acc_eye_U_doommask', [(9103, 'ea')])
garantir_set('ch', 9104, [(9104, 'ch'), (9104, 'ls'), (9104, 'rs')])
garantir_lib('shirt_M_doomcloak', [(9104, 'ch'), (9104, 'ls'), (9104, 'rs')])

json.dump(fd, open(os.path.join(GAMEDATA, 'FigureData.json'), 'w'))
json.dump(fm, open(os.path.join(GAMEDATA, 'FigureMap.json'), 'w'))
print('fantasias Thor e Doutor Destino prontas')
