#!/usr/bin/env python3
# Thor e Doutor Destino IGUAIS a previa aprovada por Crystian em
# 28/12/2026 ("Exatamente isso"): os sprites sao recortados da
# propria folha aprovada (mundo-nitro/referencia-fantasias/
# thor-doom-previa-aprovada.jpg), com fundo removido, e viram uma
# peca de corpo inteiro (ch-9201 / ch-9202) no motor Nitro.
# Frente, costas, lados, sentado e acenando sao os desenhos da
# folha aprovada. O andar usa folhas de ciclo geradas a partir
# dela (thor/doom-andando-folha.webp): 4 quadros de passo por
# orientacao (frente-diagonal, lado, costas-diagonal e frente),
# pernas/bracos/capa mexendo quadro a quadro igual ao Habbo.
# Todos os quadros vao na MESMA caixa com a MESMA ancora (centro
# do tronco e linha dos pes fixos): trocar de quadro/direcao nao
# treme, nao pisca e nao pula de posicao (relato de Crystian
# 28/12/2026: sem animacao de andar/virar e tremendo ao virar).
# Idempotente: rodar de novo regera as libs e nao duplica sets.
import io, json, os, struct, zlib
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

RAIZ = os.path.join(os.path.dirname(__file__), '..', 'mundo-nitro')
FIG = os.path.join(RAIZ, 'assets', 'figure')
GAMEDATA = os.path.join(RAIZ, 'assets', 'gamedata')
FOLHA = os.path.join(RAIZ, 'referencia-fantasias',
                     'thor-doom-previa-aprovada.jpg')
FOLHA_ANDAR = {
    'thor': os.path.join(RAIZ, 'referencia-fantasias',
                         'thor-andando-folha.webp'),
    'doom': os.path.join(RAIZ, 'referencia-fantasias',
                         'doom-andando-folha.webp'),
}
# linhas da folha de andar: 0 frente-diagonal, 1 lado,
# 2 costas-diagonal, 3 frente; colunas = 4 quadros do passo
LINHAS_ANDAR = ['frentediag', 'lado', 'costasdiag', 'frenteandar']
# caixa fixa de TODOS os quadros (largura, altura) por personagem
CAIXA = {'thor': (72, 96), 'doom': (68, 90)}

POSES = ['frente', 'costas', 'lado-esquerdo', 'lado-direito',
         'andando', 'sentado', 'acenando']
# celulas de cada pose na folha 1536x2048 (x0, y0, x1, y1)
CELULAS = {
    'thor': [(0, 315, 235, 678), (235, 315, 455, 678),
             (455, 315, 657, 678), (657, 315, 840, 678),
             (840, 315, 1045, 678), (1045, 315, 1285, 678),
             (1285, 285, 1536, 678)],
    'doom': [(0, 800, 235, 1128), (235, 800, 455, 1128),
             (455, 800, 657, 1128), (657, 800, 840, 1128),
             (840, 800, 1045, 1128), (1045, 800, 1275, 1128),
             (1275, 770, 1536, 1128)],
}
ALTURA = {'thor': 90, 'doom': 84}
ALTURA_POSE = {'thor': {'sentado': 64, 'acenando': 92},
               'doom': {'sentado': 63, 'acenando': 87}}
# centro do corpo dentro da caixa do recorte (o martelo/braco
# levantado deslocam a caixa; a ancora fica no corpo, nao na caixa)
ANCORA = {
    'thor': {'frente': .58, 'costas': .50, 'lado-esquerdo': .55,
             'lado-direito': .45, 'andando': .56, 'sentado': .52,
             'acenando': .43},
    'doom': {'frente': .50, 'costas': .50, 'lado-esquerdo': .50,
             'lado-direito': .50, 'andando': .52, 'sentado': .50,
             'acenando': .46},
}


