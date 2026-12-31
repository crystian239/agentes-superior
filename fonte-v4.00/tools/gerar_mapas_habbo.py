#!/usr/bin/env python3
"""Gera os mapas isométricos estilo Habbo de todos os ambientes,
com objetos Habbo reais do material coletado compondo cada cômodo,
e as prévias GIF cômodo por cômodo."""
import json, math, pathlib
from PIL import Image, ImageDraw, ImageFont

RAIZ = pathlib.Path(__file__).resolve().parent.parent
OBJ = RAIZ / 'assets' / 'habbo-objetos'
W, H = 900, 1760
FONTE = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

def fonte(n):
    try:
        return ImageFont.truetype(FONTE, n)
    except Exception:
        return ImageFont.load_default()

def objeto(nome, larg):
    if '@' in nome:
        base, direcao = nome.split('@')
        caminho = RAIZ / 'tools' / 'moveis-dir' / (base + '-' + direcao + '.png')
    else:
        caminho = OBJ / (nome + '.png')
    im = Image.open(caminho).convert('RGBA')
    alt = round(larg * im.height / im.width)
    return im.resize((larg, alt), Image.NEAREST)

def iso(cx, topo, tile, gx, gy):
    return (cx + (gx - gy) * tile / 2, topo + (gx + gy) * tile / 4)

def comodo(img, cx, y0, altura, titulo, parede_e, parede_d, piso1, piso2,
           objetos, tile=84, grade=8, parede_alt=96):
    """Um cômodo Habbo: duas paredes atrás, piso isométrico em losangos,
    objetos Habbo reais assentados nos losangos."""
    dr = ImageDraw.Draw(img, 'RGBA')
    topo = y0 + parede_alt + 6
    cima = iso(cx, topo, tile, 0, 0)
    esquerda = iso(cx, topo, tile, 0, grade)
    direita = iso(cx, topo, tile, grade, 0)
    baixo = iso(cx, topo, tile, grade, grade)
    # paredes
    dr.polygon([cima, esquerda, (esquerda[0], esquerda[1] - parede_alt),
                (cima[0], cima[1] - parede_alt)], fill=parede_e)
    dr.polygon([cima, direita, (direita[0], direita[1] - parede_alt),
                (cima[0], cima[1] - parede_alt)], fill=parede_d)
    # rodapé das paredes
    dr.line([cima, esquerda], fill=(0, 0, 0, 70), width=5)
    dr.line([cima, direita], fill=(0, 0, 0, 70), width=5)
    # piso em losangos
    for gx in range(grade):
        for gy in range(grade):
            p1 = iso(cx, topo, tile, gx, gy)
            p2 = iso(cx, topo, tile, gx + 1, gy)
            p3 = iso(cx, topo, tile, gx + 1, gy + 1)
            p4 = iso(cx, topo, tile, gx, gy + 1)
            cor = piso1 if (gx + gy) % 2 == 0 else piso2
            dr.polygon([p1, p2, p3, p4], fill=cor, outline=(0, 0, 0, 28))
    # borda do piso (espessura estilo Habbo)
    dr.polygon([esquerda, baixo, (baixo[0], baixo[1] + 16),
                (esquerda[0], esquerda[1] + 16)], fill=(96, 78, 60))
    dr.polygon([direita, baixo, (baixo[0], baixo[1] + 16),
                (direita[0], direita[1] + 16)], fill=(78, 62, 48))
    # objetos de trás para frente
    for nome, gx, gy, larg in sorted(objetos, key=lambda o: o[1] + o[2]):
        x, y = iso(cx, topo, tile, gx, gy)
        im = objeto(nome, larg)
        img.paste(im, (round(x - larg / 2), round(y - im.height + 10)), im)
    # plaquinha do cômodo
    dr = ImageDraw.Draw(img, 'RGBA')
    tw = dr.textlength(titulo, font=fonte(24)) + 36
    x0 = cx - tw / 2
    dr.rounded_rectangle([x0, y0 + 10, x0 + tw, y0 + 52], 20, fill=(10, 24, 16, 235))
    dr.text((cx, y0 + 32), titulo, font=fonte(24), fill=(217, 247, 184), anchor='mm')
    return topo

