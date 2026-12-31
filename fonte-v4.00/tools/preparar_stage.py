#!/usr/bin/env python3
"""Copia os scripts do stage para os nomes versionados que o
index.html pede (ex.: mundo-v355.js). Nome novo a cada versao
impede o cache do WebView de segurar o arquivo antigo com o mesmo
endereco -- foi o que deixou o corredor velho no celular mesmo com
a atualizacao publicada (relato de Crystian, 28/12/2026)."""
import pathlib, re, shutil, sys

stage = pathlib.Path(sys.argv[1])
index = (stage / 'index.html').read_text()
for nome in re.findall(r'src="([a-z0-9-]+-v\d+\.js)"', index):
    base = re.sub(r'-v\d+\.js$', '.js', nome)
    origem = stage / base
    if not origem.exists():
        raise SystemExit(f'falta {base} no stage para gerar {nome}')
    shutil.copyfile(origem, stage / nome)
    print('stage:', nome, '<-', base)
