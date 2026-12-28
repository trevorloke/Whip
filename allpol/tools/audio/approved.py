#!/usr/bin/python3.12
"""Writes the records of the twelve pieces the owner chose by ear on 28 December 2026: assets/audio/items/<id>.json.
Usage: approved.py            (then build_index.py, then node tools/credits/build.mjs)

The files are the ones the owner heard, byte for byte. Nothing here encodes, trims or levels anything: the script refuses
a file whose sha256 is not the one written below, measures it, and records who made it, where it came from, under what
licence and what had been changed before the owner heard it. The tonal gates of analyse.py are not applied to them (a
person said yes); the figures are kept because the tests check that each file still decodes, does not clip and is as loud
as it was. The pieces made on this build keep their scores and instrument code in tools/audio/approved/."""
import sys, os, json, hashlib
sys.dont_write_bytecode = True
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
import analyse
audio = os.path.normpath(os.path.join(here, '..', '..', 'assets', 'audio'))
OURS = 'original to the project'
CC = {'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC BY-SA 2.5': 'https://creativecommons.org/licenses/by-sa/2.5/',
      'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/', 'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/'}

def musescore(*parts): return dict(name='MuseScore General (MuseScore_General_Full.sf2, v0.2.1)', author='S. Christian Collins, Michael Cowgill, Frank Wen and others',
    source='Debian package musescore-general-soundfont-lossless 0.2.1-1', licence='MIT',
    licence_note='MIT; its ensemble strings are from Versilian Studios Chamber Orchestra 2 Community Edition (CC0) and some parts are public domain, as its own notes say',
    file='MuseScore_General_Full.sf2', bytes=489519900, sha256='59287cbb0f424ec76d1bc269eee40dfe0b02252588d72eb016b5d2382e710a8f', used_for=list(parts))
def salamander(*parts): return dict(name='Salamander Grand Piano V3+20200602 (SF2 by FreePats)', author='Alexander Holm',
    source='https://freepats.zenvoid.org/Piano/SalamanderGrandPiano/SalamanderGrandPiano-SF2-V3+20200602.tar.xz', licence='CC BY',
    licence_note='Creative Commons Attribution 3.0 (http://creativecommons.org/licenses/by/3.0/)',
    file='SalamanderGrandPiano-V3+20200602.sf2', bytes=1266462334, sha256='712d0e681efbe5203a8014e9b3e84168f1908c82f2f6fb13bd2c77d6d72c70b7', used_for=list(parts))
def nylon(*parts): return dict(name='Spanish Classical Guitar (SF2, 2019-06-18)', author='FreePats project; recorded by roberto (zenvoid.org)',
    source='https://freepats.zenvoid.org/Guitar/acoustic-guitar.html', licence='CC0', licence_note='Creative Commons CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/)',
    file='SpanishClassicalGuitar-20190618.sf2', bytes=19822546, sha256='0d4c08ea8c1c8924b3829084b0c8778f6d6b906f331e44fde51bc159f76b03b9', used_for=list(parts))

def written(score, how, samples, year='2026', **more):
    return dict(author='Composed for the project', source=score, score=score, licence=OURS, licence_of_our_file=OURS, year=year, how='Composed for the project. ' + how,
                samples=samples, changes='none: rendered from our own score with the sample sets listed under samples', **more)
def recording(name, author, year, source, file, sha, lic, cut, words, credit, composition, **more):
    cls = lic.rsplit(' ', 1)[0]; share = cls == 'CC BY-SA'
    path = 'assets/audio/music/' + name + '.mp3'
    return dict(author=author, year=year, source=source, source_file=file, source_sha256=sha, licence=cls, licence_name=lic, licence_url=CC[lic], licence_of_our_file=lic, how='recorded',
                licence_words=words, credit_line=credit, composition=composition, **({'share_alike_notice': f'Our cut of this recording is offered under {lic}, the licence of the recording. The file is {path}.'} if share else {}),
                changes=f'{cut} One level change; nothing else was altered. ' + (f'Our cut is offered under {lic}, the licence of the recording: the file is {path}.' if share else f'The credit in the form its maker asks for: {credit}'), **more)

