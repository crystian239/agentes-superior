#!/usr/bin/env python3
"""Gera manifesto.json (hash SHA-256 de cada arquivo) de uma pasta."""
import hashlib, json, pathlib, sys

def manifesto(pasta):
    pasta = pathlib.Path(pasta)
    arquivos = {}
    for f in sorted(pasta.rglob('*')):
        if f.is_file() and f.name not in ('manifesto.json', 'manifesto-base.json'):
            dados = f.read_bytes()
            arquivos[str(f.relative_to(pasta))] = {
                'sha256': hashlib.sha256(dados).hexdigest(),
                'tamanho': len(dados),
            }
    return arquivos

if __name__ == '__main__':
    pasta, saida = sys.argv[1], sys.argv[2]
    versao = sys.argv[3] if len(sys.argv) > 3 else ''
    codigo = int(sys.argv[4]) if len(sys.argv) > 4 else 0
    nativo = int(sys.argv[5]) if len(sys.argv) > 5 else 0
    notas = sys.argv[6] if len(sys.argv) > 6 else ''
    m = {'versao': versao, 'codigo': codigo, 'nativoMinimo': nativo,
         'notas': notas, 'arquivos': manifesto(pasta)}
    pathlib.Path(saida).write_text(json.dumps(m, ensure_ascii=False))
    print(f"manifesto: {len(m['arquivos'])} arquivos, versao {versao} codigo {codigo}")
