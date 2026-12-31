#!/usr/bin/env python3
"""Cenarios prontos estilo Habbo: cada comodo e renderizado pelo render de
quarto da furni.info (planta + piso/parede do Habbo + moveis Habbo nas
direcoes e ordem de profundidade do jogo), em vez de montar na mao.
Os personagens andam/sentam nos tiles certos de cada movel."""
import hashlib, json, math, pathlib, urllib.request
from PIL import Image, ImageDraw, ImageFont

RAIZ = pathlib.Path(__file__).resolve().parent.parent
CACHE = RAIZ / 'tools' / 'cenarios'
CACHE.mkdir(exist_ok=True)
W, H = 900, 2640
FONTE = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

def fonte(n):
    try:
        return ImageFont.truetype(FONTE, n)
    except Exception:
        return ImageFont.load_default()

def plano(larg, alt):
    linhas = ['x' * larg]
    for _ in range(alt - 2):
        linhas.append('x' + '0' * (larg - 2) + 'x')
    linhas.append('x' * larg)
    return '\r'.join(linhas)

def item(nome, x, y, dir=2, z=0):
    return {'classname': nome, 'x': x, 'y': y, 'z': z, 'dir': dir}

# Cada comodo: planta, decoracao do Habbo, moveis e nos de interacao
# (tile onde o funcionario fica + direcao de sentar do movel).
COMODOS = {
 'escritorio': dict(titulo='ESCRITÓRIO', plan=(12, 9), decor=('301', '1401'),
   parede=[{'classname':'art_c20_window','placement':':w=0,3 l=30,60 l'},
           {'classname':'antique_c21_wallclock','placement':':w=10,0 l=10,90 r'}],
   itens=[item('exe_wrkdesk', 1 + i * 2, 1, 2) for i in range(5)] +
         [item('army_c15_leatherchr', 1 + i * 2, 2, 0) for i in range(5)] +
         [item('classic9_bookshelf', 1, 5, 2), item('exe_s_table', 1, 7, 2),
          item('exe_c15_printer', 1, 7, 2, 0.6), item('exe_rug', 5, 5, 2),
          item('exe_sofa', 3, 7, 4), item('exe_s_table', 5, 6, 2),
          item('classic9_plant', 10, 7, 2), item('ktchn15_coffeemaker', 10, 2, 4)],
   nos={'mesa%d' % i: (1 + i * 2, 2) for i in range(5)} |
       {'frenteMesa%d' % i: (1 + i * 2, 3) for i in range(5)} |
       {'escritorio': (5, 5), 'sofaEscFrente': (5, 7), 'portaEsc': (6, 7),
        'quadro': (2, 5), 'bebedouro': (10, 3), 'estanteLivro': (2, 6),
        'plantaRegar': (9, 7), 'corredorE': (5, 7), 'corredorD': (7, 7)}),
 'copa': dict(titulo='COPA · COZINHA', plan=(12, 9), decor=('301', '1401'),
   parede=[{'classname':'art_c20_window','placement':':w=0,3 l=30,60 l'}],
   itens=[item('ktchn15_fridge', 1, 1, 4), item('hygge_c25_counter1', 2, 1, 4),
          item('ktchn_c15_sink', 3, 1, 4), item('ktchn_c15_stove', 4, 1, 4),
          item('hygge_c25_counter1', 5, 1, 4), item('hygge_c25_counter1', 6, 1, 4),
          item('ktchn_c15_microwave', 6, 1, 4, 1.0), item('ktchn15_coffeemaker', 7, 1, 4), item('carpet_standard', 5, 5, 2),
          item('hc_roundtable', 3, 5, 2), item('hc_chr', 2, 5, 2), item('hc_chr', 4, 5, 6),
          item('hc_roundtable', 8, 5, 2), item('hc_chr', 7, 5, 2), item('hc_chr', 9, 5, 6),
          item('coffee_cup', 3, 5, 2, 0.8), item('coffee_cup', 8, 5, 2, 0.8),
          item('classic9_plant', 10, 7, 2)],
   nos={'copaFora': (6, 7), 'copaPorta': (6, 7), 'copaDentro': (6, 6),
        'copaMeio': (5, 6), 'copaTopo': (5, 3), 'copaMesa1': (2, 5, 0, 46),
        'copaMesa2': (7, 5, 0, 46), 'copaBalcao': (6, 2), 'copaGeladeira': (1, 2),
        'copaBaixo': (5, 7), 'copaSaidaBaixo': (2, 7)}),
 'descanso': dict(titulo='DESCANSO', plan=(12, 9), decor=('601', '501'),
   parede=[{'classname':'art_c20_window','placement':':w=0,3 l=30,60 l'}],
   itens=[item('bed_budget_one', 2, 2, 0), item('anna_lamp*1', 1, 3, 2),
          item('exe_sofa', 8, 2, 0), item('club_sofa', 3, 6, 2),
          item('exe_s_table', 6, 5, 2), item('exe_rug', 6, 5, 2),
          item('bookpile', 6, 5, 2, 0.6), item('classic9_bookshelf', 1, 6, 2),
          item('classic9_plant', 10, 7, 2)],
   nos={'descansoPorta': (6, 7), 'sofaFrente': (7, 5), 'sofa1': (8, 1, 0, 16),
        'sofa2': (8, 2, 0, 16), 'camaPe': (2, 4), 'cama': (2, 3, 0, 16),
        'poltronaFrente': (4, 6), 'poltrona': (3, 6, 0, 38), 'descansoBaixo': (8, 7)}),
 'lazer': dict(titulo='LAZER', plan=(12, 9), decor=('111', '1001'),
   parede=[{'classname':'art_c20_window','placement':':w=0,3 l=30,60 l'}],
   itens=[item('hc_tv', 5, 1, 4), item('exe_sofa', 5, 4, 4),
          item('exe_rug', 5, 3, 2), item('arcade_cab', 1, 2, 2),
          item('hc_djset', 10, 2, 4), item('bling15_pooltable', 8, 6, 2),
          item('classic9_plant', 1, 7, 2)],
   nos={'corredorBaixoE': (2, 7), 'corredorBaixoD': (9, 7), 'lazerDir': (9, 4),
        'lazerEsq': (2, 5), 'lazerMeio': (5, 6), 'lazerEntrada': (6, 7),
        'conversa1': (3, 6), 'conversa2': (4, 7), 'tvFrente': (5, 5),
        'tv1': (4, 4, 20, 74), 'tv2': (6, 4, -6, 74), 'fliperama': (2, 3),
        'sinucaTopo': (8, 5), 'sinuca': (7, 6), 'lazerPlanta': (2, 7)}),
 'reuniao': dict(titulo='SALA DE REUNIÃO', plan=(12, 9), decor=('301', '1401'),
   parede=[{'classname':'school_chalkboard','placement':':w=4,0 l=30,80 r'}],
   itens=[item('hc_tv', 5, 1, 4), item('hc_exe_table', 5, 4, 2),
          item('army_c15_leatherchr', 3, 4, 2), item('army_c15_leatherchr', 8, 4, 6),
          item('army_c15_leatherchr', 5, 6, 0), item('classic9_bookshelf', 1, 4, 2),
          item('classic9_plant', 10, 2, 2), item('exe_rug', 5, 4, 2)],
   nos={'escada': (6, 7), 'reuniaoEntrada': (6, 6), 'reuniao1': (3, 4, 0, 14),
        'reuniao2': (8, 4, 0, 14), 'reuniao3': (5, 6, 0, 14), 'reuniaoTela': (5, 2)}),
 'banheiro': dict(titulo='BANHEIRO', plan=(12, 9), decor=('601', '501'),
   itens=[item('bath', 2, 1, 2), item('bathroom_sinkmodule1', 6, 1, 4),
          item('toilet', 9, 1, 4), item('bathroom_shower1', 10, 2, 6),
          item('carpet_standard', 5, 5, 2), item('classic9_plant', 1, 7, 2)],
   nos={'banheiroPorta': (6, 7), 'banheiroPia': (6, 2), 'banheiroEspelho': (6, 3)}),
 'varanda': dict(titulo='VARANDA', plan=(12, 9), decor=('301', '1401'),
   itens=[item('anna_sofa*1', 7, 2, 0), item('hc_chr', 3, 4, 2),
          item('exe_s_table', 5, 5, 2), item('classic9_plant', 1, 2, 2),
          item('classic9_plant', 10, 2, 2), item('anna_lamp*1', 10, 6, 2),
          item('exe_rug', 6, 5, 2)],
   nos={'varandaPorta': (6, 7), 'varandaCadeira': (3, 4, 0, 40), 'varandaSofa': (8, 3, 0, 40)}),
 'quintal': dict(titulo='QUINTAL', plan=(12, 9), decor=('201', '1401'),
   itens=[item('bw_pool_a2', 8, 3, 2), item('hc_roundtable', 3, 5, 2),
          item('hc_chr', 2, 5, 2), item('hc_chr', 4, 5, 6),
          item('autumn_c20_bench', 5, 2, 4), item('classic2_grill', 1, 1, 2),
          item('classic9_plant', 1, 7, 2), item('classic9_plant', 10, 7, 2),
          item('hc_bigvase', 6, 1, 2)],
   nos={'quintalEntrada': (6, 7), 'quintalPicnic': (2, 5, 0, 46),
        'quintalPiscina': (8, 5), 'quintalChurrasco': (2, 3),
        'quintalBanco': (5, 2, 0, 36)}),
 'cinema': dict(titulo='CINEMA DA EQUIPE', plan=(12, 13), decor=('111', '1301'),
   parede=[{'classname': 'cine_screen', 'placement': ':w=4,0 l=20,170 r'}],
   itens=[item('cine_pstr_0', 1, 4, 2), item('cine_pstr_1', 10, 4, 6)] +
         [item('theatre_seat', 2 + i * 2, 8, 0) for i in range(5)] +
         [item('theatre_seat', 2 + i * 2, 10, 0) for i in range(5)] +
         [item('cine_projector', 8, 11, 0), item('cine_light1', 1, 10, 2),
          item('cine_light1', 10, 10, 6)],
   nos={'projetor': (8, 11)} |
       {'poltrona%d' % (i + 1): (2 + i * 2, 8, 0, 34) for i in range(5)} |
       {'poltronaFrente%d' % (i + 1): (2 + i * 2, 9) for i in range(5)} |
       {'cinemaCorredor': (5, 11)}),
 'saguao': dict(titulo='SAGUÃO · BILHETERIA E PIPOCA', plan=(12, 9),
   decor=('111', '1301'),
   itens=[item('cine_ticket_booth', 2, 2, 4), item('cine_popcorn', 8, 2, 4),
          item('cine_soda', 10, 4, 6), item('cine_bigcorn', 7, 4, 4),
          item('cine_pstr_0', 1, 6, 2), item('cine_pstr_1', 10, 7, 6),
          item('exe_rug', 5, 6, 2)],
   nos={'portaCinema': (6, 7), 'bilheteria': (2, 3), 'pipoqueira': (8, 3),
        'refrigerante': (9, 5)}),
}
for i, (nome, parede) in enumerate([('MUSE PRINCIPAL', '201'), ('PROGRAMADOR', '401'),
        ('REVISOR', '601'), ('TESTADOR', '801'), ('VISUAL', '1001')]):
    COMODOS['quarto%d' % i] = dict(titulo='QUARTO · ' + nome, plan=(11, 8),
        decor=('301', parede),
        itens=[item('bed_budget_one', 2, 2, 0), item('anna_lamp*1', 1, 3, 2),
               item('exe_wrkdesk', 8, 1, 2), item('army_c15_leatherchr', 8, 2, 0),
               item('exe_rug', 5, 5, 2), item('classic9_plant', 9, 6, 2),
               item('club_sofa', 2, 6, 2)],
        nos={'porta%d' % i: (5, 6), 'cama%d' % i: (2, 3, 0, 16), 'quarto%d' % i: (5, 5)})
