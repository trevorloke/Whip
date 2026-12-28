#!/usr/bin/env python3
"""Photographs of invented people, made on this machine by an open model. No key, no provider.

  localgen.py check  [--files]                       the recipe names .safetensors weights with hashes (and the files match)
  localgen.py fetch  [--model portrait]              the one download: checkpoint, configs and VAE, each checked by sha256
  localgen.py tokens [--write]                       count every prompt with the model's own tokenizer (limit in the prompt file)
  localgen.py run --set NAME --out DIR               generate a set of prompts.local.json into DIR (PNG files and run.json)
        [--only id,id] [--steps N] [--guidance G] [--model portrait] [--tag TAG] [--resume]
                                                     run.json is rewritten after every picture; --resume carries a stopped job on
  localgen.py sheet --run DIR --out SHEET.jpg        a contact sheet of a run, each picture under its id
        [--fileprint] [--eyes X,Y] [--head H] [--soften PX] [--grain AMOUNT] [--cols N] [--beside STANDARD.jpg]

Rules this script enforces rather than remembers:
- Weights are read from .safetensors files only. torch.load is replaced by a function that refuses, any path that does
  not end in .safetensors is refused, and every file is checked against the sha256 in localgen.json before it is read.
- Nothing reaches the network except "fetch", which asks for the exact files localgen.json names, with a generic
  User-Agent. Every other command runs with HF_HUB_OFFLINE=1.
- "run" holds the machine's render lock (it re-starts itself through with-render-lock unless it is already under it).
- Prompts come only from tools/art/prompts.local.json: fixed strings, counted against the tokenizer's limit before a
  single step is run. Nothing typed by a player and no name of any real person is ever in that file
  (tests/art/localgen.test.js).
- Seeds are fixed in the prompt file and written to run.json with the prompt's hash and the checkpoint's sha256, which
  are the fields a generated picture's credit record must carry.

Python: the environment at /home/user/realism-work/proto/localgen/.venv (torch CPU, diffusers, transformers, pillow).
"""
import argparse, hashlib, json, os, resource, sys, time, urllib.request

sys.dont_write_bytecode = True     # no __pycache__ beside the tools

HERE = os.path.dirname(os.path.abspath(__file__))
RECIPE_PATH = os.path.join(HERE, 'localgen.json')
PROMPTS_PATH = os.path.join(HERE, 'prompts.local.json')
UA = 'Mozilla/5.0 (compatible; asset-research/1.0)'
RENDER_LOCK = '/home/user/realism-work/bin/with-render-lock'


def die(msg):
    print('localgen: ' + msg, file=sys.stderr)
    sys.exit(2)


def recipe():
    # LOCALGEN_RECIPE names another recipe file for a trial of a model that is not (yet) the committed choice
    with open(os.environ.get('LOCALGEN_RECIPE') or RECIPE_PATH, encoding='utf8') as f:
        return json.load(f)


def prompts():
    with open(PROMPTS_PATH, encoding='utf8') as f:
        return json.load(f)


def store(rec):
    return os.environ.get(rec['store']['env']) or rec['store']['default']


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 22), b''):
            h.update(block)
    return h.hexdigest()


def prompt_hash(positive, negative):
    """The hash a credit record carries: sha256 of the positive line, a newline and the negative line."""
    return hashlib.sha256((positive + '\n' + negative).encode('utf8')).hexdigest()


def weight_path(rec, part):
    """The absolute path of a weight file, refused unless it is a .safetensors file."""
    path = os.path.join(store(rec), part['dir'], part['file'])
    if not path.endswith('.safetensors'):
        die('refused: %s is not a .safetensors file (pickle formats are never loaded)' % path)
    if '..' in (part['dir'] + '/' + part['file']).split('/'):
        die('refused: %s leaves the store' % path)
    return path


def weight_file(rec, part):
    """The same, and the file must be there with the recorded sha256."""
    path = weight_path(rec, part)
    if not os.path.isfile(path):
        die('missing: %s (run: localgen.py fetch)' % path)
    got = sha256_of(path)
    if got != part['sha256']:
        die('refused: %s has sha256 %s, the recipe says %s' % (path, got, part['sha256']))
    return path