SA = '"You are free to: Share ... for any purpose, even commercially. Adapt ... for any purpose, even commercially", with attribution and ShareAlike. '
ROCK = 'Every instrument but the drums is computed by code written for the piece (plucked strings, valve amplifier, organ and rotating speaker); the drum hits are single samples.'
DEMI = 'Demi-sel (Florent Coubard, violin; Brice Giraudet, viola; Gauthier Ansquer, guitar)'
DEMI_WORDS = SA + 'Read in the licence field of the page the group\'s violinist uploaded: http://creativecommons.org/licenses/by-sa/4.0/'

PIECES = {
 'late-sitting': ('Late Sitting', '1A', 'c45940458b9ef33b19ab2bb74eb9d422f8dea9667abc6133ae83fe8e095988ab', written('tools/audio/approved/jazz/scores/late_sitting.py',
   'Fast swing for a small group; the score is data and every solo is written; sampled vibraphone, piano, upright bass and drums in a synthesised club room.', [musescore('vibraphone', 'upright bass', 'drum kit'), salamander('piano')])),
 'backbench-boogaloo': ('Backbench Boogaloo', '1B', 'ab9b216aeb7f48b2b41196d610c55cde110d8a8de81f24895374c5deecc9ff85', written('tools/audio/approved/jazz/scores/backbench_boogaloo.py',
   'Soul-jazz with a backbeat; the electric piano is computed, the organ, guitar, bass, drums and congas are sampled.', [musescore('organ', 'guitar', 'electric bass', 'drum kit', 'congas', 'tambourine')])),
 'keep-on-burning': ('Keep On Burning', '1E', 'f275cf22f0aca890205f2f89b663ff7876adca160cffea0877b582a8ead27deb', recording('keep-on-burning',
   'LowDown Brass Band', '2020', 'https://www.jamendo.com/track/1847159', 'https://archive.org/download/jamendo-290159/01-1847159-LowDown%20Brass%20Band-KEEP%20ON%20BURNING%20INSTRUMENTAL%2020201015.mp3',
   '5877d7224b5b4942184ff40e72dfe42b99e22385d4300206946e11b6aa0e0372', 'CC BY-SA 3.0', 'Cut to the first minute and a half and faded out.',
   SA + 'Read on 28 December 2026 in a browser on the band\'s own release page at Jamendo: the page shows the marks cc-by and cc-sa, and the track\'s data on it says "licenseCC":["by","sa"], "licenseCCUrl":"http://creativecommons.org/licenses/by-sa/3.0", "credits":"Written, performed, and produced by LowDown Brass Band". The copy at the Internet Archive, from which the file was taken, says the same in its License.txt.',
   'LowDown Brass Band, "Keep On Burning (Instrumental)", CC BY-SA 3.0, https://www.jamendo.com/track/1847159', 'the band\'s own song')),
 'dapper-dan': ('Dapper Dan', '1F', 'd4f4240eb44b2d346a5d03ce0a03f604687b72d0da9dc1fe28cefc27af886eb7', recording('dapper-dan',
   'Shirazz (Melbourne); tune by Albert Von Tilzer, 1921', '2012', 'https://archive.org/details/Shirazz-EnjoyResponsibly-FullAlbum', 'https://archive.org/download/Shirazz-EnjoyResponsibly-FullAlbum/01.Shirazz-DapperDan.mp3',
   '7428b7dbce134364f6d7c85295af03934a5504fc88cc19fd9923a0cd4f19ecd4', 'CC BY-SA 3.0', 'Two rounds of the band\'s solos, cut from the middle and faded out.',
   SA + 'Read in the licence field of the archive page.', 'Shirazz, "Dapper Dan", from Enjoy Responsibly (2012), CC BY-SA 3.0, https://archive.org/details/Shirazz-EnjoyResponsibly-FullAlbum',
   'Albert Von Tilzer (died 1956), published 1921: in the public domain in Canada and the United States; it may be protected in Europe until the end of 2028')),
 'valse-soir-de-neige': ("Valse d'un soir de neige", '2B', '6dd654ae4033286f4cb4cb6aa016d63e7f87b40307bae4c58ab5659993c17ab9', written('tools/audio/approved/french/scores/valse.py',
   'A café waltz; the accordion is computed, the nylon-string guitar and the plucked bass are sampled.', [nylon('nylon-string guitar'), musescore('plucked double bass')])),
 'claire-fontaine': ('À la claire fontaine', '2E', '07f682f8c6877b8f855fd3043106675811135d51171507e5ee1705f1d1ba3574', recording('claire-fontaine', DEMI, '2018', 'https://archive.org/details/demi-sel-2018',
   'https://archive.org/download/demi-sel-2018/03_hanter-dro.wav', 'aa5f766b961aee1a7e9dec9d7fb3fc773d0b37d6662d89f57ea3013588f3a428', 'CC BY-SA 4.0', 'Three times through the tune, cut from where the trio enters and faded out.',
   DEMI_WORDS, 'Demi-sel, "La Devise" (2018), CC BY-SA 4.0, https://archive.org/details/demi-sel-2018', 'traditional; arranged by the group')),
 'allons-voir': ('Allons voir', '2F', 'f01b7e0f13449ac82ca5864ace1c43ee1a2a6db25fd542bec0e1987e67e294c2', recording('allons-voir', DEMI, '2018', 'https://archive.org/details/demi-sel-2018',
   'https://archive.org/download/demi-sel-2018/04_cercle.wav', 'c7fb0e29c63c288e76ec1296ce15cbfce397bae53c0be7a500995193a1e07fde', 'CC BY-SA 4.0', 'The first three times through, faded out.',
   DEMI_WORDS, 'Demi-sel, "La Devise" (2018), CC BY-SA 4.0, https://archive.org/details/demi-sel-2018', 'first part a seventeenth-century French melody; second part by Florent Coubard of the group')),
 'westbound': ('Westbound, Day Three', '3A', 'b3e78e99cd319e112a963423cc68aaaf26ceb7b051a00efca4c821488efc07e1', written('tools/audio/approved/rock/scores/westbound.py', 'Driving road rock. ' + ROCK, [musescore('drum hits')])),
 'arena-lights': ('Arena Lights', '3C', '2d5d5302dccdef546d2c355f4aa82e9dc2c8f95d2b836ca63ac21528e5da8d49', written('tools/audio/approved/rock/scores/arena_lights.py', 'A blues-rock shuffle. ' + ROCK, [musescore('drum hits')])),
 'prairie-highway': ('Prairie highway', '3D', '67357920791ed0d232561d6dabd16138a756a5138862785f0f57550a2ca1eb79', dict(
   author='Made by an open music model on our own machine; nobody played or wrote the notes', year='2026', source='ACE-Step 1.5, https://huggingface.co/ACE-Step/Ace-Step1.5', how='generated',
   licence='generated on our own machine', licence_of_our_file='generated on our own machine', model='ACE-Step 1.5 (turbo), by ACE Studio and StepFun', model_licence='MIT',
   model_revision='19671f406d603126926c1b7e2adc169acbcade22', checkpoint_sha256='3f6e0797fad420a39bd33979eb6e840e30989e34a3794e843d23b60ec6e422d7',
   prompt='Driving 1970s radio rock instrumental. Two overdriven electric guitars play a big open-chord riff and a melodic lead line, melodic electric bass, a solid live drum kit with a steady backbeat and tom fills, a touch of electric organ. Confident, wide-open highway feel under a prairie sky. Recorded to analog tape in a large studio room, warm, punchy and slightly saturated. Instrumental, no vocals.',
   seed=1979, reviewed_by=['The owner, who listened to it and said yes on 28 December 2026', 'The build\'s own check by measurement only: level, clicks, and a machine screen for voices'],
   made_with=[dict(name='ACE-Step 1.5 (an open music model)', author='ACE Studio and StepFun', source='https://huggingface.co/ACE-Step/Ace-Step1.5', licence='MIT', licence_note='MIT; its makers write that the music it makes may be used for commercial purposes', sha256='3f6e0797fad420a39bd33979eb6e840e30989e34a3794e843d23b60ec6e422d7')],
   disclosure='A shop or a publisher that asks about generated content must be told of this piece.',
   changes='Made whole by the model from a fixed description that names no artist; trimmed where it died away, the bass turned down 4 dB, and levelled')),
 'sundown': ('Sundown', '3E', 'd7767f4dbb9411656a4e35e0eba7ef92ae0c23e3000b4a4ba8d94913b3edacaa', recording('sundown', 'Josh Woodward', '2004', 'https://www.joshwoodward.com/song/Sundown',
   'https://www.joshwoodward.com/flac/NoVox/files/JoshWoodward-CS-NoVox-12-Sundown.flac', '285f269ef9fea228631b3268a0c11453ab2e9844d6be70ad849bba3e2a630532', 'CC BY 4.0', 'The first eighty seconds of the version he publishes without the voice, faded out.',
   'His FAQ: "all of my original music is licensed as Creative Commons 4.0 Attribution. That means you can use it in your projects with a single small requirement: you need to list me in the credits."',
   'Music - "Sundown" by Josh Woodward. Free download: https://www.joshwoodward.com/', 'his own song')),
 'hotcake-syrup': ('Hotcake Syrup', '3F', '6e5224eebb1cdbf90f310f3bb3e7479367720d1619de499295c79163b4ed6001', recording('hotcake-syrup', 'Derek K. Miller, Vancouver', '2005', 'https://archive.org/details/DerekKMillerPenmachineSessions',
   'https://archive.org/download/DerekKMillerPenmachineSessions/penmachinehotcake_syrup.mp3', 'a5cb3b71b3fd38e1dd9d76f2b79daee84d263970c302c4134b02ab0c43d34254', 'CC BY-SA 2.5', 'The first eighty seconds, faded out.',
   SA + 'Read in the licence field of the archive page, which the musician uploaded himself: http://creativecommons.org/licenses/by-sa/2.5/', 'Derek K. Miller, "Hotcake Syrup", from Penmachine Sessions (2005), CC BY-SA 2.5, https://archive.org/details/DerekKMillerPenmachineSessions', 'his own tune')),
}