def nos(cx, topo, tile, grade_nos):
    resultado = {}
    for nome, valores in grade_nos.items():
        gx, gy = valores[0], valores[1]
        dx = valores[2] if len(valores) > 2 else 0
        dy = valores[3] if len(valores) > 3 else 0
        x, y = iso(cx, topo, tile, gx, gy)
        resultado[nome] = [round(x + dx), round(y + dy)]
    return resultado

# ---------------------------------------------------------------- andar 1
def andar1():
    img = Image.new('RGB', (W, H), (38, 44, 40))
    todos = {}
    # ESCRITÓRIO
    topo = comodo(img, 450, 0, 440, 'ESCRITÓRIO', (196, 222, 190), (170, 205, 168),
                  (222, 214, 190), (205, 196, 170),
                  [('hc_bkshlf', 0.6, 1.2, 92), ('exe_plant', 7.4, 0.6, 62),
                   ('hc_wall_lamp', 4, 0.2, 44),
                   ('brbirthday_c25_waterfilter', 7.7, 5.4, 44)] +
                  [('exe_wrkdesk', 1 + i * 1.5, 1.6, 104) for i in range(5)] +
                  [('exe_chair@dir0', 1 + i * 1.5, 2.6, 62) for i in range(5)] +
                  [('exe_rug', 4, 6.6, 190)])
    todos.update(nos(450, topo, 84, {
        'mesa0': (1, 2.6, 10, 12), 'mesa1': (2.5, 2.6, 10, 12), 'mesa2': (4, 2.6, 10, 12),
        'mesa3': (5.5, 2.6, 10, 12), 'mesa4': (7, 2.6, 10, 12),
        'frenteMesa0': (1, 4.3), 'frenteMesa1': (2.5, 4.3), 'frenteMesa2': (4, 4.3),
        'frenteMesa3': (5.5, 4.3), 'frenteMesa4': (7, 4.3),
        'escritorio': (4, 5.8),
        'sofaEscFrente': (6.6, 5.4), 'portaEsc': (4, 7.7), 'quadro': (4, 1.0),
        'bebedouro': (7.0, 6.0), 'estanteLivro': (1.2, 2.8), 'plantaRegar': (6.8, 1.6)}))
    # COPA
    topo = comodo(img, 450, 440, 440, 'COPA · COZINHA', (240, 220, 180), (226, 198, 152),
                  (238, 224, 196), (222, 202, 168),
                  [('fridge', 0.8, 1.0, 66), ('exe_bardesk', 4, 0.9, 150),
                   ('hc_roundtable', 2.2, 4.2, 104), ('hc_roundtable', 5.8, 4.2, 104),
                   ('hc_chr@dir0', 1.4, 5.2, 52), ('hc_chr@dir0', 3.0, 5.2, 52),
                   ('hc_chr@dir0', 5.0, 5.2, 52), ('hc_chr@dir0', 6.6, 5.2, 52),
                   ('exe_plant', 7.4, 1.2, 58)])
    todos.update(nos(450, topo, 84, {
        'copaFora': (4, 7.7), 'copaPorta': (3.4, 7.2), 'copaDentro': (4, 6.4),
        'copaMeio': (4, 6.2), 'copaTopo': (4, 2.6),
        'copaMesa1': (1.4, 5.2, 4, 8), 'copaMesa2': (5.0, 5.2, 4, 8),
        'copaBalcao': (4, 2.2), 'copaGeladeira': (0.9, 2.3),
        'copaBaixo': (4, 7.0), 'copaSaidaBaixo': (1.2, 7.4)}))
    # DESCANSO
    topo = comodo(img, 450, 880, 440, 'DESCANSO', (188, 205, 232), (164, 186, 220),
                  (214, 224, 238), (196, 210, 230),
                  [('bed_budget_one@dir0', 1.4, 1.8, 150), ('exe_sofa@dir4', 5.6, 1.8, 190),
                   ('exe_light', 7.3, 2.6, 48), ('exe_rug', 4.6, 6.0, 240),
                   ('anna_sofa_1@dir0', 1.8, 4.8, 130), ('exe_plant', 7.4, 0.8, 58)])
    todos.update(nos(450, topo, 84, {
        'descansoPorta': (4, 7.7), 'sofaFrente': (5.6, 4.4),
        'sofa1': (5.6, 1.0, 26, -54), 'sofa2': (5.6, 2.6, 26, -54),
        'camaPe': (1.4, 4.2), 'cama': (1.4, 1.8, 28, -18),
        'poltronaFrente': (1.8, 6.4), 'poltrona': (1.8, 4.8, 16, -12),
        'descansoBaixo': (6.8, 7.4)}))
    # LAZER
    topo = comodo(img, 450, 1320, 440, 'LAZER', (216, 196, 238), (194, 170, 226),
                  (228, 216, 244), (210, 194, 234),
                  [('hc_tv', 4, 0.9, 104), ('exe_sofa@dir0', 3.6, 4.2, 200),
                   ('arcade_cab', 0.9, 2.2, 76), ('hc_djset', 7.1, 1.6, 120),
                   ('bling15_pooltable', 6.4, 6.0, 160), ('exe_plant', 0.7, 6.4, 58)])
    todos.update(nos(450, topo, 84, {
        'corredorE': (3.4, 0.6), 'corredorD': (4.6, 0.6),
        'corredorBaixoE': (1.2, 0.8), 'corredorBaixoD': (6.8, 0.8),
        'lazerDir': (6.8, 2.8), 'lazerEsq': (1.6, 5.0), 'lazerMeio': (4, 6.8),
        'lazerEntrada': (4, 7.7), 'conversa1': (2.6, 6.6), 'conversa2': (3.8, 6.6),
        'tvFrente': (3.6, 5.8), 'tv1': (2.9, 4.2, 14, -16), 'tv2': (4.3, 4.2, 14, -16),
        'fliperama': (1.5, 3.2), 'sinucaTopo': (6.4, 4.2), 'sinuca': (6.4, 7.5),
        'lazerPlanta': (1.3, 6.8)}))
    # corredores ligando os cômodos (nós de passagem nas portas)
    todos['corredorE'] = [410, 445]; todos['corredorD'] = [490, 445]
    todos['corredorBaixoE'] = [180, 1325]; todos['corredorBaixoD'] = [720, 1325]
    img.save(RAIZ / 'assets' / 'mapa-escritorio.jpg', quality=90)
    return img, todos

