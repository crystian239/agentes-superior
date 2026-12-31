# Atualização automática (desde a v3.44)

O aplicativo confere ao abrir, ao voltar para ele e a cada 5 minutos o
manifesto em `equipe/atualizacao/manifesto.json` no Supabase do dono.
Baixa só os arquivos que mudaram de `equipe/atualizacao/arquivos/`,
confere tamanho e SHA-256 de cada um e só troca a cópia inteira quando
tudo chegou certo. Se falhar, mantém a versão atual e tenta depois.
Contas, sala, cômodos, inventário e configurações não são tocados.

## Publicar alteração nova (sem APK)
1. Editar o código em `assets/` (e `mundo-nitro/` se for o mundo).
2. Rodar `bash build.sh` (gera `build/assets-stage` e o manifesto base;
   o APK gerado pode ser descartado se nada nativo mudou).
3. Subir a versão em `assets/app.js` (versaoApp) e publicar:
   `python3 tools/publicar_atualizacao.py VERSAO CODIGO NATIVO_MINIMO "notas"`
   CODIGO sempre maior que o anterior. NATIVO_MINIMO = menor versionCode
   de APK que aceita esta atualização (65 para a v3.44).
4. Os aparelhos atualizam sozinhos e mostram "Atualizado para a versão vX".

## Quando ainda precisa de APK
Mudança nativa Android (permissão nova, ícone, Java/Kotlin, slots):
gerar APK novo, subir versionCode em `tools/gerar_slots.py` e publicar
a atualização com NATIVO_MINIMO novo. Aparelho antigo avisa dentro do
aplicativo que aquela versão precisa de APK novo.