def cmd_check(args):
    """The recipe without the model: every weight is a .safetensors name with a sha256; with --files, the files in
    the store match. Needs nothing but Python, so the tests can run it."""
    rec = recipe()
    for name, model in rec['models'].items():
        for part in [model['checkpoint']] + ([model['vae']] if model.get('vae') else []):
            path = weight_path(rec, part)
            if len(part.get('sha256', '')) != 64:
                die('refused: %s has no sha256 in the recipe' % part['file'])
            if args.files:
                weight_file(rec, part)
            print('ok', name, os.path.basename(path), part['sha256'][:12], '(file checked)' if args.files else '')


# ---- fetch -------------------------------------------------------------------------------------------------------

def download(url, dest):
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + '.part'
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=120) as r, open(tmp, 'wb') as f:
        while True:
            block = r.read(1 << 22)
            if not block:
                break
            f.write(block)
    os.replace(tmp, dest)


def cmd_fetch(args):
    rec = recipe()
    model = rec['models'][args.model]
    root = store(rec)
    jobs = []
    for part in [model['checkpoint']] + ([model['vae']] if model.get('vae') else []):
        base = 'https://huggingface.co/%s/resolve/%s/' % (part['repo'], part['revision'])
        jobs.append((base + part['file'], weight_path(rec, part), part['sha256']))
        for name in part.get('config_files', []):
            jobs.append((base + name, os.path.join(root, part['dir'], name), None))
    cfg = model['config']
    base = 'https://huggingface.co/%s/resolve/%s/' % (cfg['repo'], cfg['revision'])
    for name in cfg['files']:
        if not (name.endswith('.json') or name.endswith('.txt')):
            die('refused: a config file must be .json or .txt, not ' + name)
        jobs.append((base + name, os.path.join(root, cfg['dir'], name), None))
    for url, dest, want in jobs:
        if os.path.isfile(dest):
            print('have ', dest)
        else:
            print('fetch', url)
            download(url, dest)
        if want:
            got = sha256_of(dest)
            if got != want:
                die('sha256 of %s is %s, the recipe says %s: delete it and look again at the source' % (dest, got, want))
            print('  sha256 ok', got)


# ---- the model ---------------------------------------------------------------------------------------------------

def offline_env(rec):
    os.environ['HF_HOME'] = rec['hf_home']
    os.environ['HF_HUB_OFFLINE'] = '1'
    os.environ['TRANSFORMERS_OFFLINE'] = '1'
    os.environ['HF_HUB_DISABLE_TELEMETRY'] = '1'


def refuse_pickle():
    import torch

    def no_pickle(*a, **k):
        raise RuntimeError('localgen: torch.load refused; weights are read from .safetensors files only')
    torch.load = no_pickle
    return torch


def tokenizer_for(rec, model):
    from transformers import CLIPTokenizer
    return CLIPTokenizer.from_pretrained(os.path.join(store(rec), model['config']['dir'], 'tokenizer'), local_files_only=True)


def count_tokens(tok, text):
    """Tokens the text encoder sees, without the start and end marks."""
    return len(tok(text, truncation=False, add_special_tokens=False).input_ids)


def load_pipeline(rec, model):
    torch = refuse_pickle()
    from diffusers import AutoencoderKL, DPMSolverMultistepScheduler
    torch.set_num_threads(int(rec.get('threads', 4)))
    ckpt = weight_file(rec, model['checkpoint'])
    cfg = os.path.join(store(rec), model['config']['dir'])
    kw = dict(config=cfg, torch_dtype=torch.float32, local_files_only=True, use_safetensors=True)
    if model.get('vae'):
        weight_file(rec, model['vae'])
        kw['vae'] = AutoencoderKL.from_pretrained(os.path.join(store(rec), model['vae']['dir']), use_safetensors=True,
                                                  local_files_only=True, torch_dtype=torch.float32)
    if model['family'] == 'sd15':
        from diffusers import StableDiffusionPipeline
        pipe = StableDiffusionPipeline.from_single_file(ckpt, safety_checker=None, feature_extractor=None, **kw)
    elif model['family'] == 'sdxl':
        # The wide family in 32 bits would not fit beside the test suites, so its weights are held in 16 bits;
        # its VAE overflows in 16 bits, so that one part stays in 32 and decodes in tiles (see decode_wide).
        from diffusers import StableDiffusionXLPipeline
        kw['torch_dtype'] = torch.bfloat16
        pipe = StableDiffusionXLPipeline.from_single_file(ckpt, **kw)
        pipe.vae.to(torch.float32)
        pipe.vae.enable_tiling()
    else:
        die('unknown family ' + model['family'])
    pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, use_karras_sigmas=True,
                                                             algorithm_type='dpmsolver++')
    pipe.set_progress_bar_config(disable=True)
    return torch, pipe, model['checkpoint']['sha256']