# ---------------------------------------------------------------- andar 2
def andar2():
    img = Image.new('RGB', (W, H), (36, 44, 48))
    todos = {}
    topo = comodo(img, 450, 0, 586, 'SALA DE REUNIÃO', (200, 224, 214), (176, 208, 198),
                  (224, 228, 216), (206, 214, 198),
                  [('hc_tv', 4, 0.8, 110), ('hc_exe_table', 4, 3.6, 240),
                   ('exe_chair@dir2', 2.4, 3.4, 76), ('exe_chair@dir4', 5.6, 3.4, 76),
                   ('exe_chair@dir0', 4, 5.2, 76), ('hc_bkshlf', 0.7, 1.4, 88),
                   ('exe_plant', 7.3, 1.0, 60)], tile=92, parede_alt=150)
    todos.update(nos(450, topo, 92, {
        'escada': (4, 7.7), 'reuniaoEntrada': (4, 6.4),
        'reuniao1': (2.4, 3.4, -14, 2), 'reuniao2': (5.6, 3.4, 10, -4),
        'reuniao3': (4, 5.2, 0, 12), 'reuniaoTela': (4, 2.0)}))
    topo = comodo(img, 225, 586, 586, 'BANHEIRO', (196, 228, 236), (170, 212, 226),
                  (226, 240, 244), (206, 228, 238),
                  [('bath', 1.8, 1.6, 124), ('toilet', 6.4, 1.2, 54),
                   ('bathroom_sinkmodule1', 4.2, 0.8, 72),
                   ('bathroom_shower1', 6.2, 4.8, 72)], tile=54, parede_alt=140)
    todos.update(nos(225, topo, 54, {
        'banheiroPorta': (4, 7.6), 'banheiroPia': (4.2, 2.2), 'banheiroEspelho': (4.2, 3.4)}))
    topo = comodo(img, 675, 586, 586, 'VARANDA', (238, 224, 190), (226, 206, 164),
                  (232, 216, 186), (216, 196, 162),
                  [('anna_sofa_1@dir4', 5.4, 2.2, 140), ('hc_chr@dir4', 2.2, 3.0, 54),
                   ('exe_plant', 0.8, 1.0, 62), ('exe_plant', 7.2, 1.0, 62),
                   ('exe_light', 7.0, 4.4, 46)], tile=54, parede_alt=140)
    todos.update(nos(675, topo, 54, {
        'varandaPorta': (4, 7.6), 'varandaCadeira': (2.2, 3.0, 0, 6),
        'varandaSofa': (5.4, 2.2, 0, -18)}))
    topo = comodo(img, 450, 1173, 587, 'QUINTAL', (170, 220, 170), (146, 202, 150),
                  (168, 216, 150), (146, 200, 130),
                  [('bw_pool_a2', 6.0, 3.2, 210), ('hc_roundtable', 2.0, 4.6, 110),
                   ('hc_chr@dir0', 1.2, 5.6, 52), ('hc_chr@dir0', 2.8, 5.6, 52),
                   ('autumn_c20_bench', 3.6, 2.6, 110), ('classic2_grill', 1.0, 2.2, 76),
                   ('exe_plant', 0.7, 1.0, 70), ('exe_plant', 7.3, 0.8, 70),
                   ('hc_bigvase', 4, 1.2, 62)], tile=92, parede_alt=130)
    todos.update(nos(450, topo, 92, {
        'quintalEntrada': (4, 7.7), 'quintalPicnic': (1.2, 5.6, 4, 8),
        'quintalPiscina': (6.0, 5.4), 'quintalChurrasco': (1.5, 3.8),
        'quintalBanco': (3.6, 2.6, 0, 0)}))
    img.save(RAIZ / 'assets' / 'mapa-andar2.jpg', quality=90)
    return img, todos

