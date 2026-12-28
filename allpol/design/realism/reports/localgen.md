# Generated photographs without a key: an open model run on this machine

Written by the lead engineer on 28 December, after the six research reports. It changes one premise of the plan:
image generation does NOT need a provider key. Portraits of invented people can be made here, today, at no cost.

## What was tested

- Hugging Face is reachable from this machine. These models answered as public and ungated:
  `SG161222/Realistic_Vision_V6.0_B1_noVAE` and `..._V5.1_noVAE` (Stable Diffusion 1.5 family, licence creativeml-openrail-m),
  `stabilityai/sd-vae-ft-mse` (MIT), `SG161222/RealVisXL_V5.0`, `stabilityai/stable-diffusion-xl-base-1.0` and
  `ByteDance/SDXL-Lightning` (openrail++), `segmind/SSD-1B` and `segmind/Segmind-Vega` (Apache 2.0),
  `latent-consistency/lcm-lora-sdv1-5` (openrail++). These licences leave the pictures free to use, with use-based restrictions only.
- A private Python 3.12 environment with torch 2.16 (CPU) and diffusers 0.43 is installed at
  `/home/user/realism-work/proto/localgen/.venv` (1.2 GB). Model files are cached in `/home/user/realism-work/proto/localgen/hf` (4 GB).
- Script: `/home/user/realism-work/proto/localgen/scripts/test_sd15.py`. Run with
  `HF_HOME=/home/user/realism-work/proto/localgen/hf HF_HUB_OFFLINE=1 .venv/bin/python scripts/test_sd15.py out <model> <steps> f32|bf16`.
- Four portraits of invented people, 512 x 640, 24 steps, DPM++ 2M Karras, guidance 5.5, 32-bit floats:
  126.9 s, 144.3 s, 128.8 s and 119.1 s each on the four processors (about 5.3 s a step), about 5.2 GB of memory.
- Result, looked at: `/home/user/realism-work/proto/localgen/out/sd15_sheet.jpg` (and the four PNGs beside it).
  All four read as real black-and-white studio photographs. The older man and the man with the moustache are convincing
  1979 official portraits as they stand.

## What is weak, and how to fix it

- **Age and sex are not followed reliably.** "A 52 year old man with sideburns and heavy glasses" came out as a young person with
  long hair. The model leans young. Put the age words first and say them twice in plain terms ("middle-aged man in his fifties,
  greying hair, lined face"), put "young, youthful, teenager, long hair" in the negative prompt for older men, raise guidance to
  about 7, and keep the prompt under 77 tokens (the end of a long prompt is cut off silently). Then look at every picture and
  throw out the ones that miss.
- **Stray props.** "Blouse with a bow" put a bow in the hair. Name clothing plainly, one item at a time.
- **Speed.** Two minutes a picture is slow for a library of 150 to 300 with rejects. The processors here have AVX-512, BF16 and AMX,
  so `torch.autocast("cpu", dtype=torch.bfloat16)` is much faster. MEASURED: the same four portraits took 42.0, 38.7, 35.2 and 34.8 s each (about 1.5 s a step), 3.3 times faster than 32-bit; sheet at `/home/user/realism-work/proto/localgen/out/sd15_sheet_bf16.jpg`. Use bfloat16.
  Fewer steps (14 to 16 with DPM++), or the LCM LoRA at 6 to 8 steps, cut it again. Measure before choosing.
- **Bigger pictures.** The 1.5 family is at its best near 512 px, which suits file prints (shown at 96 to 320 px) and baked newspaper
  halftones (about 220 px wide). For wide plates try an SDXL-family model in bfloat16 (the UNet is about 5 GB in 16-bit, 10 GB in
  32-bit: 32-bit will not fit beside the test suites in 15 GB). Real buildings are never generated: a real building is a real photograph.

## Rules that bind every generated picture (unchanged)

- It never depicts or resembles a real person. No name of any real person, living or dead, goes into a prompt, and the negative prompt
  carries "celebrity, famous person". A person looks at every picture; anything that recalls a known public figure is deleted.
- A generated face is never given to a real person in the game.
- No lettering, no logos, no flags with text. Player-typed text never reaches a prompt: prompts are fixed strings in the repository.
- Load weights from `.safetensors` files only (`use_safetensors=True`). My first test loaded a pickle `.bin` for the UNet because that
  repository's UNet folder has no safetensors file; do not repeat that: pick a repository that ships safetensors for every part, or
  load a single-file `.safetensors` checkpoint with `from_single_file`.
- Hugging Face warned that this shared address is near its anonymous download allowance. Download each model once, keep it in the
  cache folder above, and work offline (`HF_HUB_OFFLINE=1`) afterwards.
- Heavy runs go through `/home/user/realism-work/bin/with-render-lock` so only one render or generation job runs at a time, at low priority.
- The model, its licence and "generated on our own machine, depicts no real person" are recorded in the credits like any other source.
- If the owner later saves a provider key, the same prompt list can be re-run there for better pictures; nothing else changes.

## What this means for the plan

- The portrait library for invented people and for the player can be built now. It no longer waits for a key.
- Generic newspaper pictures and ordinary places that are not real buildings can be tried the same way and kept only if they convince.
- Real people are unchanged: never generated. Genuine archive photographs remain a separate layer, off unless the owner says yes.