def main():
    for pid, (title, label, sha, rec) in PIECES.items():
        path = os.path.join(audio, 'music', pid + '.mp3'); data = open(path, 'rb').read()
        if hashlib.sha256(data).hexdigest() != sha: sys.exit(f'{pid}: this is not the file the owner heard')
        m = analyse.analyse(path)
        out = dict(v=1, id=pid, kind='music', title=title, files=[f'music/{pid}.mp3'], bytes=len(data), sha256=sha, seconds=m['seconds'], loop=None, form='piece', gain_db=-2,
                   format=f"MP3, {m['sample_rate'] / 1000:g} kHz stereo",
                   measured=dict(integrated_lufs=m['integrated_lufs'], true_peak_dbtp=m['true_peak_dbtp'], loudness_range_lu=m['lra_lu'], longest_silence_s=m['longest_silence_s'], dc_offset=m['dc_offset'],
                                 clipped_samples=m['clipped_samples'], centroid_hz=m['centroid_hz'], presence_db=m['presence_db'], seam_step=m['seam_step']),
                   heard=dict(by='the owner', on='2026-12-28', label=label, note='Heard and approved by the owner on 28 December 2026 (design/realism/progress/listening.md). The file is the one they heard, byte for byte.'),
                   tool='tools/audio/approved.py', made='2026-12-28', **rec)
        if 'prompt' in out: out['prompt_hash'] = hashlib.sha256(out['prompt'].encode()).hexdigest()
        open(os.path.join(audio, 'items', pid + '.json'), 'w', encoding='utf-8').write(json.dumps(out, indent=1, ensure_ascii=False) + '\n')
        print(f"{pid}: {m['seconds']} s, {len(data)} bytes, {m['integrated_lufs']} LUFS, {m['true_peak_dbtp']} dBTP, silence {m['longest_silence_s']} s, clipped {m['clipped_samples']}")

if __name__ == '__main__': main()
