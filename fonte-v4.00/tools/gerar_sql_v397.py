#!/usr/bin/env python3
"""Gera api/hotel-servidor-v397.sql (v3.97).

Catalogo resumido: a regra de preco do motor do jogo
(assets/hotel/motor/economia.js precoDe) so tem poucas faixas.
Quem cai na faixa padrao (2 creditos) nao precisa de linha; as
excecoes (raro/diamante/teleporte/wired/jogos/comida) vao como
listas de classes por faixa, geradas de assets/hotel/dados/
moveis.json. Movel de credito CF_<valor>_ o preco sai do nome,
igual ao motor. Rodar de novo regenera o arquivo inteiro.
"""
import collections
import json
import pathlib
import re

RAIZ = pathlib.Path(__file__).resolve().parent.parent


def preco(m):
    classe, cat, linha = m["classe"], m.get("cat", ""), m.get("linha", "")
    cf = re.match(r"^CF_(\d+)_", classe, re.I)
    if cf:
        return ("creditos", int(cf.group(1)), 0)
    if re.match(r"^(rare|bonusrare|diamond|nft|collectibles)", linha) \
            or cat == "trophy":
        return ("creditos", 25, 25 if linha == "diamond" else 0)
    if cat == "teleport":
        return ("creditos", 6, 0)
    if cat.startswith("wired") or classe.startswith("wf_"):
        return ("creditos", 3, 0)
    if cat in ("games", "leaderboards", "roller"):
        return ("creditos", 5, 0)
    if cat in ("food", "plants", "rug"):
        return ("duckets", 20, 0)
    return ("creditos", 2, 0)


def catalogo_sql():
    moveis = json.loads(
        (RAIZ / "assets/hotel/dados/moveis.json").read_text())
    faixas = collections.defaultdict(list)
    for m in moveis:
        p = preco(m)
        if p == ("creditos", 2, 0):
            continue  # faixa padrao: sem linha
        if re.match(r"^CF_\d+_", m["classe"], re.I):
            continue  # preco sai do nome da classe
        faixas[p].append(m["classe"])
    partes = []
    total = 0
    for (moeda, valor, diamantes), classes in sorted(faixas.items()):
        classes = sorted(set(classes))
        total += len(classes)
        # listas em blocos para o SQL Editor nao engasgar
        for i in range(0, len(classes), 400):
            bloco = classes[i:i + 400]
            lista = ", ".join(
                "'" + c.replace("'", "''") + "'" for c in bloco)
            partes.append(
                "insert into public.hotel_catalogo_precos "
                "(classe, moeda, valor, diamantes)\n"
                f"select unnest(array[{lista}]), "
                f"'{moeda}', {valor}, {diamantes}\n"
                "on conflict (classe) do update set "
                "moeda = excluded.moeda, valor = excluded.valor, "
                "diamantes = excluded.diamantes;")
    return "\n".join(partes), total, len(moveis)


def funcao_tarefas_revisao():
    etapa1 = (RAIZ / "api/sala-segura-etapa1.sql").read_text()
    ini = etapa1.index(
        "create or replace function public.sala_tarefas_escrita()")
    fim = etapa1.index(
        "create or replace function public.sala_agentes_escrita()")
    funcao = etapa1[ini:fim].rstrip() + "\n"
    antiga = "not in ('a_fazer','fazendo','concluida')"
    assert antiga in funcao
    return funcao.replace(
        antiga, "not in ('a_fazer','fazendo','revisao','concluida')")


def main():
    catalogo, excecoes, total = catalogo_sql()
    modelo = (RAIZ / "api/hotel-servidor-v397.modelo.sql").read_text()
    sql = modelo.replace("-- @@CATALOGO@@", catalogo)
    sql = sql.replace("-- @@TAREFAS_REVISAO@@",
                      funcao_tarefas_revisao().rstrip())
    destino = RAIZ / "api/hotel-servidor-v397.sql"
    destino.write_text(sql)
    print(f"{destino.name}: {len(sql)} bytes, catalogo resumido com "
          f"{excecoes} excecoes de {total} moveis "
          f"(padrao 2 creditos e CF_ sem linha)")


if __name__ == "__main__":
    main()
