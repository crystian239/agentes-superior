#!/bin/bash
# Compila o APK sem Gradle: javac -> d8 (dex) -> aapt2 -> zipalign -> apksigner
set -e
cd "$(dirname "$0")"
export JAVA_HOME="$HOME/workspace/tools/jdk-17"
export PATH="$JAVA_HOME/bin:$PATH"
SDK="$HOME/workspace/tools/android-sdk"
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"

python3 tools/gerar_slots.py
python3 tools/gerar_icone.py

echo "== Conferindo sintaxe dos arquivos do aplicativo =="
# Um erro de sintaxe no app.js deixa o aplicativo sem abrir (v3.23).
# Se qualquer arquivo falhar aqui, o build para e nenhum APK e entregue.
for f in assets/app.js assets/core.js assets/config.js assets/convidados-sql.js mundo-nitro/dist/mundo.js; do
  node --check "$f" || { echo "ERRO DE SINTAXE em $f - build cancelado"; exit 1; }
  echo "OK $f"
done

rm -rf build/classes build/dex build/res.zip build/unsigned.apk build/aligned.apk
mkdir -p build/classes build/dex

echo "== Compilando Java =="
find src -name '*.java' > build/sources.txt
javac -encoding UTF-8 -source 8 -target 8 -cp "$ANDROID_JAR" -d build/classes @build/sources.txt

echo "== Gerando dex =="
"$BT/d8" --lib "$ANDROID_JAR" --min-api 24 --output build/dex $(find build/classes -name '*.class')

echo "== Compilando recursos =="
"$BT/aapt2" compile --dir res -o build/res.zip

echo "== Preparando assets (sem o material bruto coletado) =="
rm -rf build/assets-stage
mkdir -p build/assets-stage
cp -r assets/* build/assets-stage/
# colecoes brutas ficam no projeto, nao dentro do APK
rm -rf build/assets-stage/habbo-objetos build/assets-stage/habbo-animais \
       build/assets-stage/habbo-fundos build/assets-stage/habbo-graficos \
       build/assets-stage/habbo-sons build/assets-stage/habbo-animacoes \
       build/assets-stage/habbo-ambientes-prontos \
       build/assets-stage/personagens.png build/assets-stage/escritorio.jpg \
       build/assets-stage/escritorio.js build/assets-stage/mapa-escritorio.jpg \
       build/assets-stage/mapa-andar2.jpg build/assets-stage/mapa-quartos.jpg \
       build/assets-stage/mapa-cinema.jpg build/assets-stage/habbo/objetos
echo "== Mundo Nitro (motor + assets enxutos) =="
cp mundo-nitro/dist/mundo.js build/assets-stage/mundo.js
mkdir -p build/assets-stage/mundo
cp mundo-nitro/renderer-config-app.json build/assets-stage/mundo/renderer-config.json
cp -r mundo-nitro/assets build/assets-stage/mundo/assets
rm -f build/assets-stage/mundo/assets/LISTA.txt
du -sh build/assets-stage/mundo build/assets-stage/mundo.js
python3 tools/preparar_stage.py build/assets-stage
echo "== Manifesto base da atualizacao automatica =="
python3 tools/gerar_manifesto.py build/assets-stage build/assets-stage/manifesto-base.json
echo "== Ligando APK (com assets) =="
"$BT/aapt2" link -o build/unsigned.apk -I "$ANDROID_JAR" \
    --manifest AndroidManifest.xml -A build/assets-stage build/res.zip

echo "== Adicionando classes.dex =="
(cd build/dex && zip -q ../unsigned.apk classes.dex)

echo "== Alinhando =="
"$BT/zipalign" -f 4 build/unsigned.apk build/aligned.apk

if [ ! -f agentes.keystore ]; then
    echo "== Gerando chave de assinatura =="
    keytool -genkeypair -keystore agentes.keystore -alias agentes \
        -keyalg RSA -keysize 2048 -validity 10000 \
        -storepass \"${AGENTES_KEYSTORE_PASS:?Defina AGENTES_KEYSTORE_PASS}\" -keypass \"${AGENTES_KEYSTORE_PASS:?Defina AGENTES_KEYSTORE_PASS}\" \
        -dname "CN=Agentes Superior, O=Crystian, C=BR"
fi

echo "== Assinando =="
mkdir -p "$HOME/workspace/your_files"
"$BT/apksigner" sign --ks agentes.keystore --ks-pass pass:${AGENTES_KEYSTORE_PASS:?Defina AGENTES_KEYSTORE_PASS} \
    --key-pass pass:${AGENTES_KEYSTORE_PASS:?Defina AGENTES_KEYSTORE_PASS} \
    --out "$HOME/workspace/your_files/Agentes-Superior.apk" build/aligned.apk

echo "== Verificando =="
"$BT/apksigner" verify --verbose "$HOME/workspace/your_files/Agentes-Superior.apk"
"$BT/aapt2" dump badging "$HOME/workspace/your_files/Agentes-Superior.apk" | head -5
ls -lh "$HOME/workspace/your_files/Agentes-Superior.apk"
