# Sakura Overdrive – Police radio voice registry

This is the shared source of truth for ChatGPT/Codex, Claude and the owner. **A call sign has exactly one actor voice for its entire lifetime.** Add a new call sign for a new voice, never substitute a new voice under an old call sign. Missing lines or banks mean silence; the existing game may use a different recorded phrase only if it belongs to that same legacy voice family.

## New, expandable voices (v100)

Both new speakers are independent traffic desk units. They relay real ground-patrol or Air One observations, so existing patrols and aircraft retain their original recordings and never speak the new civilian-specific text. No extra physical police cars or changed wanted levels. Traffic Control relays ordinary significant impacts; Traffic Supervisor relays heavier impacts. Neither borrows a voice from the old dispatch or ground/air banks. Both use the same fixed recording even when the player selects Classic instead of Natural.

| Call sign | Runtime actor key | Exact Sound / VoiceCaster voice ID | Playback rate | Initial assignment |
| --- | --- | --- | --- | --- |
| Traffic Control | `traffic-control` | `voice_vc_e73ffe29789c_c69773a15a9c42f5813bfa496681390f` | 1.000 | normal impact (7–<16 m/s) |
| Traffic Supervisor | `traffic-supervisor` | `voice_vc_e73ffe29789c_106ea2dfe16240f69327b650461479ff` | 1.000 | hard impact (≥16 m/s) |

- Traffic Control: clear compact lower female alto, authoritative report delivery.
- Traffic Supervisor: clear compact male baritone, controlled urgent delivery.
- The IDs are existing VoiceCaster catalog identities, not task IDs. Reuse the exact ID, not a description or approximate pitch. No private voice was created or replaced. Voice frequencies alone cannot reproduce an actor.
- The first release includes five English phrases for each actor. See [the machine-readable voice registry](tools/radio-voices100.json) for the exact IDs, seeds, transcript, durations and generation captions.
- Source reels are generated separately, dry and without music or sound effects. The original WAV and matching private continuation are retained privately, not placed in Git. The runtime uses offline MP3s only.
- Game processing: mono, 24 kHz, 185–4650 Hz band-pass, v99-compatible level normalization, padded sentence boundaries, 48 kbit/s MP3. The two new voices always play at rate 1.000 without pitch or voice substitution.

## Legacy voices (preserved)

| Call sign | Existing recording families | Voice continuity |
| --- | --- | --- |
| Dispatch | natural81/83/99 dispatch; classic dispatch, classic85/99 dispatch | Natural voice source ID unknown; Classic Flite actor `slt`; rate 1.000 |
| Air One | natural81/83/99 air; classic air, classic85/99 air | Natural voice source ID unknown; Classic Flite actor `awb`; rate 1.000 |
| Unit 11, Unit 12, … | natural81/83/99 ground; classic ground, classic85/99 ground | Natural voice source ID unknown; Classic Flite actor `rms`; immutable per-unit playback rate from `radioUnitRates` |

Existing ground unit rates, in call-sign order: .955, 1.045, .905, 1.095, .985, 1.015, .93, 1.07 (cycle for further unit IDs). A unit locks its Natural/Classic family when first speaking. The original recorded files, phrase catalogs and historical variants stay unchanged. New traffic-specific lines are not added to these legacy voice groups.

## Expanding a voice (required workflow)

1. Select the existing **call sign and actor key** in the registry. For Traffic Control or Traffic Supervisor, use the exact listed VoiceCaster ID through Sound `extend_audio(voice_id=...)`. Never cast by description or switch the ID for that call sign. If the reference is unavailable, stop and leave that speaker silent for the new event; add a different permanently named speaker only on the owner's decision.
2. Write exact English standalone sentences for the requested event. Use a separate dry timed transcript per actor, spaced with quiet gaps; retain the registry's delivery caption and fixed playback rate. Document the new transcript, seed, actor ID, generation settings and cue timings. Do not commit task receipts, source WAVs, signed continuation files, account data or private URLs.
3. Audition the recording and confirm voice continuity and exact words; verify duration, levels, sentence boundaries and no audible clipping. If playback isn't accessible, disclose the limitation and request a listening review before publication. Keep the original privately. The current v100 packing script `python tools/pack-civilian-radio100.py CONTROL.wav SUPERVISOR.wav` reproduces the two initial banks from their source reels.
4. For a future extension, produce a **new** actor-specific bank (e.g. `traffic101-traffic-control-00.mp3`), rather than overwriting the old recordings. Append only that actor's cue(s) and group(s) in `dist/radio-civilian.js`. A cue is `[bankName, startSeconds, durationSeconds]`. Keep actor/speaker mappings in `dist/police-radio.js` stable. Use new version/cache references consistently when shipping. Do not add unrecorded options to a group and do not duplicate old group IDs accidentally.
5. Add or update the registry and tests. Run `node tests/civilian-radio100.cjs`, `python tests/radio-assets100.py`, `node tests/fixed-radio-voices85.cjs`, and the relevant radio and interface regressions. Confirm the actual asset bank name always belongs to the speaking actor and there is no cross-actor fallback. Submit a focused PR and request a real in-game listening review.

Initial v100 quality check: both generated source reels have all five timed speech-energy windows, the packed MP3s decode cleanly and have consistent non-clipping levels. Interactive audio playback was not available for a word-for-word listening review; this remains a review step before merging.