# ---------------------------------------------------------------- quartos
def quartos():
    img = Image.new('RGB', (W, H), (40, 38, 52))
    todos = {}
    cores = [((196, 232, 180), (170, 216, 156)), ((180, 220, 240), (156, 202, 230)),
             ((246, 226, 170), (236, 208, 140)), ((248, 206, 226), (238, 182, 210)),
             ((216, 196, 248), (196, 170, 238))]
    nomes = ['MUSE PRINCIPAL', 'PROGRAMADOR', 'REVISOR', 'TESTADOR', 'VISUAL']
    pos = [(225, 0), (675, 0), (225, 586), (675, 586), (225, 1173)]
    for i in range(5):
        cx, y0 = pos[i]
        topo = comodo(img, cx, y0, 586, 'QUARTO · ' + nomes[i],
                      cores[i][0], cores[i][1], (232, 226, 214), (216, 208, 192),
                      [('bed_budget_one@dir0', 2.0, 2.0, 150), ('exe_wrkdesk', 6.0, 1.4, 92),
                       ('exe_chair@dir0', 6.0, 2.8, 56), ('exe_light', 0.8, 4.2, 46),
                       ('exe_rug', 4, 5.6, 150), ('exe_plant', 7.2, 0.8, 54)],
                      tile=54, parede_alt=140)
        todos.update(nos(cx, topo, 54, {
            'porta%d' % i: (4, 7.6), 'cama%d' % i: (2.0, 2.0, 28, -18),
            'quarto%d' % i: (4, 5.6)}))
    topo = comodo(img, 675, 1173, 587, 'SALINHA COMUM', (226, 214, 196), (210, 194, 172),
                  (230, 220, 202), (214, 200, 180),
                  [('exe_sofa@dir0', 4, 2.6, 180), ('hc_tv', 4, 0.8, 96),
                   ('hc_roundtable', 2.0, 5.2, 96), ('arcade_cab', 6.8, 3.4, 72),
                   ('exe_plant', 0.8, 1.0, 58)], tile=54, parede_alt=140)
    todos.update(nos(675, topo, 54, {'salaComum': (4, 5.0)}))
    todos['escada'] = [450, 1130]
    todos['corredorTopo'] = [450, 586]
    todos['corredorBaixo'] = [450, 1173]
    img.save(RAIZ / 'assets' / 'mapa-quartos.jpg', quality=90)
    return img, todos