def recortar(folha, caixa, quem, pose):
    """Remove o fundo azul-escuro da folha por inundacao a partir
    das bordas, mantendo o desenho pixel a pixel."""
    crop = np.array(folha.crop(caixa)).astype(int)
    r, g, b = crop[:, :, 0], crop[:, :, 1], crop[:, :, 2]
    fundo = (crop.max(axis=2) < 44) & (b > r + 4) & (b > g + 4)
    lab, _ = ndimage.label(fundo)
    bordas = set(np.unique(np.concatenate(
        [lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    fg = ~np.isin(lab, list(bordas))
    # fica o personagem (maior componente) + pedacos grandes dele
    # (martelo/capa separados por 1-2px); some estrela e fragmento
    lab, n = ndimage.label(fg)
    tamanhos = [(i, int(np.sum(lab == i))) for i in range(1, n + 1)]
    principal = max(tamanhos, key=lambda t: t[1])[0]
    ys, xs = np.where(lab == principal)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    fica = np.zeros_like(fg)
    for i, tam in tamanhos:
        yy, xx = np.where(lab == i)
        if i == principal or (tam >= 500 and xx.min() >= x0 - 30 and
                              xx.max() <= x1 + 30 and yy.min() >= y0 - 10
                              and yy.max() <= y1 + 10):
            fica[lab == i] = True
    fg = fica
    # buracos internos pequenos (fundo preso entre capa e perna)
    inv = ~fg
    lab, n = ndimage.label(inv)
    bordas = set(np.unique(np.concatenate(
        [lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    for i in range(1, n + 1):
        if i not in bordas and np.sum(lab == i) < 900:
            fg[lab == i] = True
    if quem == 'thor' and pose == 'andando':
        # o fundo mordeu a capa/perna escuras: fecha a mordida na
        # metade de baixo e pinta com a cor opaca mais proxima
        fechado = ndimage.binary_closing(
            fg, structure=np.ones((13, 13)), iterations=1)
        metade = np.zeros_like(fg)
        metade[fg.shape[0] // 2:] = True
        novos = fechado & ~fg & metade
        _, inds = ndimage.distance_transform_edt(
            ~fica, return_indices=True)
        crop[novos] = crop[inds[0][novos], inds[1][novos]]
        fg = fg | novos
    else:
        fg = ndimage.binary_closing(fg, iterations=1)
    fg = ndimage.binary_erosion(fg, iterations=1)  # tira a franja
    ys, xs = np.where(fg)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    rgba = np.dstack([crop, (fg * 255).astype(np.uint8)])
    return Image.fromarray(
        rgba[y0:y1, x0:x1].astype(np.uint8), 'RGBA')


def reduzir(sprite, altura):
    largura = max(1, round(sprite.width * altura / sprite.height))
    pequeno = sprite.resize((largura, altura), Image.LANCZOS)
    alfa = pequeno.getchannel('A').point(
        lambda v: 0 if v < 35 else 255 if v > 190 else v)
    pequeno.putalpha(alfa)
    return pequeno.filter(
        ImageFilter.UnsharpMask(radius=1, percent=85, threshold=2))


def centro_tronco(img):
    """Centro horizontal do tronco/cabeca (parte de cima do
    desenho): ancora estavel entre quadros, diferente da caixa
    inteira, que muda com perna/capa/martelo e fazia tremer."""
    a = np.array(img)[:, :, 3] > 40
    topo = a[:max(8, int(img.height * 0.45))]
    ys, xs = np.where(topo)
    if len(xs) == 0:
        return img.width / 2
    return float(xs.mean())


def encaixar(img, quem, altura_caixa=None):
    """Poe o desenho na caixa fixa: centro do tronco no centro
    da caixa e pes na mesma linha, sempre. E o que mata a
    tremida ao andar/virar/agir."""
    largura, altura = CAIXA[quem]
    altura = altura_caixa or altura
    caixa = Image.new('RGBA', (largura, altura), (0, 0, 0, 0))
    x = round(largura / 2 - centro_tronco(img))
    y = altura - img.height
    caixa.paste(img, (x, y), img)
    return caixa


def extrair_andar(quem):
    """Recorta os 16 quadros da folha de andar (fundo magenta),
    reduz para a altura do boneco e encaixa na caixa fixa."""
    folha = Image.open(FOLHA_ANDAR[quem]).convert('RGB')
    cw, ch = folha.width // 4, folha.height // 4
    quadros = {}
    for linha, nome_linha in enumerate(LINHAS_ANDAR):
        for q in range(4):
            celula = np.array(folha.crop(
                (q * cw, linha * ch, (q + 1) * cw,
                 (linha + 1) * ch))).astype(int)
            r, g, b = celula[:, :, 0], celula[:, :, 1], celula[:, :, 2]
            fundo = (r > 140) & (b > 140) & (g < 130)
            fg = ~fundo
            lab, n = ndimage.label(fg)
            tamanhos = [(i, int(np.sum(lab == i)))
                        for i in range(1, n + 1)]
            principal = max(tamanhos, key=lambda t: t[1])[0]
            fica = lab == principal
            for i, tam in tamanhos:
                if tam >= 300:
                    fica = fica | (lab == i)
            ys, xs = np.where(fica)
            rgba = np.dstack([celula, (fica * 255).astype(np.uint8)])
            bruto = Image.fromarray(
                rgba[ys.min():ys.max() + 1,
                     xs.min():xs.max() + 1].astype(np.uint8), 'RGBA')
            quadros[(nome_linha, q)] = encaixar(
                reduzir(bruto, ALTURA[quem]), quem)
    # ciclo de passo igual ao Habbo: quadro 2 e o passo da OUTRA
    # perna (espelho das pernas do quadro 0) e o quadro 3 e a
    # passagem com o outro pe levantando (espelho do quadro 1)
    for nome_linha in LINHAS_ANDAR:
        quadros[(nome_linha, 2)] = trocar_pernas(
            quadros[(nome_linha, 0)], quem, nome_linha)
        quadros[(nome_linha, 3)] = trocar_pernas(
            quadros[(nome_linha, 1)], quem, nome_linha)
    return quadros


def trocar_pernas(img, quem, linha=''):
    """Passo oposto de verdade: espelha SO as pernas (abaixo do
    quadril, sem capa nem martelo) em volta do centro do corpo.
    A folha gerada repetia a mesma perna na frente nos quadros
    0 e 2, entao parecia balancar sem dar passos (relato de
    Crystian 28/12/2026). Com a troca, o ciclo vira igual ao
    Habbo: perna esquerda frente, passagem, perna direita
    frente, passagem."""
    a = np.array(img).astype(int)
    h, w = a.shape[:2]
    cx = w // 2
    # de costas a capa cobre as coxas: troca so canela/pe
    y0 = int(h * (0.84 if linha == 'costasdiag' else 0.64))
    r, g, b, alfa = a[:, :, 0], a[:, :, 1], a[:, :, 2], a[:, :, 3]
    if quem == 'thor':  # capa vermelha fica; martelo a esquerda fica
        capa = (r > 80) & (r > g + 35) & (r > b + 25)
        x_min, x_max = cx - 14, cx + 23
    else:  # capa/manto verdes ficam
        capa = (g > r + 18) & (g > b + 8)
        x_min, x_max = cx - 19, cx + 23
    zona = np.zeros((h, w), bool)
    zona[y0:, x_min:x_max] = True
    pernas = zona & (alfa > 40) & ~capa
    # fecha buracos da mascara dentro da silhueta das pernas
    pernas = ndimage.binary_closing(pernas, iterations=1) & zona & (alfa > 40) & ~capa
    novo = a.copy()
    novo[pernas, 3] = 0
    # tapa o buraco atras das pernas com a cor opaca mais proxima
    # da mesma linha (capa/fundo), sem inventar desenho novo
    for y in range(y0, h):
        linha = novo[y]
        opacos = np.where(linha[:, 3] > 40)[0]
        if len(opacos) == 0:
            continue
        for x in np.where(pernas[y])[0]:
            perto = opacos[np.argmin(np.abs(opacos - x))]
            # so tapa com cor de capa vizinha; o resto fica
            # transparente, sem borrao atravessando o corpo
            if abs(perto - x) <= 6 and capa[y, perto]:
                novo[y, x] = linha[perto]
    # cola as pernas espelhadas: quem estava na frente vai para
    # tras e vice-versa, joelho e pe acompanham
    ys, xs = np.where(pernas)
    for y, x in zip(ys, xs):
        xm = 2 * cx - x
        if 0 <= xm < w:
            novo[y, xm] = a[y, x]
    # tira franja magenta do recorte original que a troca expoe
    magenta = (novo[:, :, 0] > 140) & (novo[:, :, 2] > 140) & \
        (novo[:, :, 1] < 130)
    novo[magenta, 3] = 0
    # limpa fragmentos soltos que a troca possa ter criado
    fg = novo[:, :, 3] > 40
    lab, n = ndimage.label(fg)
    if n > 1:
        tamanhos = [(i, int(np.sum(lab == i))) for i in range(1, n + 1)]
        principal = max(tamanhos, key=lambda t: t[1])[0]
        for i, tam in tamanhos:
            if i != principal and tam < 60:
                novo[lab == i, 3] = 0
    return Image.fromarray(novo.astype(np.uint8), 'RGBA')


def gravar_nitro(caminho, arquivos):
    out = struct.pack('>h', len(arquivos))
    for nome, raw in arquivos.items():
        comp = zlib.compress(raw, 9)
        out += struct.pack('>h', len(nome)) + nome.encode()
        out += struct.pack('>i', len(comp)) + comp
    open(caminho, 'wb').write(out)


# Direcoes do motor (sim): 0 norte (costas-diag. esquerda),
# 1 nordeste (costas), 2 leste (frente-diag. direita),
# 3 sudeste (lado direito), 4 sul (frente-diag. esquerda),
# 5 sudoeste (frente), 6 oeste (costas-diag. direita),
# 7 noroeste (lado esquerdo). Espelhar gera o lado esquerdo.
# (linha da folha de andar ou pose aprovada, espelhado)
PARADO = [('costasdiag', True), ('costas', False),
          ('frentediag', False), ('lado-direito', False),
          ('frentediag', True), ('frente', False),
          ('costasdiag', False), ('lado-esquerdo', False)]
ANDAR_LINHA = [('costasdiag', True), ('costasdiag', True),
               ('frentediag', False), ('lado', False),
               ('frentediag', True), ('frenteandar', False),
               ('costasdiag', False), ('lado', True)]


def montar_lib(nome, set_id, sprites, quem):
    """sprites: chave -> imagem ja na caixa fixa. Empacota
    variantes (chave, espelhado) e liga acoes/direcoes/quadros.
    Todo quadro tem o mesmo tamanho e a mesma ancora no motor:
    andar, virar e agir nao tremem nem pulam."""
    variantes = {}
    for chave, img in sprites.items():
        variantes[(chave, False)] = img
        variantes[(chave, True)] = img.transpose(Image.FLIP_LEFT_RIGHT)
    folha_w = 512
    posicoes = {}
    x = y = linha_h = 0
    for chave, img in variantes.items():
        if x + img.width > folha_w:
            x = 0
            y += linha_h + 2
            linha_h = 0
        posicoes[chave] = (x, y)
        x += img.width + 2
        linha_h = max(linha_h, img.height)
    folha = Image.new('RGBA', (folha_w, y + linha_h), (0, 0, 0, 0))
    for chave, img in variantes.items():
        folha.paste(img, posicoes[chave], img)

    assets, frames = {}, {}

    def ligar(acao, direcao, quadro, chave, espelhado, parte='ch'):
        img = variantes[(chave, espelhado)]
        px, py = posicoes[(chave, espelhado)]
        # Ancora unica: centro da caixa fixa. O x do JSON e
        # negado ao carregar; com a caixa centrada no tronco,
        # x = largura/2 - 33,5 poe o corpo no centro do canvas
        # nas duas orientacoes, igual em todo quadro/direcao.
        chave_asset = f'h_{acao}_{parte}_{set_id}_{direcao}_{quadro}'
        assets[chave_asset] = {
            'x': round(img.width / 2 - 33.5),
            'y': img.height - (10 if chave == 'sentado' else 6)}
        frames[nome + '_' + chave_asset] = {
            'frame': {'x': px, 'y': py, 'w': img.width,
                      'h': img.height},
            'rotated': False, 'trimmed': False,
            'spriteSourceSize': {'x': 0, 'y': 0, 'w': img.width,
                                 'h': img.height},
            'sourceSize': {'w': img.width, 'h': img.height},
            'pivot': {'x': 0.5, 'y': 0.5}}

    def parado(d):
        chave, esp = PARADO[d]
        # diagonal/lado parado = quadro de passagem do passo
        # (pernas juntas), nao pose andando congelada
        if chave in LINHAS_ANDAR:
            return (chave, 1), esp
        return chave, esp

    for acao in ['std', 'spk', 'crr', 'drk']:
        for d in range(8):
            chave, esp = parado(d)
            ligar(acao, d, 0, chave, esp)
            ligar(acao, d, 1, chave, esp)
    for d in range(8):
        # andar de verdade: 4 quadros do ciclo, pernas/bracos/
        # capa mexendo, sem alternar com a pose parada
        linha, esp = ANDAR_LINHA[d]
        for q in range(4):
            ligar('wlk', d, q, (linha, q), esp)
    for d in range(8):
        esp = d in (0, 4, 7)
        ligar('sit', d, 0, 'sentado', esp)
        # sem pose deitado na folha: sentado (nao dormem no
        # saguao) para nunca sumir do motor
        ligar('lay', d, 0, 'sentado', esp)
        ligar('lsp', d, 0, 'sentado', esp)
    # Acenar/respeito/sinal/sopro/riso: a figura inteira troca
    # para a pose acenando (sem corpo parado por baixo, sem
    # braco/cabeca duplicados), alternando com a frente na
    # mesma caixa/ancora: acena sem tremer.
    for d in range(8):
        costas = d in (0, 1, 6)
        esp = d in (0, 4, 7)
        poses = (['costas'] * 4 if costas else
                 ['acenando', 'frente', 'acenando', 'frente'])
        for q, pose in enumerate(poses):
            ligar('wav', d, q, pose, esp)
        for acao in ['respect', 'sig', 'blw', 'lgh']:
            ligar(acao, d, 0, 'costas' if costas else 'acenando', esp)
            ligar(acao, d, 1, 'costas' if costas else 'acenando', esp)
    for d in range(8):  # danca: passo + aceno revezando
        linha, esp = ANDAR_LINHA[d]
        for q, chave in enumerate([(linha, 0), 'acenando',
                                   (linha, 2), 'acenando']):
            ligar('dnc', d, q, chave, esp)

    spec = {'name': nome, 'assets': assets,
            'spritesheet': {'frames': frames, 'meta': {
                'image': nome + '.png', 'format': 'RGBA8888',
                'size': {'w': folha.width, 'h': folha.height},
                'scale': 1}}}
    buf = io.BytesIO()
    folha.save(buf, format='PNG')
    gravar_nitro(os.path.join(FIG, nome + '.nitro'),
                 {nome + '.json': json.dumps(spec).encode(),
                  nome + '.png': buf.getvalue()})
    print('lib', nome, folha.size, len(assets), 'assets')


PARTES = ['ch', 'lh', 'rh']


def garantir_set(fd, set_id):
    for st in fd['setTypes']:
        if st['type'] == 'ch':
            existente = next((s for s in st['sets']
                              if s['id'] == set_id), None)
            if existente is None:
                existente = {
                    'id': set_id, 'gender': 'U', 'club': 0,
                    'colorable': False, 'selectable': False,
                    'preselectable': False, 'sellable': False,
                    'parts': []}
                st['sets'].append(existente)
                print('set ch', set_id)
            for i, tipo in enumerate(PARTES):
                if not any(p['type'] == tipo
                           for p in existente['parts']):
                    existente['parts'].append(
                        {'id': set_id, 'type': tipo,
                         'colorable': False, 'index': i,
                         'colorindex': 1})
                    print('parte', tipo, 'no set', set_id)
            return


def garantir_lib(fm, lib_id, set_id):
    existente = next((l for l in fm['libraries']
                      if l['id'] == lib_id), None)
    if existente is None:
        existente = {'id': lib_id, 'revision': 1, 'parts': []}
        fm['libraries'].append(existente)
        print('figuremap', lib_id)
    for tipo in PARTES:
        if not any(p['type'] == tipo and p['id'] == set_id
                   for p in existente['parts']):
            existente['parts'].append({'id': set_id, 'type': tipo})
            print('figuremap parte', tipo, lib_id)


def main():
    folha = Image.open(FOLHA).convert('RGB')
    assert folha.size == (1536, 2048), folha.size
    for quem, nome, set_id in [('thor', 'fantasia_M_thorprevia3', 9201),
                               ('doom', 'fantasia_M_doomprevia3', 9202)]:
        sprites = {}
        for pose, caixa in zip(POSES, CELULAS[quem]):
            bruto = recortar(folha, caixa, quem, pose)
            altura = ALTURA_POSE[quem].get(pose, ALTURA[quem])
            reduzido = reduzir(bruto, altura)
            sprites[pose] = encaixar(
                reduzido, quem,
                altura_caixa=72 if pose == 'sentado' else None)
            print(quem, pose, bruto.size, '->', sprites[pose].size)
        sprites.update(extrair_andar(quem))
        print(quem, 'quadros de andar', len(sprites))
        montar_lib(nome, set_id, sprites, quem)
    fd = json.load(open(os.path.join(GAMEDATA, 'FigureData.json')))
    fm = json.load(open(os.path.join(GAMEDATA, 'FigureMap.json')))
    garantir_set(fd, 9201)
    garantir_set(fd, 9202)
    garantir_lib(fm, 'fantasia_M_thorprevia3', 9201)
    garantir_lib(fm, 'fantasia_M_doomprevia3', 9202)
    # nome novo da biblioteca fura o cache do WebView: com o nome
    # antigo o celular reusava a folha sem passos da versao anterior
    # (relato de Crystian 28/12/2026: pernas nao mexiam no aparelho).
    fm['libraries'] = [l for l in fm['libraries']
                       if l['id'] not in ('fantasia_M_thorprevia',
                                          'fantasia_M_doomprevia')]
    for velho in ('fantasia_M_thorprevia.nitro',
                  'fantasia_M_doomprevia.nitro'):
        caminho = os.path.join(FIG, velho)
        if os.path.exists(caminho):
            os.remove(caminho)
    json.dump(fd, open(os.path.join(GAMEDATA, 'FigureData.json'), 'w'))
    json.dump(fm, open(os.path.join(GAMEDATA, 'FigureMap.json'), 'w'))
    print('Thor e Doutor Destino da previa aprovada prontos')


if __name__ == '__main__':
    main()