def decode_wide(torch, pipe, latents):
    with torch.no_grad():
        image = pipe.vae.decode(latents.to(torch.float32) / pipe.vae.config.scaling_factor, return_dict=False)[0]
    return pipe.image_processor.postprocess(image, output_type='pil')[0]


# ---- tokens ------------------------------------------------------------------------------------------------------

def each_prompt(pr):
    for set_name, items in pr['sets'].items():
        for it in items:
            yield set_name, it


def cmd_tokens(args):
    rec = recipe()
    offline_env(rec)
    pr = prompts()
    tok = tokenizer_for(rec, rec['models'][args.model])
    limit = pr['token_limit']
    bad = 0
    for name, text in pr['negative'].items():
        n = count_tokens(tok, text)
        if n != pr['negative_tokens'].get(name):
            if args.write:
                pr['negative_tokens'][name] = n
            else:
                bad += 1
                print('negative %s: recorded %s, counted %d' % (name, pr['negative_tokens'].get(name), n))
        if n > limit:
            bad += 1
            print('negative %s: %d tokens, over %d' % (name, n, limit))
    for set_name, it in each_prompt(pr):
        n = count_tokens(tok, it['prompt'])
        if n > limit:
            bad += 1
            print('%s/%s: %d tokens, over %d' % (set_name, it['id'], n, limit))
        if it.get('tokens') != n:
            if args.write:
                it['tokens'] = n
            else:
                bad += 1
                print('%s/%s: recorded %s, counted %d' % (set_name, it['id'], it.get('tokens'), n))
    if args.write:
        with open(PROMPTS_PATH, 'w', encoding='utf8') as f:
            json.dump(pr, f, indent=1, ensure_ascii=False)
            f.write('\n')
    print('prompts counted:', sum(1 for _ in each_prompt(pr)), 'limit', limit, 'problems', bad)
    sys.exit(1 if bad else 0)


# ---- run ---------------------------------------------------------------------------------------------------------

def under_render_lock():
    """True when an ancestor process is the render lock's flock."""
    pid = os.getppid()
    for _ in range(12):
        try:
            with open('/proc/%d/cmdline' % pid, 'rb') as f:
                cmd = f.read().replace(b'\0', b' ').decode('utf8', 'replace')
            with open('/proc/%d/stat' % pid) as f:
                ppid = int(f.read().rsplit(')', 1)[1].split()[1])
        except (OSError, ValueError, IndexError):
            return False
        if 'flock' in cmd and 'render.lock' in cmd:
            return True
        if ppid <= 1:
            return False
        pid = ppid
    return False


def rss_anon_mb():
    try:
        with open('/proc/self/status') as f:
            for line in f:
                if line.startswith('RssAnon:'):
                    return round(int(line.split()[1]) / 1024)
    except OSError:
        pass
    return None


class MemoryWatch:
    """Samples the memory the system cannot take back (RssAnon) once a second and keeps the highest value.
    The process's peak (ru_maxrss) also counts the checkpoint file's mapped pages, which the system can reclaim."""
    def __init__(self):
        import threading
        self.peak = rss_anon_mb() or 0
        self._stop = threading.Event()
        self._t = threading.Thread(target=self._loop, daemon=True)
        self._t.start()

    def _loop(self):
        while not self._stop.wait(1.0):
            self.peak = max(self.peak, rss_anon_mb() or 0)

    def stop(self):
        self._stop.set()
        self.peak = max(self.peak, rss_anon_mb() or 0)
        return self.peak


