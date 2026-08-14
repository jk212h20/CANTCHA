# CANTCHA clip brief

## Game contract

- Generate a four-second, mute-readable clip of the **typo scene**.
- The imagined original sentence and typo sentence differ by one letter in one word.
- The player must enter the **intended/original word that is absent from the clip**.
- Example: intended `licking`; typo clip depicts `kicking`; accepted answer `licking`.
- Never show the prompt, pair, or answer to the players before the round ends.

This answer contract supersedes older notes that said to enter the visible typo word.

## A good pair

- One letter changes.
- The sentence shape and camera setup stay the same; only one noun or verb changes.
- The typo action/object is the star and cannot pass as the intended scene.
- The intended word is the obvious one-letter repair after understanding the whole scene.
- Merely naming an obvious thing on screen must not solve the round.

## Film it

- One setup and one clear action.
- Use full-body verbs or large, clearly held objects.
- It must pass a mute silhouette test in four seconds.
- Prefer an ordinary wrong object in a normal task, or a wrong ordinary action on the right object.
- Avoid tiny background nouns, abstract verbs, setting swaps, institutional concepts, impossible anatomy, and scenes requiring captions.

## Prompt the model

- Prompt the typo sentence, then add concrete staging that makes the changed word unmistakable.
- Keep subject, verb, object, and setting spatially possible.
- Explicitly state the key impact/action and that it remains in frame.
- Negative-prompt the intended action/object and anything that would make the clip look correct.
- Use 4 seconds, 24 fps, portrait 352×640 test dimensions, H.264 MP4, and no required dialogue.

## Reject if

- The model invents a different sentence.
- The joke works only in spelling, not as a picture.
- The shot could still be the intended scene.
- The changed action/object is not visually dominant.
- More than one plausible one-letter repair exists after viewing.

## Publishing

Keep generated clips outside the repository. Once a clip passes inspection:

```bash
CANTCHA_ADMIN_TOKEN='…' scripts/publish-challenge.sh /path/to/clip.mp4 intendedword "private operator note"
```

Publishing adds the clip to the private server queue. When either player answers the current round correctly, the server records that winner and promotes the next queued video for both players. Use `--now` only when intentionally replacing the current round and clearing the queue.