# ---------------------------------------------------------------- cinema
def cinema():
    img = Image.new('RGB', (W, H), (26, 20, 38))
    # SALA DE CINEMA (metade de cima): telão, cortinas, poltronas para todos
    topo = comodo(img, 450, 0, 980, 'CINEMA DA EQUIPE', (92, 52, 84), (76, 42, 72),
                  (72, 44, 66), (60, 36, 56),
                  [('cine_curtain_red', 0.9, 0.7, 300), ('cine_curtain_red', 7.1, 0.7, 300),
                   ('cine_screen', 4, 0.6, 400),
                   ('cine_pstr_0', 0.5, 3.6, 84), ('cine_pstr_1', 7.5, 3.6, 84),
                   ('cine_light1', 0.5, 5.8, 50), ('cine_light1', 7.5, 5.8, 50)] +
                  [('cine_starchair@dir0', 1.6 + i * 1.2, 4.8, 96) for i in range(5)] +
                  [('cine_starchair@dir0', 1.6 + i * 1.2, 6.4, 96) for i in range(5)] +
                  [('cine_projector', 4, 8.0, 104)],
                  tile=92, grade=8, parede_alt=330)
    todos = nos(450, topo, 92, {
        'projetor': (4, 8.5),
        'poltrona1': (1.6, 4.8, 0, 0), 'poltrona2': (2.8, 4.8, 0, 0),
        'poltrona3': (4, 4.8, 0, 0), 'poltrona4': (5.2, 4.8, 0, 0),
        'poltrona5': (6.4, 4.8, 0, 0),
        'poltronaFrente1': (1.6, 5.9), 'poltronaFrente2': (2.8, 5.9),
        'poltronaFrente3': (4, 5.9), 'poltronaFrente4': (5.2, 5.9),
        'poltronaFrente5': (6.4, 5.9), 'cinemaCorredor': (4, 7.6)})
    # SAGUÃO (metade de baixo): bilheteria, pipoca, refrigerante
    topo = comodo(img, 450, 980, 780, 'SAGUÃO · BILHETERIA E PIPOCA',
                  (110, 66, 96), (92, 54, 84), (96, 58, 84), (82, 48, 74),
                  [('cine_ticket_booth', 1.2, 2.2, 120), ('cine_popcorn', 6.2, 2.2, 124),
                   ('cine_soda', 7.3, 4.0, 92), ('cine_bigcorn', 5.0, 3.4, 86),
                   ('cine_pstr_0', 0.6, 5.4, 80), ('cine_pstr_1', 7.4, 6.0, 80),
                   ('exe_rug', 4, 6.2, 240)],
                  tile=92, grade=8, parede_alt=170)
    todos.update(nos(450, topo, 92, {
        'portaCinema': (4, 8.6), 'bilheteria': (1.2, 3.4),
        'pipoqueira': (6.2, 3.4), 'refrigerante': (7.3, 5.0)}))
    img.save(RAIZ / 'assets' / 'mapa-cinema.jpg', quality=90)
    return img, todos

# ---------------------------------------------------------------- prévias
FOLHA = None
def sprite(seat, coluna):
    global FOLHA
    if FOLHA is None:
        FOLHA = Image.open(RAIZ / 'assets' / 'habbo' / 'personagens-habbo.png').convert('RGBA')
    return FOLHA.crop((coluna * 64, seat * 110, coluna * 64 + 64, seat * 110 + 110))

def direcao(vx, vy):
    return (round(math.atan2(vx, -vy) / (math.pi / 4)) - 1) % 8

