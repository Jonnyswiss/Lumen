# Gebets-Aufnahmen für Lumen erzeugen (wird nur von Hand gestartet, nicht beim Bauen der App).
# Chatterbox Multilingual (MIT, Resemble AI) spricht Satz für Satz; Whisper hört jeden Satz nach, bei Fehlern neu.
# Deutsch klingt nach Thorsten Müller (Thorsten-Voice, CC0, eigens für Sprachsynthese verschenkt).
# Aufruf: node build/gebete-ton-liste.js > /tmp/jobs.json && python build/gebete-ton.py /tmp/jobs.json
# Modelle: CHATTERBOX=Ordner mit ve.pt, t3_mtl23ls_v2.safetensors, s3gen.pt, … ; WHISPER=Ordner mit openai/whisper-small
# Bereits vorhandene Dateien werden übersprungen (Abbruch und Neustart möglich).
import os,subprocess,sys,re,json,difflib,unicodedata,torch,torchaudio as ta,numpy as np
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
from transformers import pipeline
torch.set_num_threads(4)
m=ChatterboxMultilingualTTS.from_local(os.environ.get("CHATTERBOX","/tmp/cbm"), device="cpu")
import copy
STD=copy.deepcopy(m.conds)
asr=pipeline('automatic-speech-recognition',model=os.environ.get('WHISPER','/tmp/wb'),device='cpu')
WL={'de':'german','fr':'french','it':'italian','en':'english'}
def norm(s):
  s=unicodedata.normalize('NFKD',s.lower()).replace('ß','ss'); s=''.join(c for c in s if c.isalnum() or c==' ')
  return re.sub(r'\s+',' ',s).strip()
def saetze(t): return [x.strip() for x in re.findall(r'[^.!?;]+(?:[.!?;]+|$)(?:\s*…)?',t.replace(': ',', ')) if x.strip()]
def teile(t):
  # lange Sätze an Kommas teilen (Chatterbox wird bei langen Sätzen unsicher)
  out=[]
  for s in saetze(t):
    if len(s)<=150: out.append(s); continue
    cur=''
    for p in re.split(r'(?<=[,;])\s+',s):
      if cur and len(cur)+len(p)>120: out.append(cur); cur=p
      else: cur=(cur+' '+p).strip()
    if cur: out.append(cur)
  return out
def eine(text,lang,ref,exa):
  best=None
  for v in range(int(os.environ.get('VERSUCHE','3'))):
    torch.manual_seed(int(os.environ.get('SAAT','1000'))+v)
    w=m.generate(text,language_id=lang,audio_prompt_path=None,exaggeration=exa,cfg_weight=0.5,temperature=0.7)
    a=w.squeeze(0).numpy()
    if len(a)/m.sr>25: h=''
    else: h=asr({'raw':a,'sampling_rate':m.sr},generate_kwargs={'language':WL[lang],'task':'transcribe'})['text']
    r=difflib.SequenceMatcher(None,norm(text),norm(h)).ratio()
    dur=len(a)/m.sr; zu_lang=dur>len(text)*0.12+2.5 or len(norm(h))>len(norm(text))*1.25+4
    sc=r-(0.3 if zu_lang else 0)
    if best is None or sc>best[0]: best=(sc,w,h)
    if r>=0.9 and not zu_lang: break
  return best
def trimmen(w):
  a=w.squeeze(0); thr=0.01; idx=(a.abs()>thr).nonzero()
  if len(idx)==0: return w
  s=max(0,int(idx[0])-int(0.05*m.sr)); e=min(len(a),int(idx[-1])+int(0.12*m.sr)); return a[s:e].unsqueeze(0)
def erzeuge(text,lang,ref,ziel,exa=0.4,pause=0.45):
  stuecke=[]; log=[]
  for t in teile(text):
    sc,w,h=eine(t,lang,ref,exa); stuecke+=[trimmen(w),torch.zeros(1,int(m.sr*(0.28 if t.endswith(',') else pause)))]; log.append((round(sc,2),t,h))
  os.makedirs(os.path.dirname(ziel) or '.',exist_ok=True)
  tmp=ziel+'.wav'; ta.save(tmp,torch.cat(stuecke[:-1],1),m.sr)
  subprocess.run(['ffmpeg','-y','-loglevel','error','-i',tmp,'-ac','1','-ar','24000','-b:a','64k',ziel],check=True); os.remove(tmp); return log
if __name__=='__main__':
  jobs=json.load(open(sys.argv[1]))
  aktiv=None
  for j in jobs:
    if os.path.exists(j['ziel']): continue
    if j.get('ref')!=aktiv:
      if j.get('ref'): m.prepare_conditionals(j['ref'],exaggeration=j.get('exa',0.4))
      else: m.conds=copy.deepcopy(STD)
      aktiv=j.get('ref')
    lg=erzeuge(j['text'],j['lang'],j.get('ref'),j['ziel'],j.get('exa',0.4))
    print(json.dumps({'ziel':j['ziel'],'log':lg},ensure_ascii=False),flush=True)
