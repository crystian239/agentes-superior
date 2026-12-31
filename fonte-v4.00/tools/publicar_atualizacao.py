#!/usr/bin/env python3
"""Publica atualizacao automatica no Supabase do dono (bucket equipe).

Uso: publicar_atualizacao.py VERSAO CODIGO NATIVO_MINIMO "notas"
Compara com o manifesto ja publicado e sobe SO os arquivos que mudaram
(na primeira versao, nenhum: eles ja estao dentro do APK). O manifesto
vai por ultimo: so entao os aparelhos enxergam a versao nova.
A chave usada e a publica do config.js; nenhum codigo da sala vai junto.
"""
import json, pathlib, re, subprocess, sys, time, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from gerar_manifesto import manifesto

RAIZ = pathlib.Path(__file__).resolve().parent.parent
STAGE = RAIZ / 'build' / 'assets-stage'

def credenciais():
    cfg = (RAIZ / 'assets' / 'config.js').read_text()
    url = re.search(r'https://[a-z0-9]+\.supabase\.co', cfg).group(0)
    chave = max(re.findall(r'[A-Za-z0-9_-]{20,}', cfg), key=len)
    return url, chave

def subir(url, chave, caminho, dados, tipo='application/octet-stream'):
    for tentativa in range(4):
        try:
            req = urllib.request.Request(
                f'{url}/storage/v1/object/equipe/atualizacao/{caminho}',
                data=dados, method='POST',
                headers={'apikey': chave, 'Authorization': 'Bearer ' + chave,
                         'Content-Type': tipo, 'x-upsert': 'true'})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.status
        except Exception:
            if tentativa == 3: raise
            time.sleep(3 * (tentativa + 1))

def manifesto_publicado(url):
    # Falha de rede NAO pode virar "sem manifesto anterior": nesse caso
    # a base seria o proprio stage atual e nada subiria, com o manifesto
    # apontando para arquivos que nao estao no servidor.
    for tentativa in range(5):
        try:
            saida = subprocess.check_output(
                ['curl', '-sS', '--retry', '3', '-H', 'Cache-Control: no-cache',
                 url + '/storage/v1/object/public/equipe/atualizacao/manifesto.json'],
                timeout=60)
            return json.loads(saida)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if tentativa == 4: raise
        except Exception:
            if tentativa == 4: raise
        time.sleep(3 * (tentativa + 1))

def main():
    versao, codigo, nativo, notas = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
    url, chave = credenciais()
    arquivos = manifesto(STAGE)
    anterior = manifesto_publicado(url)
    hashes_ant = {k: v['sha256'] for k, v in
                  (anterior or {}).get('arquivos', {}).items()}
    # Sem manifesto anterior, a base e o proprio APK: nada para subir.
    if anterior is None:
        base = json.loads((STAGE / 'manifesto-base.json').read_text())['arquivos']
        hashes_ant = {k: v['sha256'] for k, v in base.items()}
    mudados = [c for c, i in arquivos.items() if hashes_ant.get(c) != i['sha256']]
    for caminho in mudados:
        status = subir(url, chave, 'arquivos/' + caminho,
                       (STAGE / caminho).read_bytes())
        assert status in (200, 201), (caminho, status)
        print('subiu', caminho)
    m = {'versao': versao, 'codigo': codigo, 'nativoMinimo': nativo,
         'notas': notas, 'arquivos': arquivos}
    status = subir(url, chave, 'manifesto.json',
                   json.dumps(m, ensure_ascii=False).encode(), 'application/json')
    assert status in (200, 201), status
    print(f'publicado: v{versao} codigo {codigo}, {len(arquivos)} arquivos no manifesto, {len(mudados)} subidos')

if __name__ == '__main__':
    main()