def cmd_run(args):
    if os.path.exists(RENDER_LOCK) and not under_render_lock():
        os.execv(RENDER_LOCK, [RENDER_LOCK, sys.executable, os.path.abspath(__file__)] + sys.argv[1:])
    rec = recipe()
    offline_env(rec)
    pr = prompts()
    model = rec['models'][args.model]
    st = dict(model['settings'])
    if args.steps:
        st['steps'] = args.steps
    if args.guidance:
        st['guidance'] = args.guidance
    if args.set not in pr['sets']:
        die('no set %s in prompts.local.json' % args.set)
    items = pr['sets'][args.set]
    if args.only:
        want = set(args.only.split(','))
        items = [it for it in items if it['id'] in want]
    tok = tokenizer_for(rec, model)
    limit = pr['token_limit']
    for it in items:
        neg = pr['negative'][it['negative']]
        for label, text in (('prompt', it['prompt']), ('negative', neg)):
            n = count_tokens(tok, text)
            if n > limit:
                die('%s: the %s is %d tokens, over %d; the model would drop the end silently' % (it['id'], label, n, limit))
    os.makedirs(args.out, exist_ok=True)
    watch = MemoryWatch()
    t0 = time.time()
    torch, pipe, ckpt_sha = load_pipeline(rec, model)
    load_s = round(time.time() - t0, 1)
    print('loaded in %.1f s; %d pictures, %d steps, guidance %s, %dx%d, %s' % (
        load_s, len(items), st['steps'], st['guidance'], st['width'], st['height'], st['dtype']), flush=True)
    done = []
    run_path = os.path.join(args.out, 'run.json')

    def write_run():
        # written after every picture, so a long queued job that is stopped keeps the record of what it made
        secs = [d['seconds'] for d in done if d.get('seconds')]
        run = {
            'v': 1, 'set': args.set, 'tag': args.tag, 'model': args.model, 'checkpoint': model['checkpoint']['file'],
            'checkpoint_sha256': ckpt_sha, 'model_licence': model['checkpoint']['licence'],
            'settings': st, 'load_seconds': load_s,
            'mean_seconds': round(sum(secs) / len(secs), 1) if secs else None,
            'fastest_seconds': min(secs) if secs else None,
            'peak_memory_mb': round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024),
            'peak_anonymous_memory_mb': max(watch.peak, rss_anon_mb() or 0), 'threads': int(rec.get('threads', 4)),
            'made': time.strftime('%Y-%m-%d', time.gmtime()), 'pictures': done,
        }
        with open(run_path + '.part', 'w', encoding='utf8') as f:
            json.dump(run, f, indent=1)
            f.write('\n')
        os.replace(run_path + '.part', run_path)
        return run

    earlier = {}
    if args.resume and os.path.exists(run_path):
        # a stopped job carries on: a picture is kept only when the same checkpoint, settings, prompt and seed made it
        with open(run_path, encoding='utf8') as f:
            old = json.load(f)
        if old.get('set') == args.set and old.get('checkpoint_sha256') == ckpt_sha and old.get('settings') == st:
            earlier = {d['id']: d for d in old.get('pictures', [])}
    for it in items:
        neg = pr['negative'][it['negative']]
        seed = int(it['seed'])
        was = earlier.get(it['id'])
        if was and was.get('seed') == seed and was.get('prompt_hash') == prompt_hash(it['prompt'], neg) and os.path.exists(os.path.join(args.out, was['file'])):
            done.append(was)
            print(it['id'], 'kept from the earlier run', flush=True)
            continue
        gen = torch.Generator('cpu').manual_seed(seed)
        kw = dict(prompt=it['prompt'], negative_prompt=neg, num_inference_steps=st['steps'], guidance_scale=st['guidance'],
                  width=it.get('width', st['width']), height=it.get('height', st['height']), generator=gen)
        t1 = time.time()
        if model['family'] == 'sdxl':
            with torch.autocast('cpu', dtype=torch.bfloat16):
                latents = pipe(output_type='latent', **kw).images
            img = decode_wide(torch, pipe, latents)
        elif st['dtype'] == 'bfloat16':
            with torch.autocast('cpu', dtype=torch.bfloat16):
                img = pipe(**kw).images[0]
        else:
            img = pipe(**kw).images[0]
        secs = round(time.time() - t1, 1)
        name = '%s.png' % it['id']
        img.save(os.path.join(args.out, name))
        # load1 is the machine's load average: a render at low priority is slower while a test suite runs beside it
        done.append({'id': it['id'], 'file': name, 'seed': seed, 'seconds': secs, 'load1': round(os.getloadavg()[0], 1),
                     'prompt_hash': prompt_hash(it['prompt'], neg), 'tokens': count_tokens(tok, it['prompt'])})
        print(it['id'], secs, 's', flush=True)
        write_run()
    watch.stop()
    run = write_run()
    print('mean %.1f s a picture, peak memory %d MB (%s MB of it cannot be reclaimed)' % (
        run['mean_seconds'] or 0, run['peak_memory_mb'], run['peak_anonymous_memory_mb']))


