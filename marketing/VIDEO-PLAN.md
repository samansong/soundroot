# SoundzRoot explainer video plan

## Goal

Get Ghanaian artists, beatmakers and studio owners to **sign up at soundzroot.com** and do their first meaningful action (license a beat, upload a beat, set up a studio). Short, punchy explainers that show the product, not talk about it.

## Who we're talking to

| Audience | What they care about | First action we want |
| --- | --- | --- |
| **Artists** (upcoming, 18–30) | Finding quality beats, clear licensing, booking studio time without wahala, getting mixes back fast | License a beat or book a session |
| **Beatmakers / producers** | Getting paid (MoMo), protecting their beats, looking professional, selling exclusives | Upload a beat |
| **Studio owners & engineers** | Full calendar, no double bookings, deposits upfront, happy clients, less WhatsApp back-and-forth | Set up their studio profile |

## Where the videos run

- **TikTok, Instagram Reels, YouTube Shorts, WhatsApp Status, X** — vertical **9:16, 1080×1920**, 25–45 seconds.
- **YouTube / website / pitch decks** — horizontal 16:9 cut of the longer pieces (phase 2).
- Most people watch **muted**: every spoken line also appears on screen as big text.

## House style

The full brand guide (logo files, colours, type, voice) is in [`brand/index.html`](brand/index.html).


- **Look:** the app's night-studio palette (deep ink, kente gold, lagoon teal, plum), glassy panels, waveforms and equalizer bars, the AI listener photography from the homepage. Fast cuts (1.5–3 s per beat), motion on every scene.
- **Voice:** warm Ghanaian/West African English, confident and friendly. Light local flavour ("no wahala", "chale") used sparingly so it lands.
- **Music:** original Afrobeats/Amapiano-flavoured bed under the voice, ducked during speech.
- **Structure (every video):**
  1. **Hook (0–3 s):** a pain point or bold claim the viewer recognises.
  2. **Show (3–25 s):** 3–4 product moments, one idea each.
  3. **Proof/benefit:** MoMo, 0% on your own clients, buyers keep their terms…
  4. **CTA (last 4 s):** "soundzroot.com — Join free", logo, URL on screen.
- **Rules:** one message per video · real product UI (stylised), never fake testimonials or fake stats · all names in videos are clearly fictional.

## The series

| # | Title | Audience | Length | Core message | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | **Where African music gets made** | Everyone | 30 s | One home for beats, studios and finished songs | ✅ First cut |
| 2 | **Sell your beats, get paid on MoMo** | Beatmakers | 35 s | Upload → cover art → licenses → paid | ✅ First cut |
| 3 | **Your studio, fully booked** | Studios | 35 s | Calendar that can't double-book, deposits, client reviews | ✅ First cut |
| 4 | **From beat to master** | Artists | 32 s | License a beat → book a room → approve your mix | ✅ First cut |
| 5 | **Open to offers: exclusives your way** | Beatmakers | 23 s | Let buyers make offers on exclusives | ✅ First cut |
| 6 | **Feedback at the exact second** | Artists + studios | 26 s | Timestamped comments on the waveform, share a mix by link | ✅ First cut |
| 7 | **Licences without the confusion** | Artists | 35 s | What basic / premium / exclusive actually give you | ✅ First cut |
| 8 | **Stop chasing deposits** | Studios | 28 s | 15-minute holds, deposits on MoMo or card before the session | ✅ First cut |
| 9 | **Your beats are protected** | Beatmakers | 26 s | Tagged 30-second previews, full file only after purchase | ✅ First cut |
| 10 | Studio spotlight (real studio) | Everyone | 45 s | Filmed with a partner studio — social proof | Needs a partner |

## Posting rhythm (first 4 weeks)

- **Week 1:** #1 (pin it), #2, #3 — one every 2 days.
- **Week 2–3:** #4–#7, plus re-cuts of #1–3 with different hooks (A/B the first 3 seconds).
- **Week 4:** #8–#9, review what worked, double down on the best audience.
- Post at 7–9 pm GMT on weekdays; add captions in the post text and the link in bio.

## What we measure

- 3-second hold rate (hook strength) and average watch time
- Profile/link taps → **sign-ups at soundzroot.com** (per audience role)
- Shares and saves (best signal for music audiences)
- Comments asking "how much / how do I" → turn into the next videos

## How the videos are made

- Built in code with **Remotion** (`marketing/videos/`) using SoundzRoot's colours, fonts and photography, so new versions and edits are quick and consistent.
- Voiceover generated with **ElevenLabs**; music bed generated with ElevenLabs Music.
- Render: `cd marketing/videos && npx remotion render <VideoId>` → MP4 in `marketing/videos/out/`.
- To change wording: edit the script lines at the top of each video file, regenerate the voiceover, re-render.
