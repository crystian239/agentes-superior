#!/usr/bin/env python3
"""Ambientes prontos do HabboShare (MPU) no joguinho do Agentes Superior PRO.

Cada comodo usa a casca pronta baixada (assets/habbo-ambientes-prontos/),
recortada do fundo branco, encaixada no slot sobre fundo tematico, com os
objetos Habbo ja coletados por cima (assets/habbo-objetos/ e
tools/moveis-dir/ com direcoes), virados para o lado certo e alinhados ao
piso. Gera os 4 mapas 900x2640, os nos recalibrados (JSON + trecho JS) e as
previas GIF por comodo.

Cinema (escolha do dono): sala "Cinema" do CastielHP (kit baixado, sem
planta nem valores XYZ no README) + recepcao Habblet como saguao.
Nos outros comodos veio a imagem principal em tamanho cheio + kit.txt
(ver CREDITOS.txt).
"""
import json, math, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFont
from scipy import ndimage

RAIZ = pathlib.Path(__file__).resolve().parent.parent
PRONTOS = RAIZ / 'assets' / 'habbo-ambientes-prontos'
OBJETOS = RAIZ / 'assets' / 'habbo-objetos'
OBJETOS2 = RAIZ / 'assets' / 'habbo' / 'objetos'
MOVEIS_DIR = RAIZ / 'tools' / 'moveis-dir'
W, H = 900, 2640
FONTE = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FONTE_R = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'

def fonte(n, bold=True):
    try:
        return ImageFont.truetype(FONTE if bold else FONTE_R, n)
    except Exception:
        return ImageFont.load_default()

# ---------------------------------------------------------------- cascas
_cache_casca = {}
def casca(rel, clarear=1.0):
    """Recorta o fundo branco/preto ligado as bordas e devolve RGBA aparado."""
    if rel in _cache_casca:
        return _cache_casca[rel].copy()
    img = Image.open(PRONTOS / rel).convert('RGB')
    a = np.asarray(img).astype(int)
    claro = (a.min(axis=2) > 233) & ((a.max(axis=2) - a.min(axis=2)) < 26)
    escuro = a.max(axis=2) < 16
    mascara = claro | escuro
    rotulos, _ = ndimage.label(mascara)
    bordas = set(np.unique(np.concatenate(
        [rotulos[0, :], rotulos[-1, :], rotulos[:, 0], rotulos[:, -1]]))) - {0}
    fundo = np.isin(rotulos, list(bordas))
    alpha = np.where(fundo, 0, 255).astype(np.uint8)
    # anel de borda semitransparente para nao sobrar halo branco
    vizinho = ndimage.binary_dilation(fundo) & ~fundo
    alpha[vizinho & claro] = 110
    rgba = np.dstack([np.asarray(img), alpha])
    out = Image.fromarray(rgba, 'RGBA')
    out = out.crop(out.getbbox())
    if clarear != 1.0:
        rgb = ImageEnhance.Brightness(out.convert('RGB')).enhance(clarear)
        rgb = ImageEnhance.Color(rgb).enhance(1.12)
        out = rgb.convert('RGBA')
        out.putalpha(Image.fromarray(alpha).crop(
            Image.fromarray(alpha).getbbox()))
    _cache_casca[rel] = out
    return out.copy()

_cache_obj = {}
def objeto_img(nome):
    if nome in _cache_obj:
        return _cache_obj[nome]
    for base in (MOVEIS_DIR, OBJETOS, OBJETOS2):
        p = base / (nome + '.png')
        if p.exists():
            im = Image.open(p).convert('RGBA')
            im = im.crop(im.getbbox())
            _cache_obj[nome] = im
            return im
    raise FileNotFoundError(nome)

# ---------------------------------------------------------------- comodo
class Comodo:
    """Slot de um comodo: fundo tematico + casca pronta + objetos + nos."""
    def __init__(self, titulo, credito, slot, fundo, fundo2):
        self.titulo, self.credito, self.slot = titulo, credito, slot
        self.img = Image.new('RGB', (W, slot), fundo)
        dr = ImageDraw.Draw(self.img, 'RGBA')
        for yy in range(slot):
            t = yy / slot
            cor = tuple(round(fundo[i] + (fundo2[i] - fundo[i]) * t)
                        for i in range(3))
            dr.line([(0, yy), (W, yy)], fill=cor)
        self.objetos = []   # (base_y, z, imagem, x, y)
        self.nos = {}
        self.casca_box = None

    def por_casca(self, rel, y_topo=64, largura=W, clarear=1.0, x_centro=450,
                  faixa=None):
        c = casca(rel, clarear)
        if faixa:
            c = c.crop((0, round(c.height * faixa[0]), c.width,
                        round(c.height * faixa[1])))
        alt = round(c.height * largura / c.width)
        max_alt = self.slot - y_topo - 8
        if alt > max_alt:
            alt = max_alt
            largura = round(c.width * alt / c.height)
        c = c.resize((largura, alt), Image.LANCZOS)
        x0 = round(x_centro - largura / 2)
        self.img.paste(c, (x0, y_topo), c)
        self.casca_box = (x0, y_topo, largura, alt)
        return self.casca_box

    def obj(self, nome, cx, base_y, largura, flip=False, z=0, sombra=True):
        im = objeto_img(nome)
        alt = round(im.height * largura / im.width)
        im = im.resize((largura, alt), Image.NEAREST)
        if flip:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        self.objetos.append((base_y, z, im, round(cx - largura / 2),
                             round(base_y - alt), sombra, cx, base_y, largura))

    def tapete(self, cx, cy, largura, cor):
        dr = ImageDraw.Draw(self.img, 'RGBA')
        alt = largura * 0.42
        dr.polygon([(cx, cy - alt / 2), (cx + largura / 2, cy),
                    (cx, cy + alt / 2), (cx - largura / 2, cy)], fill=cor)

    def no(self, nome, x, y):
        self.nos[nome] = [round(x), round(y)]

    def fechar(self):
        dr = ImageDraw.Draw(self.img, 'RGBA')
        for base_y, z, im, x, y, sombra, cx, by, larg in sorted(
                self.objetos, key=lambda o: (o[1], o[0])):
            if sombra and z >= 0:
                dr.ellipse([cx - larg * .42, by - 9, cx + larg * .42, by + 7],
                           fill=(20, 16, 10, 70))
            self.img.paste(im, (x, y), im)
        # plaquinha: nome do comodo + credito do criador (pedido do HabboShare)
        dr = ImageDraw.Draw(self.img, 'RGBA')
        tw = max(dr.textlength(self.titulo, font=fonte(24)),
                 dr.textlength(self.credito, font=fonte(15, False))) + 40
        x1 = W - 14
        dr.rounded_rectangle([x1 - tw, 10, x1, 74], 18, fill=(10, 24, 16, 238))
        dr.text((x1 - tw / 2, 30), self.titulo, font=fonte(24),
                fill=(217, 247, 184), anchor='mm')
        dr.text((x1 - tw / 2, 57), self.credito, font=fonte(15, False),
                fill=(170, 205, 160), anchor='mm')
        # soleira do comodo (divisoria com porta no meio)
        dr.rectangle([0, self.slot - 7, W, self.slot], fill=(14, 22, 17))
        return self.img