COMODOS['salinha'] = dict(titulo='SALINHA COMUM', plan=(11, 8), decor=('111', '201'),
    itens=[item('hc_tv', 5, 1, 4), item('exe_sofa', 5, 4, 4),
           item('hc_roundtable', 2, 5, 2), item('arcade_cab', 9, 3, 6),
           item('classic9_plant', 1, 2, 2), item('exe_rug', 5, 3, 2)],
    nos={'salaComum': (5, 5), 'escada': (5, 6), 'corredorTopo': (5, 6),
         'corredorBaixo': (5, 6)})

def renderizar(nome, comodo):
    spec = {'version': 1, 'plan': plano(*comodo['plan']),
            'decor': {'floor': comodo['decor'][0], 'wallpaper': comodo['decor'][1]},
            'items': comodo['itens']}
    if comodo.get('parede'):
        spec['wallItems'] = comodo['parede']
    chave = hashlib.sha1(json.dumps(spec, sort_keys=True).encode()).hexdigest()[:12]
    arquivo = CACHE / ('%s-%s.png' % (nome, chave))
    meta_arquivo = CACHE / ('%s-%s.json' % (nome, chave))
    if arquivo.exists() and meta_arquivo.exists():
        return Image.open(arquivo).convert('RGBA'), json.load(open(meta_arquivo))
    import subprocess, tempfile
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as tf:
        json.dump(spec, tf); spec_arquivo = tf.name
    saida = subprocess.run(['curl', '-s', '-D', '-', '-H', 'Content-Type: application/json',
                            '--data', '@' + spec_arquivo,
                            'https://api.furni.info/v1/render/room@2x.png',
                            '-o', str(arquivo)], capture_output=True, text=True, timeout=180)
    cabecalhos = {}
    for linha in saida.stdout.splitlines():
        if ':' in linha:
            k, v = linha.split(':', 1); cabecalhos[k.strip().lower()] = v.strip()
    origem = cabecalhos.get('x-render-tile-origin', '0,0')
    avisos = cabecalhos.get('x-render-warnings', '')
    dados = arquivo.read_bytes()
    if dados[:4] != b'\x89PNG':
        raise RuntimeError('%s: render falhou: %s' % (nome, dados[:200]))
    meta = {'origem': [int(v) for v in origem.split(',')], 'avisos': avisos}
    json.dump(meta, open(meta_arquivo, 'w'))
    print(nome, 'renderizado', avisos or 'sem avisos')
    return Image.open(arquivo).convert('RGBA'), meta

