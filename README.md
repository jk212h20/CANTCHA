# CANTCHA

A two-player video word-repair race. A four-second clip depicts a sentence after a one-letter typo changed one word. Players enter the intended word that should have appeared instead; the first correct answer wins.

There are no accounts or rooms. The site has one global current challenge and at most two player slots per round. Publishing a new challenge resets the race.

## Run locally

```bash
export INITIAL_ANSWER=licking
export CANTCHA_ADMIN_TOKEN=local-secret
npm start
```

Then open <http://localhost:3000> in two different browsers or browser profiles. A third profile becomes a spectator.

Runtime state and uploaded clips go in `.data/`, which is gitignored. For durable Railway operation, set `DATA_DIR=/data` and mount a volume at `/data`.

## Publish a challenge

The answer is the intended word absent from the typo scene—not the incorrect action or object visible in the clip.

```bash
export CANTCHA_ADMIN_TOKEN='the same secret configured on Railway'
scripts/publish-challenge.sh /path/to/new-clip.mp4 intendedword
```

The authenticated upload atomically replaces the global challenge and starts a fresh two-player race. Neither the answer nor uploaded video is added to GitHub or exposed by the public challenge API.

See [CLIP_BRIEF.md](CLIP_BRIEF.md) for generation and rejection criteria.

## Railway

Railway runs `npm start` and supplies `PORT`. Configure:

- `CANTCHA_ADMIN_TOKEN`: a long random publishing secret
- `DATA_DIR=/data`
- a persistent volume mounted at `/data`
- optionally `INITIAL_ANSWER`: fallback answer for the repository's original `clip.mp4` before the first upload

Health check: `/healthz`.