def porta_divisoria(img, y_div, x=450):
    """Porta desenhada na divisoria entre dois comodos empilhados."""
    dr = ImageDraw.Draw(img, 'RGBA')
    dr.rectangle([x - 46, y_div - 58, x + 46, y_div + 58],
                 fill=(24, 34, 28, 255))
    dr.rectangle([x - 38, y_div - 50, x + 38, y_div + 50],
                 fill=(58, 42, 28, 255))
    dr.rectangle([x - 30, y_div - 42, x - 4, y_div + 42], fill=(84, 60, 38))
    dr.rectangle([x + 4, y_div - 42, x + 30, y_div + 42], fill=(84, 60, 38))
    dr.ellipse([x - 12, y_div - 5, x - 2, y_div + 5], fill=(230, 190, 90))
    dr.ellipse([x + 2, y_div - 5, x + 12, y_div + 5], fill=(230, 190, 90))

# ---------------------------------------------------------------- andar 1
def comodo_escritorio():
    c = Comodo('ESCRITÓRIO', 'Doublex Office Room · xShake', 660,
               (52, 62, 58), (34, 44, 40))
    c.por_casca('escritorio/escritorio-doublex-office-room-xShake.png', 58)
    # nivel de cima: estante, sofa de espera, planta, cafeteira
    c.obj('classic9_bookshelf', 118, 372, 72)
    c.obj('exe_sofa-dir4', 330, 352, 170)
    c.obj('classic9_plant', 520, 330, 44)
    c.obj('ktchn15_coffeemaker', 600, 318, 40)
    # 5 mesas com monitor + cadeira encostada, no piso de madeira de baixo
    mesas = [(195, 486), (305, 512), (415, 538), (525, 564), (635, 590)]
    for i, (mx, my) in enumerate(mesas):
        c.obj('exe_wrkdesk', mx, my, 108)
        c.obj('army_c15_leatherchr', mx - 26, my + 26, 54)
        c.no('mesa%d' % i, mx - 24, my + 14)
        c.no('frenteMesa%d' % i, mx - 58, my + 44)
    c.obj('classic9_plant', 790, 540, 44)
    c.no('escritorio', 430, 500)
    c.no('sofaEscFrente', 330, 400)
    c.no('quadro', 455, 285)
    c.no('estanteLivro', 150, 402)
    c.no('bebedouro', 600, 356)
    c.no('plantaRegar', 748, 572)
    c.no('corredorE', 450, 606)
    c.no('corredorD', 450, 606)
    c.no('portaEsc', 450, 640)
    return c

def comodo_copa():
    c = Comodo('COPA · COZINHA', 'Asian Cafeteria Room · xShake', 660,
               (66, 48, 38), (44, 32, 26))
    c.por_casca('copa/copa-asian-cafeteria-room-xShake.png', 58)
    # balcao + geladeira encostados na parede da esquerda
    c.obj('ktchn15_fridge', 150, 470, 66)
    c.obj('hygge_c25_counter1', 245, 492, 92)
    c.obj('hygge_c25_counter1', 330, 514, 92)
    c.obj('ktchn15_coffeemaker', 330, 466, 38)
    # mesas redondas com cadeiras viradas para a mesa
    for cx, cy in [(305, 612), (645, 604)]:
        c.obj('hc_roundtable', cx, cy, 112)
        c.obj('hc_chr', cx + 74, cy - 16, 52)          # cadeira NE, senta p/ SO
        c.obj('hc_chr-dir0', cx - 74, cy + 26, 52)     # cadeira SO, senta p/ NE
    c.obj('classic9_plant', 815, 540, 46)
    c.no('copaFora', 450, 330)
    c.no('copaPorta', 450, 380)
    c.no('copaDentro', 450, 430)
    c.no('copaTopo', 470, 420)
    c.no('copaMeio', 470, 540)
    c.no('copaMesa1', 377, 582)
    c.no('copaMesa2', 717, 574)
    c.no('copaBalcao', 408, 552)
    c.no('copaGeladeira', 196, 506)
    c.no('copaBaixo', 450, 636)
    c.no('copaSaidaBaixo', 450, 636)
    return c

def comodo_descanso():
    c = Comodo('DESCANSO', 'VIP Lounge · AbdielPixel', 660,
               (96, 104, 112), (64, 72, 82))
    c.por_casca('descanso/descanso-vip-lounge-AbdielPixel.png', 58)
    c.tapete(520, 560, 430, (70, 96, 128, 150))
    c.obj('bed_budget_one-dir0', 235, 500, 185)
    c.obj('anna_lamp_1', 152, 508, 32)
    c.obj('classic9_bookshelf', 782, 548, 72)
    c.obj('exe_sofa-dir4', 560, 566, 205)
    c.obj('exe_chair-dir2', 330, 612, 96)   # poltrona virada p/ sudeste
    c.obj('exe_s_table', 445, 600, 104)
    c.obj('classic9_plant', 700, 624, 42)
    c.no('descansoPorta', 420, 430)
    c.no('camaPe', 165, 540)
    c.no('cama', 252, 452)
    c.no('sofaFrente', 520, 620)
    c.no('sofa1', 512, 540)
    c.no('sofa2', 606, 540)
    c.no('poltronaFrente', 392, 622)
    c.no('poltrona', 330, 592)
    c.no('descansoBaixo', 450, 640)
    return c