def montar_andar(nome_arquivo, lista, escala=0.68):
    """lista: [(comodo, altura_slot)] empilhados no mapa 900x2640."""
    img = Image.new('RGB', (W, H), (24, 34, 28))
    dr = ImageDraw.Draw(img, 'RGBA')
    nos = {}
    y0 = 0
    for nome, slot in lista:
        comodo = COMODOS[nome]
        cena, meta = renderizar(nome, comodo)
        escala_c = W / cena.width
        larg = W; alt = round(cena.height * escala_c)
        x0 = 0
        y_cena = y0 + max(48, (slot - alt) // 2)
        # fundo do comodo preenchendo o espaco todo, sem preto sobrando
        for yy in range(y0, y0 + slot):
            t = (yy - y0) / slot
            cor = (round(38 + 26 * t), round(58 + 30 * t), round(44 + 22 * t))
            dr.line([(0, yy), (W, yy)], fill=cor)
        dr.rectangle([0, y0 + slot - 6, W, y0 + slot], fill=(18, 28, 22))
        cena_r = cena.resize((larg, alt), Image.NEAREST)
        img.paste(cena_r, (x0, y_cena), cena_r)
        # plaquinha do comodo
        tw = dr.textlength(comodo['titulo'], font=fonte(25)) + 44
        dr.rounded_rectangle([(W - tw) / 2, y0 + 10, (W + tw) / 2, y0 + 56], 22,
                             fill=(10, 24, 16, 235))
        dr.text((W / 2, y0 + 34), comodo['titulo'], font=fonte(25),
                fill=(217, 247, 184), anchor='mm')
        ox, oy = meta['origem']
        for no, valores in comodo['nos'].items():
            tx, ty = valores[0], valores[1]
            dx = valores[2] if len(valores) > 2 else 0
            dy = valores[3] if len(valores) > 3 else 0
            px = ox + (tx - ty) * 64
            py = oy + (tx + ty) * 32
            nos[no] = [round(x0 + px * escala_c + dx), round(y_cena + py * escala_c + dy)]
        y0 += slot
    img.save(RAIZ / 'assets' / nome_arquivo, quality=90)
    return img, nos

FOLHA = None
def sprite(seat, coluna, larg=76):
    global FOLHA
    if FOLHA is None:
        FOLHA = Image.open(RAIZ / 'assets' / 'habbo' / 'personagens-habbo.png').convert('RGBA')
    return FOLHA.crop((coluna * 64, seat * 110, coluna * 64 + 64, seat * 110 + 110)) \
        .resize((larg, round(larg * 110 / 64)), Image.NEAREST)

def direcao(vx, vy):
    return (round(math.atan2(vx, -vy) / (math.pi / 4)) - 1) % 8

def previa(nome, mapa, recorte, rotas, escala=0.62, extras=(), bolt=False):
    base = mapa.crop(recorte)
    larg = round(base.width * escala); alt = round(base.height * escala)
    quadros = []
    for f in range(34):
        img = base.resize((larg, alt)).convert('RGBA')
        dr = ImageDraw.Draw(img, 'RGBA')
        dr.rounded_rectangle([8, 8, 360, 46], 16, fill=(10, 24, 16, 235))
        dr.text((22, 27), 'PRÉVIA · ' + nome, font=fonte(20),
                fill=(166, 247, 80), anchor='lm')
        for seat, pontos, coluna_fim in sorted(rotas, key=lambda r: r[1][-1][1]):
            trechos, soma = [], 0
            for a, b in zip(pontos, pontos[1:]):
                d = math.hypot(b[0] - a[0], b[1] - a[1]); trechos.append(d); soma += d
            alvo = soma * min(1, f / 22)
            x, y = pontos[-1]; vx, vy = 0, -1; acc = 0
            for (a, b), d in zip(zip(pontos, pontos[1:]), trechos):
                if acc + d >= alvo:
                    t = (alvo - acc) / d if d else 0
                    x = a[0] + (b[0] - a[0]) * t; y = a[1] + (b[1] - a[1]) * t
                    vx, vy = b[0] - a[0], b[1] - a[1]
                    break
                acc += d
            x = (x - recorte[0]) * escala; y = (y - recorte[1]) * escala
            if f < 22:
                coluna = 8 + direcao(vx, vy) * 4 + (f % 4)
                dy = 0
            elif f < 25:
                coluna = (coluna_fim - 71 if coluna_fim >= 71 else
                          coluna_fim - 40 if 40 <= coluna_fim < 48 else 0)
                dy = 0
            elif f < 30:
                coluna = coluna_fim
                dy = (f - 30) * 4
            else:
                coluna = coluna_fim; dy = 0
            sp = sprite(seat, coluna, round(84 * escala))
            if 48 <= coluna < 56:
                sp = sp.rotate(-30, expand=True, resample=Image.NEAREST)
                img.paste(sp, (round(x - sp.width / 2), round(y - sp.height / 2 - 14)), sp)
            else:
                img.paste(sp, (round(x - sp.width / 2), round(y - sp.height + 5 + dy)), sp)
        for seat, ponto, coluna, texto in extras:
            x = (ponto[0] - recorte[0]) * escala; y = (ponto[1] - recorte[1]) * escala
            sp = sprite(seat, coluna, round(84 * escala))
            if 48 <= coluna < 56:
                sp = sp.rotate(-30, expand=True, resample=Image.NEAREST)
                img.paste(sp, (round(x - sp.width / 2), round(y - sp.height / 2 - 14)), sp)
            else:
                img.paste(sp, (round(x - sp.width / 2), round(y - sp.height + 5)), sp)
            if texto and f > 14:
                tw = dr.textlength(texto, font=fonte(15)) + 22
                dr.rounded_rectangle([x - tw / 2, y - sp.height - 34, x + tw / 2, y - sp.height - 6], 13,
                                     fill=(255, 255, 255, 245))
                dr.text((x, y - sp.height - 20), texto, font=fonte(15), fill=(24, 36, 28), anchor='mm')
        if bolt:
            bx = larg * (0.18 + 0.6 * abs(((f % 34) / 34) * 2 - 1))
            by = alt - 96 - abs(__import__('math').sin(f * 1.4)) * 5
            bimg = Image.open(RAIZ / 'assets' / 'habbo' / 'bolt.png').convert('RGBA')
            bimg = bimg.resize((54, 47), Image.NEAREST)
            if (f % 34) > 17:
                bimg = bimg.transpose(Image.FLIP_LEFT_RIGHT)
            img.paste(bimg, (round(bx), round(by)), bimg)
        quadros.append(img.convert('RGB'))
    destino = RAIZ.parent / 'your_files' / ('agentes-superior-previa-comodo-%s.gif' % nome)
    quadros[0].save(destino, save_all=True, append_images=quadros[1:],
                    duration=170, loop=0, optimize=True)
    print('prévia', destino.name)

if __name__ == '__main__':
    mapa1, n1 = montar_andar('mapa-escritorio.jpg',
        [('escritorio', 660), ('copa', 660), ('descanso', 660), ('lazer', 660)])
    mapa2, n2 = montar_andar('mapa-andar2.jpg',
        [('reuniao', 660), ('banheiro', 660), ('varanda', 660), ('quintal', 660)])
    mapa3, n3 = montar_andar('mapa-quartos.jpg',
        [('quarto%d' % i, 440) for i in range(5)] + [('salinha', 440)], escala=0.60)
    mapa4, n4 = montar_andar('mapa-cinema.jpg',
        [('cinema', 1320), ('saguao', 1320)])
    json.dump({'andar1': n1, 'andar2': n2, 'andar3': n3, 'andar4': n4},
              open('/tmp/nos-cenarios.json', 'w'), ensure_ascii=False, indent=1)
    previa('escritorio', mapa1, (0, 0, 900, 660),
           [(0, [(450, 620), n1['frenteMesa0'], n1['mesa0']], 40),
            (1, [(520, 620), n1['frenteMesa1'], n1['mesa1']], 40),
            (3, [(590, 620), n1['frenteMesa3'], n1['mesa3']], 40)],
           extras=[(2, n1['mesa2'], 40, 'revisando a entrega ✓'),
                   (4, n1['mesa4'], 40, '')], bolt=True)
    previa('copa', mapa1, (0, 660, 900, 1320),
           [(0, [(450, 1280), n1['copaMeio'], n1['copaMesa1']], 73),
            (2, [(560, 1280), n1['copaMeio'], n1['copaMesa2']], 73)],
           extras=[(1, n1['copaBalcao'], 0, 'pegando café ☕'),
                   (3, n1['copaGeladeira'], 0, '')], bolt=True)
    previa('descanso', mapa1, (0, 1320, 900, 1980),
           [(1, [(450, 1940), n1['sofaFrente'], n1['sofa2']], 44),
            (4, [(380, 1940), n1['poltronaFrente'], n1['poltrona']], 42)],
           extras=[(3, n1['cama'], 48, 'descansando 💤'),
                   (0, n1['sofa1'], 44, '')], bolt=True)
    previa('lazer', mapa1, (0, 1980, 900, 2640),
           [(0, [(450, 2600), n1['tvFrente'], n1['tv1']], 40),
            (2, [(560, 2600), n1['tvFrente'], n1['tv2']], 40),
            (4, [(380, 2600), n1['lazerMeio'], n1['sinuca']], 0)],
           extras=[(1, n1['fliperama'], 0, 'recorde novo! 🕹️'),
                   (3, n1['conversa1'], 2, '')], bolt=True)
    previa('andar2', mapa2, (0, 0, 900, 2640),
           [(0, [(450, 620), n2['reuniaoEntrada'], n2['reuniao1']], 42),
            (1, [(560, 620), n2['reuniaoEntrada'], n2['reuniao2']], 46),
            (3, [(450, 2600), n2['quintalEntrada'], n2['quintalPicnic']], 73)],
           escala=0.40)
    previa('quartos', mapa3, (0, 0, 900, 2640),
           [(0, [(450, 400), n3['quarto0'], n3['cama0']], 48),
            (3, [(450, 1720), n3['quarto3'], n3['cama3']], 48)], escala=0.40)
    previa('cinema', mapa4, (0, 0, 900, 2640),
           [(i, [(450 + (i - 2) * 70, 2600), (450 + (i - 2) * 70, 1700),
                 n4['poltronaFrente%d' % (i + 1)], n4['poltrona%d' % (i + 1)]], 71)
            for i in range(5)], escala=0.40)
    print('cenários prontos e prévias geradas')
