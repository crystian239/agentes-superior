# Transmissao ao vivo do Muse Principal: quadro da tela a cada 2s.
import json, os, subprocess, time, datetime, pathlib
from PIL import Image, ImageDraw, ImageFont
base='https://xrnasaatjalabztqsgpx.supabase.co'
anon=''; code=os.environ.get('SALA_CODIGO','')
def fonte(n):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']:
        try: return ImageFont.truetype(p,n)
        except: pass
    return ImageFont.load_default()
def estado():
    try:
        r=subprocess.run(['curl','-sS',base+'/rest/v1/equipe_presenca?agente_id=eq.muse-principal&select=status,atividade',
          '-H','apikey: '+anon,'-H','Authorization: Bearer '+anon,'-H','x-team-key: '+code],
          capture_output=True,text=True,timeout=10)
        d=json.loads(r.stdout)
        if d: return d[0].get('status','ativo'), d[0].get('atividade','livre')
    except Exception: pass
    return 'ativo','livre'
while True:
    try:
        st,at=estado()
        img=Image.new('RGB',(640,400),(10,18,8)); dr=ImageDraw.Draw(img)
        dr.rectangle([0,0,640,64],fill=(22,42,14))
        dr.ellipse([18,20,42,44],fill=(230,57,70))
        dr.text((54,16),'AO VIVO · Muse Principal (Gerente)',font=fonte(24),fill=(255,255,255))
        dr.text((24,110),'Agora: '+st,font=fonte(34),fill=(166,247,80))
        dr.text((24,170),str(at)[:60],font=fonte(26),fill=(255,255,255))
        agora=datetime.datetime.now().strftime('%H:%M:%S')
        dr.text((24,330),'Relógio: '+agora,font=fonte(28),fill=(255,183,3))
        img.save('/tmp/tela-muse-principal.png')
        subprocess.run(['curl','-sS','-X','POST',base+'/storage/v1/object/equipe/tela-muse-principal.png',
          '-H','apikey: '+anon,'-H','Authorization: Bearer '+anon,'-H','Content-Type: image/png',
          '-H','x-upsert: true','--data-binary','@/tmp/tela-muse-principal.png'],
          capture_output=True,timeout=15)
    except Exception:
        pass
    time.sleep(2)