def comodo_lazer():
    c = Comodo('LAZER', 'BSS Hotel Disco BG · sem crédito', 660,
               (16, 26, 44), (10, 16, 30))
    c.por_casca('lazer/lazer-bss-hotel-disco-sem-credito.png', 58, clarear=1.5)
    c.tapete(450, 580, 340, (44, 30, 84, 170))
    c.obj('hc_djset', 185, 452, 128)
    c.obj('hc_tv', 505, 472, 104)
    c.obj('arcade_cab', 818, 472, 80)
    c.obj('exe_sofa-dir0', 410, 596, 205)       # costas p/ nos, de frente p/ TV
    c.obj('bling15_pooltable', 680, 614, 196)
    c.obj('classic9_plant', 185, 602, 40)
    c.no('lazerEntrada', 380, 438)
    c.no('lazerMeio', 400, 640)
    c.no('lazerEsq', 250, 560)
    c.no('lazerDir', 590, 520)
    c.no('conversa1', 300, 640)
    c.no('conversa2', 500, 640)
    c.no('tvFrente', 400, 632)
    c.no('tv1', 364, 572)
    c.no('tv2', 454, 572)
    c.no('fliperama', 780, 504)
    c.no('sinucaTopo', 680, 540)
    c.no('sinuca', 585, 628)
    c.no('lazerPlanta', 140, 632)
    return c

# ---------------------------------------------------------------- andar 2
def comodo_reuniao():
    c = Comodo('SALA DE REUNIÃO', 'Elegant Event Room · midnight', 660,
               (30, 28, 34), (18, 17, 22))
    c.por_casca('reuniao/reuniao-elegant-event-room-midnight.png', 58)
    c.tapete(450, 540, 480, (96, 74, 30, 130))
    c.obj('classic9_bookshelf', 152, 486, 72)
    c.obj('classic9_plant', 795, 470, 46)
    c.obj('hc_tv', 655, 408, 88)
    c.obj('hc_exe_table', 450, 562, 242)
    c.obj('hc_chr', 520, 500, 54)                    # NE da mesa, senta p/ SO
    c.obj('hc_chr-dir0', 380, 606, 54)               # SO da mesa, senta p/ NE
    c.obj('hc_chr', 272, 566, 54, flip=True)         # NO da mesa, senta p/ SE
    c.obj('hc_chr-dir0', 628, 566, 54, flip=True)    # SE da mesa, senta p/ NO
    c.no('reuniaoEntrada', 450, 640)
    c.no('reuniaoTela', 610, 486)
    c.no('reuniao1', 272, 548)
    c.no('reuniao2', 628, 548)
    c.no('reuniao3', 380, 588)
    c.no('reuniao4', 520, 484)
    c.no('escada', 450, 640)
    return c

def comodo_banheiro():
    # Nao ha banheiro pronto no HabboShare: a casca da piscina vira area de
    # banho/spa, com banheira, chuveiro, pia e vaso como objetos no deck.
    c = Comodo('BANHEIRO · SPA', 'Leet Small Pool · unknown', 660,
               (84, 116, 84), (56, 86, 58))
    c.por_casca('banheiro/banheiro-leet-small-pool-unknown.png', 58)
    c.obj('bath', 210, 475, 146)
    c.obj('bathroom_shower1', 375, 455, 82)
    c.obj('bathroom_sinkmodule1', 560, 588, 86)
    c.obj('toilet', 685, 568, 60)
    c.obj('classic9_plant', 772, 522, 44)
    c.obj('autumn_c20_bench', 270, 615, 116)
    c.no('banheiroPorta', 450, 420)
    c.no('banheiroMeio', 470, 596)
    c.no('banheiroEspelho', 560, 628)
    c.no('banheiroPia', 560, 628)
    c.no('banheiroSaida', 450, 640)
    return c

def comodo_varanda():
    c = Comodo('VARANDA', 'Habblet Sun Terrace · Nem / Hablush', 660,
               (110, 96, 78), (76, 66, 54))
    c.por_casca('varanda/varanda-habblet-sun-terrace-Nem-Hablush.png', 58)
    c.obj('anna_sofa_1-dir4', 470, 590, 175)
    c.obj('exe_s_table', 330, 612, 104)
    c.obj('hc_chr', 215, 600, 54)
    c.obj('classic9_plant', 640, 580, 46)
    c.obj('classic9_plant', 720, 620, 46)
    c.obj('anna_lamp_1', 590, 560, 34)
    c.no('varandaPorta', 430, 478)
    c.no('varandaMeio', 430, 640)
    c.no('varandaCadeira', 215, 584)
    c.no('varandaSofa', 470, 566)
    c.no('varandaSaida', 450, 640)
    return c

def comodo_quintal():
    c = Comodo('QUINTAL', 'Hubbe Hotel Park · AbdielPixel', 660,
               (58, 96, 58), (40, 72, 42))
    c.por_casca('quintal/quintal-hubbe-hotel-custom-park-AbdielPixel.png', 58)
    c.obj('hc_roundtable', 665, 540, 108)
    c.obj('hc_chr', 737, 524, 52)
    c.obj('hc_chr-dir0', 593, 566, 52)
    c.obj('autumn_c20_bench', 520, 632, 122)
    c.obj('classic2_grill', 762, 612, 92)
    c.obj('classic9_plant', 185, 602, 44)
    c.no('quintalEntrada', 450, 438)
    c.no('quintalMeio', 470, 560)
    c.no('quintalPicnic', 737, 510)
    c.no('quintalBanco', 520, 606)
    c.no('quintalChurrasco', 716, 618)
    c.no('quintalPiscina', 300, 600)
    return c