def previa(nome, mapa, recorte, rotas, escala=0.62):
    """GIF de prévia: funcionários andando reto, virando e sentando no cômodo."""
    base = mapa.crop(recorte)
    larg = round(base.width * escala); alt = round(base.height * escala)
    quadros = []
    total = 30
    for f in range(total):
        img = base.resize((larg, alt)).convert('RGBA')
        dr = ImageDraw.Draw(img, 'RGBA')
        dr.rounded_rectangle([8, 8, 330, 44], 16, fill=(10, 24, 16, 235))
        dr.text((22, 26), 'PRÉVIA · ' + nome, font=fonte(19), fill=(166, 247, 80), anchor='lm')
        for seat, pontos, coluna_fim in rotas:
            # posição ao longo da rota
            trechos = []
            soma = 0
            for a, b in zip(pontos, pontos[1:]):
                d = math.hypot(b[0] - a[0], b[1] - a[1]); trechos.append(d); soma += d
            alvo = soma * min(1, f / 20)
            x, y = pontos[-1]; vx, vy = 0, -1
            acc = 0
            for (a, b), d in zip(zip(pontos, pontos[1:]), trechos):
                if acc + d >= alvo:
                    t = (alvo - acc) / d if d else 0
                    x = a[0] + (b[0] - a[0]) * t; y = a[1] + (b[1] - a[1]) * t
                    vx, vy = b[0] - a[0], b[1] - a[1]
                    break
                acc += d
            x = (x - recorte[0]) * escala; y = (y - recorte[1]) * escala
            if f < 20:
                coluna = 8 + direcao(vx, vy) * 4 + (f % 4)
            elif f < 23:
                # vira o corpo para a direcao do banco/cadeira/cama
                dir_assento = (coluna_fim - 71 if coluna_fim >= 71 else
                               coluna_fim - 40 if 40 <= coluna_fim < 48 else 0)
                coluna = dir_assento
            elif f < 27:
                # descendo para sentar/deitar ate o assento
                coluna = coluna_fim
                y += (f - 27) * 3
            else:
                coluna = coluna_fim
            sp = sprite(seat, coluna).resize((48, 83), Image.NEAREST)
            img.paste(sp, (round(x - 24), round(y - 77)), sp)
        quadros.append(img.convert('RGB'))
    destino = RAIZ.parent / 'your_files' / ('agentes-superior-previa-comodo-%s.gif' % nome.lower())
    quadros[0].save(destino, save_all=True, append_images=quadros[1:],
                    duration=180, loop=0, optimize=True)
    print('prévia', destino.name)

if __name__ == '__main__':
    mapa1, n1 = andar1()
    mapa2, n2 = andar2()
    mapa3, n3 = quartos()
    mapa4, n4 = cinema()
    json.dump({'andar1': n1, 'andar2': n2, 'andar3': n3, 'andar4': n4},
              open('/tmp/nos-habbo.json', 'w'), ensure_ascii=False, indent=1)
    # prévias cômodo por cômodo: andando reto, virando e sentando certo
    previa('escritorio', mapa1, (0, 0, 900, 445),
           [(0, [(295, 430), n1['frenteMesa0'], n1['mesa0']], 40),
            (1, [(374, 430), n1['frenteMesa1'], n1['mesa1']], 40),
            (3, [(500, 430), n1['frenteMesa3'], n1['mesa3']], 40)])
    previa('copa', mapa1, (0, 440, 900, 885),
           [(0, [(295, 870), n1['copaMeio'], n1['copaMesa1']], 71),
            (2, [(450, 870), n1['copaMeio'], n1['copaMesa2']], 71)])
    previa('descanso', mapa1, (0, 880, 900, 1325),
           [(1, [(295, 1310), n1['sofaFrente'], n1['sofa2']], 44),
            (4, [(248, 1310), n1['poltronaFrente'], n1['poltrona']], 40)])
    previa('lazer', mapa1, (0, 1320, 900, 1760),
           [(0, [(295, 1745), n1['tvFrente'], n1['tv1']], 40),
            (2, [(450, 1745), n1['tvFrente'], n1['tv2']], 40),
            (4, [(332, 1745), n1['lazerMeio'], n1['sinuca']], 0)])
    previa('andar2', mapa2, (0, 0, 900, 1760),
           [(0, [(280, 570), n2['reuniaoEntrada'], n2['reuniao1']], 42),
            (1, [(340, 570), n2['reuniaoEntrada'], n2['reuniao2']], 44),
            (3, [(280, 1745), n2['quintalEntrada'], n2['quintalPicnic']], 71)])
    previa('quartos', mapa3, (0, 0, 900, 1760),
           [(0, [(128, 570), n3['quarto0'], n3['cama0']], 48),
            (3, [(578, 1160), n3['quarto3'], n3['cama3']], 48)])
    previa('cinema', mapa4, (0, 0, 900, 1760),
           [(i, [(450 + (i - 2) * 60, 1730), (450 + (i - 2) * 60, 1200),
                 n4['poltronaFrente%d' % (i + 1)], n4['poltrona%d' % (i + 1)]], 71)
            for i in range(5)])
    print('mapas e prévias prontos')
