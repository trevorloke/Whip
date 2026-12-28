#!/usr/bin/env python3
"""A machine's opinion of finished effects, for a build machine that cannot hear.

    ears.py MODELS_DIR OUT.json FILE.mp3 [FILE.mp3 ...]

MODELS_DIR/ast is MIT/ast-finetuned-audioset-10-10-0.4593 (what does it take the sound for?) and MODELS_DIR/whisper is
openai/whisper-small.en (does it make out words?), both downloaded beforehand; nothing is fetched. OUT.json goes to build.py
--ears. A tag that is right proves little and one that is wrong is a reason to listen. The recogniser always answers something:
a short stock phrase ("Thank you.", "you") at a low mean log probability is what it says to noise."""
import sys, os, json, re, subprocess
import numpy as np, torch
from transformers import ASTFeatureExtractor, ASTForAudioClassification, WhisperProcessor, WhisperForConditionalGeneration
torch.set_num_threads(int(os.environ.get('EARS_THREADS', 1)))

def load(p):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], capture_output=True, check=True).stdout, dtype='<f4')
    return np.clip(x * 0.08 / (np.sqrt((x ** 2).mean()) + 1e-9), -1, 1)

def main(models, out, files):
    kw = dict(local_files_only=True); a, w = os.path.join(models, 'ast'), os.path.join(models, 'whisper')
    fa, ma = ASTFeatureExtractor.from_pretrained(a, **kw), ASTForAudioClassification.from_pretrained(a, **kw).eval()
    fw, mw = WhisperProcessor.from_pretrained(w, **kw), WhisperForConditionalGeneration.from_pretrained(w, **kw).eval(); got = json.load(open(out)) if os.path.exists(out) else {}   # goes on where it stopped: delete OUT.json for a file that has changed
    for f in files:
        name = os.path.basename(f)[:-4]
        if name in got: continue
        x = load(f)
        with torch.no_grad():
            p = torch.sigmoid(ma(**fa(x[:160000], sampling_rate=16000, return_tensors='pt')).logits)[0]; t = p.topk(4)
            words = []
            for i in range(0, max(1, len(x) - 16000), 25 * 16000):
                g = mw.generate(fw(x[i:i + 25 * 16000], sampling_rate=16000, return_tensors='pt').input_features, max_new_tokens=60, return_dict_in_generate=True, output_scores=True, num_beams=1, do_sample=False)
                s = mw.compute_transition_scores(g.sequences, g.scores, normalize_logits=True)[0]
                said = re.sub(r'(.)\1{5,}', r'\1\1\1', fw.batch_decode(g.sequences, skip_special_tokens=True)[0].strip())
                words.append([said, round(float(s.mean()), 2)])
        got[name] = dict(tags=[[ma.config.id2label[int(i)], round(float(v), 2)] for v, i in zip(*t)], words=words)
        print(name, got[name], flush=True); json.dump(got, open(out, 'w'), indent=1)

if __name__ == '__main__': main(sys.argv[1], sys.argv[2], sys.argv[3:])