# ---------------------------------------------------------------- andar 3
CORES_QUARTO = [
    ('Muse Principal', (46, 92, 44), (30, 62, 30), (196, 222, 178)),
    ('Programador', (36, 84, 130), (24, 58, 92), (178, 208, 232)),
    ('Revisor', (150, 108, 22), (104, 74, 14), (240, 220, 170)),
    ('Testador', (150, 62, 104), (104, 42, 74), (244, 200, 220)),
    ('Visual', (104, 54, 140), (72, 36, 100), (220, 196, 244)),
]
def comodo_quarto(i):
    nome, parede_e, parede_d, piso = CORES_QUARTO[i]
    c = Comodo('QUARTO · ' + nome.upper(), 'quarto montado com objetos Habbo', 440,
               (40, 46, 42), (28, 34, 30))
    dr = ImageDraw.Draw(c.img, 'RGBA')
    # corredor na esquerda + quarto isometrico (parede/piso na cor do dono)
    dr.rectangle([0, 0, 104, 440], fill=(92, 68, 44))
    for yy in range(0, 440, 44):
        dr.line([(0, yy), (104, yy)], fill=(76, 54, 34), width=3)
    dr.rectangle([100, 0, 108, 440], fill=(52, 38, 24))
    # piso: losango; paredes: dois planos atras
    cx, topo = 505, 150
    esq, dir_, baixo = (150, 330), (860, 330), (505, 432)
    dr.polygon([(esq[0], esq[1]), (cx, topo), (cx, topo - 118),
                (esq[0], esq[1] - 118)], fill=parede_e)
    dr.polygon([(cx, topo), (dir_[0], dir_[1]), (dir_[0], dir_[1] - 118),
                (cx, topo - 118)], fill=parede_d)
    dr.polygon([esq, (cx, topo), dir_, baixo], fill=piso)
    for t in range(1, 6):
        p1 = (esq[0] + (cx - esq[0]) * t / 6, esq[1] + (topo - esq[1]) * t / 6)
        p2 = (baixo[0] + (dir_[0] - baixo[0]) * t / 6,
              baixo[1] + (dir_[1] - baixo[1]) * t / 6)
        dr.line([p1, p2], fill=tuple(max(0, v - 26) for v in piso), width=2)
        p3 = (cx + (dir_[0] - cx) * t / 6, topo + (dir_[1] - topo) * t / 6)
        p4 = (esq[0] + (baixo[0] - esq[0]) * t / 6,
              esq[1] + (baixo[1] - esq[1]) * t / 6)
        dr.line([p3, p4], fill=tuple(max(0, v - 26) for v in piso), width=2)
    # janela na parede direita + quadro na esquerda
    dr.polygon([(600, 128), (700, 178), (700, 108), (600, 58)],
               fill=(168, 216, 240))
    dr.polygon([(600, 128), (700, 178), (700, 108), (600, 58)],
               outline=(240, 240, 235), width=5)
    dr.polygon([(300, 196), (392, 150), (392, 84), (300, 130)],
               fill=(246, 240, 220), outline=(70, 52, 30), width=5)
    c.tapete(505, 360, 330, tuple(list(parede_e) + [170]))
    c.obj('bed_budget_one-dir0', 330, 322, 180)
    c.obj('anna_lamp_1', 215, 338, 32)
    c.obj('exe_wrkdesk', 700, 300, 104)
    c.obj('army_c15_leatherchr', 674, 326, 52)
    c.obj('club_sofa', 560, 408, 150)
    c.obj('classic9_plant', 800, 386, 42)
    c.obj('classic9_bookshelf', 468, 262, 66)
    c.no('corredor%d' % i, 52, 220)
    c.no('porta%d' % i, 168, 344)
    c.no('quarto%d' % i, 505, 372)
    c.no('cama%d' % i, 356, 276)
    c.no('mesaQuarto%d' % i, 676, 314)
    return c

def comodo_salinha():
    c = Comodo('SALINHA COMUM', 'Wibbo Homeroom · Crowzx RetroLun', 440,
               (44, 52, 48), (30, 38, 34))
    dr = ImageDraw.Draw(c.img, 'RGBA')
    dr.rectangle([0, 0, 104, 440], fill=(92, 68, 44))
    for yy in range(0, 440, 44):
        dr.line([(0, yy), (104, yy)], fill=(76, 54, 34), width=3)
    dr.rectangle([100, 0, 108, 440], fill=(52, 38, 24))
    c.por_casca('quarto/quarto-wibbo-homeroom-Crowzx-RetroLun.png', 84,
                largura=760, x_centro=510, faixa=(0.30, 0.84))
    c.obj('exe_sofa-dir4', 330, 412, 165)
    c.obj('hc_tv', 720, 400, 88)
    c.obj('classic9_plant', 150, 420, 42)
    c.no('corredor5', 52, 220)
    c.no('salaComum', 505, 400)
    c.no('escada', 52, 400)
    c.no('corredorTopo', 52, 220)
    c.no('corredorBaixo', 52, 400)
    return c


# Detalhes do cinema: SOMENTE itens originais do Habbo coletados
# (assets/habbo-objetos/, classnames cine_* e afins). Nada desenhado na mao:
# piso cine_tile, tapete pixel_carpet_red, cartazes cine_pstr_* etc.
def piso_cinema(c, y_ini, y_fim):
    for linha, yy in enumerate(range(y_ini, y_fim, 33)):
        desloc = 62 if linha % 2 else 0
        for xx in range(-62 + desloc, 963, 124):
            c.obj('cine_tile', xx, yy + 33, 124, z=-3, sombra=False)

def tapete_vermelho(c, y_ini, y_fim):
    for yy in range(y_ini, y_fim, 58):
        c.obj('hc_crpt', 450, yy, 236, z=-2, sombra=False)

def cartazes(c, lista):
    for nome, cx, base_y, larg, flip in lista:
        c.obj(nome, cx, base_y, larg, flip=flip, z=1, sombra=False)

