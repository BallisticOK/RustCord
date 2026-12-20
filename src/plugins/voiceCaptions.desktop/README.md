# Voice Captions + Catch-Up

Live captions for Discord voice chat, transcribed **locally on your computer**, with a private
session transcript and optional catch-up summaries via Ollama.

## Privacy

- Off by default. Captioning only starts when you press **Start captions**.
- Audio is sent only to a transcription helper running on `127.0.0.1` — the plugin refuses
  non-localhost helper addresses and refuses HTTP redirects, so a helper cannot bounce audio or
  transcripts to a remote server. Nothing is uploaded anywhere.
- No audio is saved. The transcript and any catch-up summary live in memory only, and are cleared when you leave voice,
  stop the plugin, or press Clear. Leaving or switching voice channels also clears a retained
  transcript after Stop. Pause and Clear discard partially buffered audio. Copying the transcript
  is a separate explicit action.
- Summaries use your local Ollama, the same as CatchMeUp. No API key is involved.

## Setup: local transcription helper

RustCord does not bundle a speech model (they are large and platform-specific), so this plugin
talks to a [whisper.cpp](https://github.com/ggerganov/whisper.cpp) server you run locally:

```bash
# build whisper.cpp, download a model (small is a good start), then:
./build/bin/whisper-server -m models/ggml-small.bin --host 127.0.0.1 --port 8080
```

Then enable **VoiceCaptions** in Settings → RustCord → Plugins and check the helper address in
its settings (default `http://127.0.0.1:8080`). Any helper that accepts a multipart WAV upload at
`POST /inference` and answers JSON like `{"text": "..."}` will work.

For catch-up summaries, install [Ollama](https://ollama.com), pull a model, and put its name in
the plugin settings.

## What it captions

Discord desktop keeps remote voice audio inside its native `discord_voice` module; plugins in the
renderer cannot tap per-user voice streams (that is only possible on web, where each participant
has a `MediaStream`). So this plugin captions one of:

- **System audio** — everything you hear, captured through the screen-share picker. This includes
  voice chat, but also games and videos. Lines are labelled "System audio", never a person's name:
  mixed audio cannot be reliably attributed, and game/video audio should not be put in someone's
  mouth.
- **My microphone** — only your own voice, labelled "You".

Audio is cut into 4-second chunks, near-silent chunks are skipped, and each chunk is transcribed
by the local helper, so captions lag a few seconds behind speech.

## Known limitations / follow-ups

- No floating overlay yet; captions live in the panel opened from the chat bar CC button. An
  overlay needs a stable patch point in the voice UI, which should be researched in a live session.
- System-audio lines are not attributed to individual speakers (see above).
- Accuracy depends on the Whisper model size, accents and background noise.
- If a per-user audio tap becomes available on desktop (native module or WebRTC receiver tracks),
  captions could get reliable speaker labels and skip game audio entirely.
