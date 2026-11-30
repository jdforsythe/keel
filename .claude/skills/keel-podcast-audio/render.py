"""Render a two-voice podcast script to MP3 with Kokoro (open-source TTS, runs locally).

usage:
  python3 -I render.py SCRIPT.md OUTDIR [--speed 1.6] [--workers 2] [--sections 0 3 5]
                       [--voices af_heart am_michael] [--turn-gap 0.15] [--para-gap 0.3]
                       [--lead-gap 0.3] [--no-join] [--models DIR]

Script format: `## ` headings split sections; a line `SPEAKER: text` (or `**SPEAKER:** text`)
starts a turn; any other non-blank line before the next turn continues the last speaker.
Lines before the first `## ` heading (title, covers-from/to, description) are not read.
The first speaker seen gets the first voice, the second gets the second.

Prints `DONE <index> <path> audio=<s> render=<s>` as each section finishes, then
`JOINED <path> duration=<s>` unless --no-join.
"""
import argparse, os, re, subprocess, sys, time
from concurrent.futures import ProcessPoolExecutor, as_completed

SR = 24000
TURN = re.compile(r"^\**([A-Z][A-Z]+):\**\s*(.+)")


def clean(t):
    t = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", t)  # links -> text
    t = re.sub(r"[`*_]", "", t)                       # markdown marks
    return t.replace("—", ", ").replace("–", ", ").strip()


def parse(path):
    sections, speakers, cur = [], [], None
    for line in open(path, encoding="utf-8"):
        line = line.rstrip("\n")
        if line.startswith("## "):
            sections.append({"title": line[3:].strip(), "turns": []})
            continue
        if not sections or not line.strip() or line.startswith("#") or line.strip() == "---":
            continue
        m = TURN.match(line)
        if m:
            cur = m.group(1)
            if cur not in speakers:
                speakers.append(cur)
            sections[-1]["turns"].append((cur, clean(m.group(2)), True))
        elif cur:
            sections[-1]["turns"].append((cur, clean(line), False))
    return sections, speakers


_k = None


def _init(models):
    global _k
    from kokoro_onnx import Kokoro
    _k = Kokoro(os.path.join(models, "kokoro-v1.0.onnx"), os.path.join(models, "voices-v1.0.bin"))


def render_section(idx, section, voice_of, a, stem):
    import numpy as np, soundfile as sf
    t0 = time.time()
    z = lambda s: np.zeros(int(SR * s), dtype=np.float32)
    pieces = [z(a.lead_gap)]
    for spk, text, new_turn in section["turns"]:
        if not new_turn:
            pieces[-1] = z(a.para_gap)
        audio, _ = _k.create(text, voice=voice_of[spk], speed=a.speed, lang="en-us")
        pieces += [audio.astype(np.float32), z(a.turn_gap)]
    title = re.sub(r"\s*\(minutes.*\)$", "", section["title"])
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    wav = os.path.join(a.outdir, f"{idx:02d}.wav")
    mp3 = os.path.join(a.outdir, f"{stem}-{idx:02d}-{slug}.mp3")
    sf.write(wav, np.concatenate(pieces), SR)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-af", "loudnorm=I=-16:TP=-1.5",
                    "-b:a", "96k", "-metadata", f"title={title}", "-metadata", f"track={idx + 1}", mp3],
                   check=True)
    os.remove(wav)
    return idx, mp3, sum(len(p) for p in pieces) / SR, time.time() - t0


def main():
    p = argparse.ArgumentParser()
    p.add_argument("script"); p.add_argument("outdir")
    p.add_argument("--speed", type=float, default=1.6)
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--sections", type=int, nargs="*")
    p.add_argument("--voices", nargs=2, default=["af_heart", "am_michael"])
    p.add_argument("--turn-gap", type=float, default=0.15)
    p.add_argument("--para-gap", type=float, default=0.3)
    p.add_argument("--lead-gap", type=float, default=0.3)
    p.add_argument("--no-join", action="store_true")
    p.add_argument("--models", default=os.path.expanduser("~/kokoro"))
    a = p.parse_args()

    sections, speakers = parse(a.script)
    if not sections:
        sys.exit("no '## ' sections found")
    if len(speakers) > 2:
        sys.exit(f"more than two speakers: {speakers}")
    voice_of = dict(zip(speakers, a.voices))
    want = a.sections if a.sections else list(range(len(sections)))
    stem = os.path.splitext(os.path.basename(a.script))[0]
    os.makedirs(a.outdir, exist_ok=True)
    print(f"SECTIONS {len(sections)} speakers={voice_of} speed={a.speed}", flush=True)

    done = {}
    with ProcessPoolExecutor(a.workers, initializer=_init, initargs=(a.models,)) as ex:
        futs = [ex.submit(render_section, i, sections[i], voice_of, a, stem) for i in want]
        for f in as_completed(futs):
            idx, mp3, dur, took = f.result()
            done[idx] = mp3
            print(f"DONE {idx} {mp3} audio={dur:.0f}s render={took:.0f}s", flush=True)

    if a.no_join:
        return
    lst = os.path.join(a.outdir, "list.txt")
    with open(lst, "w") as fh:
        for i in sorted(done):
            fh.write(f"file '{os.path.abspath(done[i])}'\n")
    title = open(a.script, encoding="utf-8").readline().lstrip("# ").strip()
    out = os.path.join(a.outdir, f"{stem}.mp3")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst,
                    "-c:a", "libmp3lame", "-b:a", "96k", "-metadata", f"title={title}", out], check=True)
    dur = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out],
                         capture_output=True, text=True).stdout.strip()
    print(f"JOINED {out} duration={float(dur):.0f}s", flush=True)


if __name__ == "__main__":
    main()