# ---------------------------------------------------------------- andar 4
def comodo_cinema():
    # Sala de exibicao escolhida pelo dono: "Cinema" do CastielHP
    # (HabboShare). A casca ja traz telao na parede da esquerda, tres
    # degraus de plateia e tapete vermelho de entrada. Detalhes ricos
    # so com itens originais do Habbo (cine_*): cartazes, luminarias de
    # pilar, bancos, cadeira de diretor, camera antiga, placa VIP,
    # portas cine_teleport, piso cine_tile e tapete pixel_carpet_red.
    c = Comodo('CINEMA DA EQUIPE', 'Cinema · CastielHP', 1320,
               (36, 24, 28), (20, 14, 18))
    piso_cinema(c, 700, 1320)
    tapete_vermelho(c, 780, 1360)
    c.por_casca('cinema/cinema-castielhp.png', 84)
    # tres fileiras de poltronas vermelhas nos degraus da casca,
    # viradas para o telao (sudoeste = direcao padrao do theatre_seat)
    fileira1 = [(428, 495), (496, 525), (564, 554), (632, 584), (700, 613)]
    fileira2 = [(462, 398), (530, 428), (598, 457), (666, 487), (734, 516)]
    fileira3 = [(496, 308), (564, 338), (632, 367), (700, 397), (768, 426)]
    for (px, py) in fileira3 + fileira2:
        c.obj('theatre_seat', px, py, 82)
    for i, (px, py) in enumerate(fileira1):
        c.obj('theatre_seat', px, py, 86)
        c.no('poltrona%d' % (i + 1), px, py - 26)
        c.no('poltronaFrente%d' % (i + 1), px - 44, py - 14)
    # projetor atras da ultima fileira, apontado para a tela
    c.obj('cine_projector', 824, 462, 72)
    c.obj('cine_pstr_18', 858, 330, 56, flip=True, z=1, sombra=False)
    c.obj('cine_pillarlight', 414, 430, 30)
    # hall de entrada da sala: camera antiga, cadeira de diretor,
    # cartazes dos dois lados, luminarias, bancos, plantas e portas
    c.obj('cine_r18_camera', 138, 792, 104)
    c.obj('cine_starchair', 762, 792, 66)
    cartazes(c, [
        ('cine_pstr_2', 96, 952, 62, False), ('cine_pstr_3', 196, 922, 58, False),
        ('cine_pstr_4', 96, 1132, 62, False), ('cine_pstr_17', 196, 1102, 58, False),
        ('cine_pstr_5', 804, 952, 62, True), ('cine_pstr_19', 704, 922, 58, True),
        ('cine_pstr_20', 804, 1132, 62, True), ('cine_pstr_16', 704, 1102, 58, True),
    ])
    for lx, ly in [(298, 856), (602, 856), (298, 1096), (602, 1096)]:
        c.obj('cine_pillarlight', lx, ly, 38)
    c.obj('cine_bench', 200, 1018, 140)
    c.obj('cine_bench_b', 700, 1018, 140)
    c.obj('cine_bench_g', 200, 1216, 140)
    c.obj('cine_bench', 700, 1216, 140)
    c.obj('classic9_plant', 74, 1264, 46)
    c.obj('exe_plant', 826, 1264, 58)
    c.obj('anna_lamp_1', 262, 1272, 34)
    c.obj('anna_lamp_3', 638, 1272, 34)
    c.obj('cine_vipsign', 332, 1010, 44)
    c.obj('cine_bigcorn', 568, 1010, 46)
    c.obj('cine_teleport1', 368, 1324, 92)
    c.obj('cine_teleport2', 532, 1324, 92)
    c.no('projetor', 782, 478)
    c.no('escadaCinema', 728, 552)
    c.no('cinemaLateral', 432, 646)
    c.no('cinemaCarpete', 440, 790)
    c.no('cinemaEntrada', 450, 980)
    c.no('cinemaCorredor', 450, 1246)
    return c

def comodo_saguao():
    # Saguao escolhido pelo dono: recepcao Habblet com tema de cinema
    # (claquete, rolos de filme e pipoca gigante ja vem na casca).
    # Detalhes ricos so com itens originais do Habbo: bilheteria com
    # divisores de fila, quadro de horarios, tela de sessoes, balcao de
    # bebidas/doces, maquina de sorvete e de cafe, camera antiga,
    # cadeira de diretor, placa VIP, luzes neon, cartazes, bancos,
    # plantas, luminarias, relogio, portas cine_teleport, piso
    # cine_tile e tapete pixel_carpet_red.
    c = Comodo('SAGUÃO DO CINEMA',
               'Recepção Habblet · sem crédito', 1320,
               (52, 24, 28), (32, 16, 20))
    piso_cinema(c, 620, 1320)
    tapete_vermelho(c, 700, 1360)
    c.por_casca('cinema/cinema-habblet-cinema-reception-sem-credito.png', 64)
    # laterais da casca: camera antiga, cadeira de diretor, placa VIP
    # e luzes neon penduradas sobre o tapete
    c.obj('cine_r18_camera', 116, 716, 100)
    c.obj('cine_starchair', 788, 716, 64)
    c.obj('cine_vipsign', 322, 724, 44)
    c.obj('classic7_c21_neonlights', 545, 690, 54, z=1, sombra=False)
    c.obj('classic8_sign', 300, 826, 44, z=1, sombra=False)
    c.obj('army_c15_screen', 618, 806, 76, z=1, sombra=False)
    # bilheteria com fila: divisores originais dos dois lados da fila
    c.obj('cine_ticket_booth', 205, 912, 104)
    c.obj('attic15_divider', 118, 1046, 118)
    c.obj('attic15_divider', 292, 1046, 118)
    c.obj('anna_divider_1', 118, 1104, 74)
    c.obj('anna_divider_1', 292, 1104, 74)
    # balcao de bebidas/doces, sorvete e cafe (itens originais)
    c.obj('exe_drinks_cabinet', 84, 856, 92)
    c.obj('exe_icecream', 824, 856, 62)
    c.obj('ads_mall_coffeem', 824, 1010, 62)
    c.obj('exe_drinks', 84, 1006, 78)
    # pipoqueira, refrigerante e baldes/copos extras
    c.obj('cine_popcorn', 575, 912, 96)
    c.obj('cine_soda', 725, 932, 66)
    c.obj('cine_bigcorn', 345, 952, 74)
    c.obj('cine_bigcorn', 500, 1046, 48)
    c.obj('cine_soda', 648, 1046, 42)
    c.obj('cine_bigcorn', 560, 1136, 42)
    cartazes(c, [
        ('cine_pstr_0', 100, 1100, 60, False), ('cine_pstr_6', 150, 1248, 54, False),
        ('cine_pstr_1', 810, 1100, 60, True), ('cine_pstr_14', 714, 1186, 56, True),
        ('cine_pstr_7', 100, 1264, 54, False), ('cine_pstr_15', 810, 1264, 54, True),
    ])
    c.obj('classic9_plant', 830, 880, 44)
    c.obj('exe_plant', 66, 1186, 56)
    c.obj('anna_lamp_1', 262, 1272, 34)
    c.obj('anna_lamp_3', 638, 1272, 34)
    c.obj('antique_c21_wallclock', 362, 1006, 52)
    c.obj('cine_bench_b', 635, 1186, 150)
    c.obj('cine_teleport3', 368, 1324, 92)
    c.obj('cine_teleport4', 532, 1324, 92)
    c.no('portaCinema', 450, 612)
    c.no('saguaoMeio', 450, 828)
    c.no('bilheteria', 205, 956)
    c.no('pipoqueira', 575, 956)
    c.no('refrigerante', 725, 976)
    return c

# ---------------------------------------------------------------- montagem
def montar(nome_arquivo, comodos, portas=()):
    img = Image.new('RGB', (W, H), (20, 28, 22))
    nos = {}
    y0 = 0
    for c in comodos:
        img.paste(c.fechar(), (0, y0))
        for nome, (x, y) in c.nos.items():
            nos[nome] = [x, y + y0]
        y0 += c.slot
    for y_div in portas:
        porta_divisoria(img, y_div)
    img.save(RAIZ / 'assets' / nome_arquivo, quality=90)
    return img, nos

# ---------------------------------------------------------------- previas
FOLHA = Image.open(RAIZ / 'assets' / 'habbo' / 'personagens-habbo.png').convert('RGBA')
def sprite(seat, coluna, larg):
    return FOLHA.crop((coluna * 64, seat * 110, coluna * 64 + 64,
                       seat * 110 + 110)).resize(
        (larg, round(larg * 110 / 64)), Image.NEAREST)