# ---- sheet -------------------------------------------------------------------------------------------------------

def fileprint(im, size, eyes, head, soften, grain):
    """The file print exactly as tools/art/treat.py delivers it (crop with the eyes on the upper third, one grey
    channel, white border), toned warm here only so a sheet can sit beside the direction's standard sheet."""
    import numpy as np
    from PIL import Image
    sys.path.insert(0, HERE)
    import treat
    box = treat.portrait_box(im.width, im.height, eyes, head)
    g = treat.fileprint(im.crop(box), size=size, grain=grain, soften=soften)
    black = np.array([0x1c, 0x1a, 0x17]) / 255.0
    white = np.array([0xf0, 0xea, 0xdc]) / 255.0
    return Image.fromarray(((black + g[..., None] * (white - black)) * 255).round().astype(np.uint8))


def cmd_sheet(args):
    from PIL import Image, ImageDraw
    with open(os.path.join(args.run, 'run.json'), encoding='utf8') as f:
        run = json.load(f)
    pics = run['pictures']
    cols = args.cols or min(8, len(pics))
    rows = -(-len(pics) // cols)
    cw, ch, pad, label = 256, 320, 10, 16
    width = pad + cols * (cw + pad)
    top = 0
    beside = None
    if args.beside:     # the standard to judge against (the real file prints), laid across the top
        beside = Image.open(args.beside).convert('RGB')
        if beside.width > width:
            beside = beside.crop((0, 0, width, beside.height))
        top = beside.height + pad
    sheet = Image.new('RGB', (width, top + pad + rows * (ch + label + pad)), (0x24, 0x21, 0x1d))
    if beside:
        sheet.paste(beside, (0, 0))
    draw = ImageDraw.Draw(sheet)
    fp = recipe().get('fileprint', {})
    eyes = tuple(float(x) for x in (args.eyes or fp.get('eyes', '0.5,0.38')).split(','))
    for i, p in enumerate(pics):
        im = Image.open(os.path.join(args.run, p['file']))
        if args.fileprint:
            im = fileprint(im, (cw, ch), eyes, args.head or fp.get('head', 1.0),
                           args.soften if args.soften is not None else fp.get('soften', 0.45),
                           args.grain if args.grain is not None else fp.get('grain', 0.11))
        else:
            im = im.convert('RGB').resize((cw, ch), Image.LANCZOS)
        x, y = pad + (i % cols) * (cw + pad), top + pad + (i // cols) * (ch + label + pad)
        sheet.paste(im, (x, y))
        draw.text((x + 2, y + ch + 2), '%s  %ss' % (p['id'], p['seconds']), fill=(0xd8, 0xd2, 0xc4))
    sheet.save(args.out, quality=90)
    print('sheet', args.out, sheet.size)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    p = sub.add_parser('check'); p.add_argument('--files', action='store_true'); p.set_defaults(fn=cmd_check)
    p = sub.add_parser('fetch'); p.add_argument('--model', default='portrait'); p.set_defaults(fn=cmd_fetch)
    p = sub.add_parser('tokens'); p.add_argument('--model', default='portrait'); p.add_argument('--write', action='store_true')
    p.set_defaults(fn=cmd_tokens)
    p = sub.add_parser('run'); p.add_argument('--set', required=True); p.add_argument('--out', required=True)
    p.add_argument('--only'); p.add_argument('--steps', type=int); p.add_argument('--guidance', type=float)
    p.add_argument('--model', default='portrait'); p.add_argument('--tag', default='')
    p.add_argument('--resume', action='store_true', help='keep the pictures an earlier, stopped run of this set already made in --out')
    p.set_defaults(fn=cmd_run)
    p = sub.add_parser('sheet'); p.add_argument('--run', required=True); p.add_argument('--out', required=True)
    p.add_argument('--fileprint', action='store_true'); p.add_argument('--cols', type=int)
    p.add_argument('--eyes'); p.add_argument('--head', type=float); p.add_argument('--beside')
    p.add_argument('--soften', type=float); p.add_argument('--grain', type=float)
    p.set_defaults(fn=cmd_sheet)
    args = ap.parse_args()
    args.fn(args)


if __name__ == '__main__':
    main()
