---
name: keel-podcast-audio
description: Turn a two-voice script in docs/podcast/ into MP3 audio with free local text-to-speech (Kokoro), one file or one per section; use when asked to make, render or generate audio for a Keel podcast script, or how long one will run.
---
# Keel podcast audio

This skill reads a script written with `keel-podcast` aloud in two voices and hands back MP3s. It runs Kokoro, an open-source model, on the machine you are on, so there is no character limit, no account and no cost. Hosted tools were tried first: the free tiers cap a generation at a few minutes (Google AI Studio's two-speaker mode at about eight) and drop or swap lines in long dialogue, which is why this exists. The person usually asks from a phone, so the deliverable is a file sent into the conversation, never a command for them to run.

## Inputs

| Input | Default |
| --- | --- |
| Script | The newest file in `docs/podcast/` on the `podcast-script` branch; fetch the branch first, it is force-pushed |
| Speed | 1.6 (asked for after 1.0 was too slow, 1.25 still slow, 1.75 slightly too fast) |
| Pauses | 0.15 s between speakers, 0.3 s between paragraphs of one speaker, 0.3 s at a section start |
| Voices | `af_heart` for the first speaker (the host), `am_michael` for the second (the guest) |
| Delivery | One joined MP3, unless the person asks for sections as they finish |

## Setup, once per machine

```sh
pip install --break-system-packages kokoro-onnx soundfile    # ffmpeg and ffprobe must be on PATH
mkdir -p ~/kokoro && cd ~/kokoro
curl -sSLO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx   # ~325 MB
curl -sSLO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin    # ~28 MB
```

GitHub release downloads pass sandbox allowlists that block most other hosts.

## Steps

1. **Fetch.** `git fetch --depth 1 origin podcast-script && git reset --hard FETCH_HEAD`, then pick the script (newest by date in the name unless the person names one).
2. **Check the shape.** `grep -c '^## '` for sections, `grep -oE '^[A-Z]+: ' | sort | uniq -c` for speakers. `grep -vE '^(HOST|GUEST): |^#|^$'` shows lines with no speaker label: inside a section those are continuation paragraphs and are read in the last speaker's voice; before the first `## ` they are metadata and are skipped. More than two speakers stops the script.
3. **Estimate, if asked how long.** About 142 spoken words a minute at 1.0 once pauses are counted, so minutes ≈ words ÷ 142 ÷ speed (7,015 words at 1.6 came out at 31 minutes). Count words on dialogue lines only. The script's own `(minutes a to b)` headings are at 1.0. Rendering takes about 0.4× the finished audio length with two workers on a two-core machine (a 31-minute file at 1.6 took about 12 minutes).
4. **Render.** Run it in the background with a long timeout and poll the `DONE` lines; stay in the turn until it finishes, because a background job is stopped soon after the reply ends.

   ```sh
   python3 -I .claude/skills/keel-podcast-audio/render.py docs/podcast/<script>.md /tmp/podcast-out \
     --speed 1.6 > /tmp/podcast-out.log 2>&1
   ```

   `--workers 2` is the default: on a two-core box two sections side by side took the same wall time as one alone, so two workers double throughput. Check `nproc` before raising it. Sections are submitted in script order, so they finish roughly in order; a long section can be overtaken by the next short ones.
5. **Deliver.** Send `<outdir>/<script-stem>.mp3` with SendUserFile and a one-line caption: title, minutes, speed. For section-by-section delivery, send each `<stem>-NN-<slug>.mp3` as its `DONE` line appears and say when one arrives out of order. For a new speed or voice, render the cold open alone first (`--sections 0 --no-join`, about 30 s) and send it as a pace check while the rest renders.
6. **Report** length, speed and section count in two sentences. Do not commit the MP3s; they are 20 to 30 MB each.

## Notes

- Speed is set in the model, not by stretching the finished audio, so pitch stays natural; pauses do not scale with speed, which is why they are set short.
- Each section is loudness-normalised to −16 LUFS, so the joined file and separate sections play at one level.
- Markdown marks, link targets and em dashes are stripped before speaking; Kokoro reads plain text literally and has no emotion control.
- Other Kokoro voices: `af_bella`, `af_nicole`, `bf_emma` (British), `am_fenrir`, `am_puck`, `bm_george` (British). Pass them with `--voices HOST_VOICE GUEST_VOICE`.