def direcao(vx, vy):
    return (round(math.atan2(vx, -vy) / (math.pi / 4)) - 1) % 8

def previa(nome, mapa, recorte, rotas, escala=0.62, extras=(), bolt=False,
           larg_sprite=72):
    base = mapa.crop(recorte)
    larg = round(base.width * escala); alt = round(base.height * escala)
    quadros = []
    for f in range(36):
        img = base.resize((larg, alt)).convert('RGBA')
        dr = ImageDraw.Draw(img, 'RGBA')
        dr.rounded_rectangle([8, 8, 380, 46], 16, fill=(10, 24, 16, 235))
        dr.text((22, 27), 'PRÉVIA · ' + nome, font=fonte(20),
                fill=(166, 247, 80), anchor='lm')
        desenhos = []
        for seat, pontos, coluna_fim in rotas:
            trechos, soma = [], 0
            for a, b in zip(pontos, pontos[1:]):
                d = math.hypot(b[0] - a[0], b[1] - a[1])
                trechos.append(d); soma += d
            alvo = soma * min(1, f / 23)
            x, y = pontos[-1]; vx, vy = 0, -1; acc = 0
            for (a, b), d in zip(zip(pontos, pontos[1:]), trechos):
                if acc + d >= alvo:
                    t = (alvo - acc) / d if d else 0
                    x = a[0] + (b[0] - a[0]) * t
                    y = a[1] + (b[1] - a[1]) * t
                    vx, vy = b[0] - a[0], b[1] - a[1]
                    break
                acc += d
            if f < 23:
                coluna = 8 + direcao(vx, vy) * 4 + (f % 4); dy = 0
            elif f < 26:   # vira para a direcao do movel
                coluna = (coluna_fim - 71 if coluna_fim >= 71 else
                          coluna_fim - 40 if 40 <= coluna_fim < 48 else
                          0 if 48 <= coluna_fim < 56 else coluna_fim)
                dy = 0
            elif f < 31:   # desce para sentar/deitar
                coluna = coluna_fim; dy = (f - 31) * 3
            else:
                coluna = coluna_fim; dy = 0
            desenhos.append((y, seat, x, y, coluna, dy, ''))
        for seat, ponto, coluna, texto in extras:
            desenhos.append((ponto[1], seat, ponto[0], ponto[1], coluna, 0,
                             texto if f > 14 else ''))
        for _, seat, x, y, coluna, dy, texto in sorted(desenhos):
            px = (x - recorte[0]) * escala; py = (y - recorte[1]) * escala
            sp = sprite(seat, coluna, round(larg_sprite * escala))
            dr.ellipse([px - 24 * escala, py - 2, px + 24 * escala, py + 8],
                       fill=(30, 30, 20, 90))
            if 48 <= coluna < 56:
                sp = sprite(seat, coluna, round((larg_sprite + 14) * escala))
                sp = sp.rotate(-40, expand=True, resample=Image.NEAREST)
                img.paste(sp, (round(px - sp.width / 2),
                               round(py - sp.height / 2 - 16 * escala)), sp)
            else:
                img.paste(sp, (round(px - sp.width / 2),
                               round(py - sp.height + 6 * escala + dy * escala)), sp)
            if texto:
                tw = dr.textlength(texto, font=fonte(15)) + 22
                ty = py - sp.height - 30
                dr.rounded_rectangle([px - tw / 2, ty, px + tw / 2, ty + 27],
                                     13, fill=(255, 255, 255, 245))
                dr.text((px, ty + 14), texto, font=fonte(15),
                        fill=(24, 36, 28), anchor='mm')
        if bolt:
            bx = larg * (0.16 + 0.62 * abs(((f % 36) / 36) * 2 - 1))
            by = alt - 84 - abs(math.sin(f * 1.4)) * 5
            bimg = Image.open(RAIZ / 'assets' / 'habbo' / 'bolt.png').convert('RGBA')
            bimg = bimg.resize((54, 47), Image.NEAREST)
            if (f % 36) > 18:
                bimg = bimg.transpose(Image.FLIP_LEFT_RIGHT)
            img.paste(bimg, (round(bx), round(by)), bimg)
            dr.text((bx + 27, by + 58), 'Bolt', font=fonte(13),
                    fill=(255, 255, 255), anchor='mm')
        quadros.append(img.convert('RGB'))
    destino = RAIZ.parent / 'your_files' / (
        'agentes-superior-previa-comodo-%s.gif' % nome)
    quadros[0].save(destino, save_all=True, append_images=quadros[1:],
                    duration=170, loop=0, optimize=True)
    # folha de quadros para inspecao visual
    folha = Image.new('RGB', (larg * 3, alt * 2), (18, 18, 18))
    for i, fi in enumerate([4, 12, 20, 25, 29, 35]):
        folha.paste(quadros[fi], ((i % 3) * larg, (i // 3) * alt))
    folha.save('/tmp/previa-%s-quadros.png' % nome)
    print('prévia', destino.name)

def previa_cinema(mapa, n):
    """Previa do cinema rico em detalhes Habbo: fila na bilheteria,
    pipoca e refrigerante no saguao Habblet, entrada na sala do
    CastielHP, poltronas de frente para a tela, cortina original
    cine_curtain_red abrindo, luz apagando, feixe com poeira, cena e
    legenda na tela, aplauso no fim e comentario na saida."""
    escala = 0.34
    larg, alt = round(900 * escala), round(2640 * escala)
    # paradas no saguao: bilheteria -> pipoqueira -> refrigerante
    paradas = [n['bilheteria'], n['pipoqueira'], n['refrigerante']]
    rotas_cinema = []
    for i in range(5):
        rotas_cinema.append(
            [n['cinemaCorredor'], n['cinemaEntrada'], n['cinemaCarpete'],
             n['cinemaLateral']]
            + [n['poltronaFrente%d' % (j + 1)] for j in range(i + 1)]
            + [n['poltrona%d' % (i + 1)]])
    cortina = objeto_img('cine_curtain_red')
    balao_txt = ['comprando ingresso', 'pegando pipoca', 'pegando refrigerante']

    def posicao(pontos, t):
        trechos, soma = [], 0
        for a, b in zip(pontos, pontos[1:]):
            d = math.hypot(b[0] - a[0], b[1] - a[1])
            trechos.append(d); soma += d
        alvo, acc = soma * t, 0
        for (a, b), d in zip(zip(pontos, pontos[1:]), trechos):
            if acc + d >= alvo:
                u = (alvo - acc) / d if d else 0
                return (a[0] + (b[0] - a[0]) * u,
                        a[1] + (b[1] - a[1]) * u,
                        b[0] - a[0], b[1] - a[1])
            acc += d
        return (pontos[-1][0], pontos[-1][1], 0, -1)

    quadros = []
    total = 64
    for f in range(total):
        img = mapa.resize((larg, alt)).convert('RGBA')
        dr = ImageDraw.Draw(img, 'RGBA')
        desenhos = []
        for i in range(5):
            texto = ''
            if f < 18:
                # saguao: cada um passa bilheteria -> pipoca -> refri
                etapa = min(2, max(0, (f - i) // 6))
                alvo = paradas[etapa]
                inicio = (450 + (i - 2) * 52, 2560) if etapa == 0 else paradas[etapa - 1]
                t = min(1, max(0, (f - i - etapa * 6) / 4))
                x, y, vx, vy = posicao([inicio, alvo], t)
                if t < 1:
                    coluna = 8 + direcao(vx, vy) * 4 + (f % 4)
                else:
                    coluna = 79 if etapa < 2 else 87
                    texto = balao_txt[etapa] if i == 2 else ''
                dy = 0
            elif f < 24:
                # sobe o tapete ate a porta do cinema
                t = min(1, max(0, (f - 18 - i * 0.6) / 5))
                x, y, vx, vy = posicao([paradas[2], n['saguaoMeio'],
                                        n['portaCinema']], t)
                coluna = 8 + direcao(vx, vy) * 4 + (f % 4); dy = 0
            elif f < 44:
                t = min(1, max(0, (f - 24 - i * 1.6) / 15))
                x, y, vx, vy = posicao(rotas_cinema[i], t)
                if t < 1:
                    coluna = 8 + direcao(vx, vy) * 4 + (f % 4); dy = 0
                    if i == 4 and f >= 38:
                        texto = 'cheguei atrasado!'
                else:
                    coluna = 4; dy = 0
            elif f < 48:
                x, y = rotas_cinema[i][-1]
                coluna = 75; dy = (f - 48) * 3
            elif f < 58:
                x, y = rotas_cinema[i][-1]
                coluna = 75; dy = 0
            elif f < 61:
                # aplauso em pe, acenando (sprite original do Habbo)
                x, y = rotas_cinema[i][-1]
                coluna = 60; dy = -abs(math.sin(f * 2 + i)) * 8
                texto = 'aplaudindo o filme' if i == 2 else ''
            else:
                # saindo e comentando o filme no corredor
                t = min(1, (f - 61) / 2)
                x, y, vx, vy = posicao([rotas_cinema[i][-1],
                                        n['cinemaEntrada']], t)
                coluna = 8 + direcao(vx, vy) * 4 + (f % 4); dy = 0
                texto = 'que filme bom!' if i == 1 else ''
            desenhos.append((y, i, x, y, coluna, dy, texto))
        for _, seat, x, y, coluna, dy, texto in sorted(desenhos):
            px, py = x * escala, y * escala
            sp = sprite(seat, coluna, round(76 * escala))
            dr.ellipse([px - 10, py - 1, px + 10, py + 4],
                       fill=(30, 30, 20, 90))
            img.paste(sp, (round(px - sp.width / 2),
                           round(py - sp.height + 2 + dy * escala)), sp)
            if 48 <= f < 58:
                # pipoca e refrigerante originais ao lado da poltrona
                for nome_item, ox in [('cine_bigcorn', -36), ('cine_soda', 38)]:
                    it = objeto_img(nome_item)
                    iw = round(34 * escala)
                    it = it.resize((iw, round(it.height * iw / it.width)),
                                   Image.NEAREST)
                    img.paste(it, (round(px + ox * escala - iw / 2),
                                   round(py + 8 * escala - it.height)), it)
            if texto:
                tw = dr.textlength(texto, font=fonte(14)) + 20
                ty = py - sp.height - 26
                dr.rounded_rectangle([px - tw / 2, ty, px + tw / 2, ty + 24],
                                     12, fill=(255, 255, 255, 245))
                dr.text((px, ty + 12), texto, font=fonte(14),
                        fill=(24, 36, 28), anchor='mm')
        if f >= 44:
            # sessao: cortina original abrindo, luz apaga, feixe com
            # poeira, cena e legenda na tela; creditos no fim
            abertura = min(1, (f - 44) / 4)
            camada = Image.new('RGBA', (larg, alt), (0, 0, 0, 0))
            dc = ImageDraw.Draw(camada, 'RGBA')
            dc.rectangle([0, 0, larg, round(1320 * escala)],
                         fill=(6, 6, 18, round(105 * abertura)))
            tela = [(85, 368), (370, 473), (370, 643), (85, 538)]
            cena = [(43, 76, 126), (126, 43, 76), (43, 126, 87),
                    (126, 101, 43)][(f // 2) % 4]
            dc.polygon([(x * escala, y * escala) for x, y in tela],
                       fill=cena + (150,))
            dc.polygon([(824 * escala, 392 * escala),
                        (370 * escala, 473 * escala),
                        (370 * escala, 643 * escala)],
                       fill=(255, 244, 190, 46))
            for k in range(26):
                u = ((f * 7 + k * 37) % 100) / 100
                bx = (824 + (370 - 824) * u) * escala
                by = (392 + (558 - 392) * u + math.sin(k * 9 + f) * 26 * u) * escala
                dc.ellipse([bx - 1.6, by - 1.6, bx + 1.6, by + 1.6],
                           fill=(255, 250, 220, 170))
            img = Image.alpha_composite(img, camada)
            dr = ImageDraw.Draw(img, 'RGBA')
            # cortina vermelha original do Habbo abrindo para as bordas
            cw = round(215 * escala)
            ch = round(cortina.height * cw / cortina.width)
            painel = cortina.resize((cw, ch), Image.NEAREST)
            desl = round(abertura * 118 * escala)
            img.paste(painel, (round(46 * escala) - desl,
                               round(578 * escala) - ch), painel)
            espelho = painel.transpose(Image.FLIP_LEFT_RIGHT)
            img.paste(espelho, (round(404 * escala) - cw + desl,
                                round(710 * escala) - ch), espelho)
            dr = ImageDraw.Draw(img, 'RGBA')
            if f < 56:
                legenda = ['a equipe chegou!', 'pipoca na mao!', 'o filme comecou!'][(f // 4) % 3]
                lw = dr.textlength(legenda, font=fonte(11)) + 16
                dr.rounded_rectangle([215 * escala - lw / 2, 598 * escala,
                                      215 * escala + lw / 2, 628 * escala], 8,
                                     fill=(0, 0, 0, 190))
                dr.text((215 * escala, 613 * escala), legenda,
                        font=fonte(11), fill=(255, 255, 255), anchor='mm')
            else:
                for j, nome_cred in enumerate(
                        ['CREDITOS', 'Muse Principal', 'Programador',
                         'Revisor', 'Testador', 'Visual']):
                    cy = (660 - (f - 56) * 26 - j * 36) * escala
                    if 400 * escala < cy < 640 * escala:
                        dr.text((215 * escala, cy), nome_cred,
                                font=fonte(11), fill=(255, 255, 255),
                                anchor='mm')
        dr.rounded_rectangle([8, 8, 330, 44], 16, fill=(10, 24, 16, 235))
        dr.text((20, 26), 'PRÉVIA · cinema detalhado', font=fonte(19),
                fill=(166, 247, 80), anchor='lm')
        quadros.append(img.convert('RGB'))
    destino = RAIZ.parent / 'your_files' / 'agentes-superior-previa-comodo-cinema.gif'
    quadros[0].save(destino, save_all=True, append_images=quadros[1:],
                    duration=160, loop=0, optimize=True)
    folha = Image.new('RGB', (larg * 3, alt * 2), (18, 18, 18))
    for i, fi in enumerate([8, 20, 34, 46, 54, 62]):
        folha.paste(quadros[fi], ((i % 3) * larg, (i // 3) * alt))
    folha.save('/tmp/previa-cinema-quadros.png')
    print('prévia', destino.name)

if __name__ == '__main__':
    if 'cinema' in sys.argv:
        mapa4, n4 = montar('mapa-cinema.jpg',
            [comodo_cinema(), comodo_saguao()])
        previa_cinema(mapa4, n4)
        print('mapa e previa do cinema gerados')
        sys.exit(0)
    mapa1, n1 = montar('mapa-escritorio.jpg',
        [comodo_escritorio(), comodo_copa(), comodo_descanso(), comodo_lazer()],
        portas=(660, 1320, 1980))
    mapa2, n2 = montar('mapa-andar2.jpg',
        [comodo_reuniao(), comodo_banheiro(), comodo_varanda(), comodo_quintal()],
        portas=(660, 1320, 1980))
    mapa3, n3 = montar('mapa-quartos.jpg',
        [comodo_quarto(i) for i in range(5)] + [comodo_salinha()])
    mapa4, n4 = montar('mapa-cinema.jpg',
        [comodo_cinema(), comodo_saguao()], portas=(1320,))
    todos = {'andar1': n1, 'andar2': n2, 'andar3': n3, 'andar4': n4}
    json.dump(todos, open('/tmp/nos-ambientes.json', 'w'),
              ensure_ascii=False, indent=1)
    with open(RAIZ / 'tools' / 'nos-gerados.txt', 'w') as fh:
        for andar, nos in todos.items():
            fh.write('// %s\n' % andar)
            for nome in sorted(nos):
                fh.write("  %s:[%d,%d],\n" % (nome, nos[nome][0], nos[nome][1]))
    previa('escritorio', mapa1, (0, 0, 900, 660),
           [(0, [(450, 640), n1['corredorE'], n1['escritorio'],
                 n1['frenteMesa0'], n1['mesa0']], 40),
            (1, [(450, 640), n1['corredorE'], n1['frenteMesa1'], n1['mesa1']], 40),
            (3, [(450, 640), n1['frenteMesa3'], n1['mesa3']], 40)],
           extras=[(2, n1['mesa2'], 40, 'revisando a entrega ✓'),
                   (4, n1['mesa4'], 40, '')], bolt=True)
    previa('copa', mapa1, (0, 660, 900, 1320),
           [(0, [n1['copaFora'], n1['copaDentro'], n1['copaMeio'],
                 n1['copaMesa1']], 75),
            (2, [n1['copaFora'], n1['copaDentro'], n1['copaMeio'],
                 n1['copaMesa2']], 75)],
           extras=[(1, n1['copaBalcao'], 6, 'pegando café ☕'),
                   (3, n1['copaGeladeira'], 6, '')], bolt=True)
    previa('descanso', mapa1, (0, 1320, 900, 1980),
           [(1, [n1['descansoPorta'], (450, 1620), n1['sofaFrente'],
                 n1['sofa2']], 44),
            (4, [n1['descansoPorta'], (450, 1620), n1['poltronaFrente'],
                 n1['poltrona']], 42)],
           extras=[(3, n1['cama'], 48, 'descansando 💤'),
                   (0, n1['sofa1'], 44, '')], bolt=True)
    previa('lazer', mapa1, (0, 1980, 900, 2640),
           [(0, [n1['lazerEntrada'], (450, 2320), n1['tvFrente'], n1['tv1']], 40),
            (2, [n1['lazerEntrada'], (450, 2320), n1['tvFrente'], n1['tv2']], 40),
            (4, [n1['lazerEntrada'], n1['lazerDir'], n1['sinuca']], 0)],
           extras=[(1, n1['fliperama'], 0, 'recorde novo! 🕹️'),
                   (3, n1['conversa1'], 2, '')], bolt=True)
    previa('andar2', mapa2, (0, 0, 900, 2640),
           [(0, [n2['escada'], (450, 560), n2['reuniao3']], 40),
            (1, [n2['escada'], (450, 560), n2['reuniao2']], 46),
            (3, [n2['quintalEntrada'], n2['quintalMeio'], n2['quintalPicnic']], 75),
            (4, [n2['varandaPorta'], n2['varandaMeio'], n2['varandaSofa']], 44)],
           escala=0.40,
           extras=[(2, n2['banheiroPia'], 6, 'lavando o rosto')])
    previa('quartos', mapa3, (0, 0, 900, 2640),
           [(0, [n3['corredor5'], n3['corredor2'], n3['corredor0'],
                 n3['porta0'], n3['quarto0'], n3['cama0']], 48),
            (3, [n3['corredor5'], n3['corredor3'], n3['porta3'],
                 n3['quarto3'], n3['cama3']], 48)],
           escala=0.40, larg_sprite=64,
           extras=[(4, n3['salaComum'], 2, 'salinha comum 🎉')])
    previa_cinema(mapa4, n4)
    print('ambientes prontos, mapas e prévias gerados')
