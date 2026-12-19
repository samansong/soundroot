"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ChallengeView } from "@/server/modules/challenges";
import { Artwork } from "@/components/Artwork";
import { IconCheck, IconDownload, IconImage, IconMic, IconPause, IconPlay, IconStar, IconUpload } from "@/components/icons";
import { EmailGate } from "@/components/EmailGate";
import { player, usePlayer } from "@/components/player-store";
import { api, Modal, uploadWithProgress, useAsync, useToast } from "@/components/ui";
import { fmtTime, Waveform } from "@/components/visuals";
import { day, entryTrack, PlayDisc, ShareButton } from "../parts";

const LISTEN_S = 20;
type Pair = { done: boolean; id: string; a: Side; b: Side; votes: number };
type Side = { src: string; waveform: number[] | null; durationMs: number };
type Reveal = { a: { entryId: string; title: string; artist: string }; b: { entryId: string; title: string; artist: string }; votes: number; choice: "a" | "b" };

// ---------------- What this visitor can do right now
export function ActionPanel({ c }: { c: ChallengeView }) {
  const v = c.viewer;
  const router = useRouter();
  const toast = useToast();
  const [own, setOwn] = useState(false);

  // The page moves on by itself when the clock runs out or an upload finishes processing.
  const next = c.status === "open" ? c.entriesCloseAt : c.status === "voting" ? c.votingCloseAt : null;
  useEffect(() => {
    if (v.entry?.processing) { const t = setInterval(() => router.refresh(), 2000); return () => clearInterval(t); }
    if (!next) return;
    const wait = Date.parse(next) - Date.now() + 2500;
    if (wait > 86_400_000) return;
    const t = setTimeout(() => router.refresh(), Math.max(wait, 5000));
    return () => clearTimeout(t);
  });

  if (c.status === "cancelled") return <div className="notice warn">This challenge was cancelled. {c.cancelReason}</div>;

  if (c.status === "finished") {
    return v.winnerOrderId ? (
      <div className="card stack ch-panel">
        <div className="eyebrow">You won 🏆</div>
        <h3>Your {c.prize.name} is ready</h3>
        <p className="text-2 small">Your files, licence and SoundzRoot certificate are waiting for you.{c.extraPrize && ` You also won: ${c.extraPrize}.`}</p>
        {c.extraPrize && <p className="small">Arrange it with {c.host.name}: <a className="teal" href={`mailto:${v.contactEmail}`}>{v.contactEmail}</a></p>}
        <Link href={`/orders/${v.winnerOrderId}`} className="btn btn-primary">Get your licence</Link>
      </div>
    ) : v.isHost ? (
      <div className="card stack ch-panel">
        <div className="eyebrow">This challenge has ended</div>
        <h3>The winner has their licence</h3>
        <p className="text-2 small">{c.extraPrize ? `You still owe them: ${c.extraPrize}. ` : ""}Their email: <a className="teal" href={`mailto:${v.contactEmail}`}>{v.contactEmail}</a></p>
        <ShareButton path={`/challenges/${c.id}`} title={c.title} text={`We have a winner in “${c.title}” on SoundzRoot`} primary />
      </div>
    ) : c.beat.listed ? (
      <div className="card stack ch-panel">
        <div className="eyebrow">This challenge has ended</div>
        <h3>Want to release a song on this beat?</h3>
        <p className="text-2 small">Pick a licence and it's yours to put out.</p>
        <Link href={`/beats/${c.beat.id}`} className="btn btn-primary">See licences</Link>
      </div>
    ) : null;
  }

  if (c.status === "judging") {
    return (
      <div className="card stack ch-panel">
        <div className="eyebrow">Voting has closed</div>
        {v.isHost
          ? <><h3>Pick your winner</h3><p className="text-2 small">Listen to the fans' top songs below and choose one by {day(c.judgeByAt)}. If you don't, the fans' favourite wins.</p></>
          : <><h3>{c.host.name} is choosing the winner</h3><p className="text-2 small">The result will be here by {day(c.judgeByAt)}. See how the fans voted below.</p></>}
      </div>
    );
  }

  if (v.isHost) return <HostPanel c={c} />;

  if (c.status === "voting") {
    return (
      <div className="card stack ch-panel">
        <div className="eyebrow">Voting is open</div>
        <h3>You choose who goes through</h3>
        <p className="text-2 small">Hear two songs on the same beat, pick the better one, then get the next pair. Names stay hidden until you vote.</p>
        <a href="#vote" className="btn btn-primary">Start voting</a>
      </div>
    );
  }

  if (!v.joined) {
    const join = async () => {
      await api(`/api/v1/challenges/${c.id}`, { method: "POST", json: { action: "join", acceptTerms: true } });
      toast("You're in. Download the beat and get recording", "ok");
      router.refresh();
    };
    return (
      <div className="card stack ch-panel">
        <div className="eyebrow">Free to enter</div>
        <h3>Put your voice on this beat</h3>
        <p className="text-2 small">Record in your browser and hear it mixed.{v.signedIn ? "" : " No account needed to try."} Like it? Enter it by {day(c.entriesCloseAt)}.</p>
        <Link href={`/challenges/${c.id}/record`} className="btn btn-primary"><IconMic />Record on this beat</Link>
        {own ? (
          <div className="stack" style={{ borderTop: "1px solid var(--line)", paddingTop: 16 }}>
            <b>Use your own studio</b>
            <EmailGate viewer={v} askName={!v.signedIn} terms={c.terms.points} cta="Join and get the beat" onDone={join} />
          </div>
        ) : <button className="btn btn-sm" style={{ justifySelf: "start" }} onClick={() => setOwn(true)}><IconDownload />Get the beat for my own studio</button>}
        {!v.signedIn && <Link href={`/login?next=/challenges/${c.id}`} className="small teal" style={{ fontWeight: 700 }}>Already have an account? Sign in</Link>}
      </div>
    );
  }
  return <EntrantPanel c={c} />;
}

function HostPanel({ c }: { c: ChallengeView }) {
  const router = useRouter();
  const { busy, run } = useAsync();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <div className="card stack ch-panel">
      <div className="eyebrow">Your challenge</div>
      <h3>{c.status === "open" ? "Bring in the artists" : "Bring in the listeners"}</h3>
      <p className="text-2 small">
        {c.status === "open"
          ? `${c.counts.joined} joined, ${c.counts.entries} entered so far. Share the link everywhere your artists are.`
          : `${c.counts.votes} votes so far. You'll see the scores when voting closes, then you pick the winner from the fans' top 10.`}
      </p>
      <ShareButton path={`/challenges/${c.id}`} title={c.title} text={c.status === "open" ? `Can you ride this beat? Join “${c.title}” on SoundzRoot` : `Help choose the winner of “${c.title}” on SoundzRoot`} primary />
      {c.status === "open" && c.counts.entries === 0 && <button className="btn btn-ghost btn-sm" style={{ justifySelf: "start" }} onClick={() => setOpen(true)}>Cancel challenge</button>}
      <Modal open={open} onClose={() => setOpen(false)} title="Cancel this challenge">
        <div className="stack">
          <p className="muted small">You can cancel until the first song is entered. Everyone who joined will be told why.</p>
          <textarea className="textarea" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you cancelling?" />
          <button className="btn btn-danger" disabled={busy || reason.trim().length < 5} onClick={() => run(async () => { await api(`/api/v1/challenges/${c.id}`, { method: "POST", json: { action: "cancel", reason } }); setOpen(false); router.refresh(); }, "Challenge cancelled")}>Cancel challenge</button>
        </div>
      </Modal>
    </div>
  );
}

function EntrantPanel({ c }: { c: ChallengeView }) {
  const router = useRouter();
  const toast = useToast();
  const { busy, run } = useAsync();
  const e = c.viewer.entry;
  const [title, setTitle] = useState(e?.title ?? "");
  const [artist, setArtist] = useState(e?.artist ?? c.viewer.name);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const audio = useRef<HTMLInputElement>(null), cover = useRef<HTMLInputElement>(null);
  const form = !e || editing || (!e.live && !e.processing);

  const download = () => run(async () => { const r = await api<{ url: string }>(`/api/v1/challenges/${c.id}`, { method: "POST", json: { action: "download" } }); window.location.assign(r.url); });
  const submit = async () => {
    if (!file) return;
    const f = new FormData();
    f.set("file", file); f.set("title", title); f.set("artist", artist);
    setProgress(0);
    try {
      await uploadWithProgress(`/api/v1/challenges/${c.id}/entry`, f, setProgress);
      toast("Song uploaded. We're getting it ready to play", "ok");
      setFile(null); setEditing(false); router.refresh();
    } catch (x: any) { toast(x.message, "bad"); }
    setProgress(null);
  };
  const setCover = (f?: File) => f && run(async () => {
    const d = new FormData(); d.set("file", f);
    await uploadWithProgress(`/api/v1/challenge-entries/${e!.id}/cover`, d, () => {}); router.refresh();
  }, "Cover updated");

  if (e?.removed) return <div className="notice bad">Your entry was removed from this challenge. Reason given: {e.removed}</div>;
  return (
    <div className="card stack ch-panel">
      <div className="eyebrow">You're in</div>
      <div className="notice info stack" style={{ gap: 10 }}>
        <div><b>Record right here</b><div className="small">Sing on the beat in your browser and we'll mix it. All you need is headphones.</div></div>
        <Link href={`/challenges/${c.id}/record`} className="btn btn-primary"><IconMic />{e?.live ? "Open the recorder" : "Record here"}</Link>
      </div>
      <b className="small muted">Or use your own studio</b>
      <div className="ch-step"><span>1</span><div className="stack" style={{ gap: 8 }}><b>Download the beat</b><button className="btn btn-sm" style={{ justifySelf: "start" }} disabled={busy} onClick={download}><IconDownload />Download</button></div></div>
      <div className="ch-step"><span>2</span><div><b>Record your song</b><div className="muted small">At home or in a studio. Between 45 seconds and 10 minutes.</div></div></div>
      <div className="ch-step">
        <span>{e?.live ? <IconCheck width={14} /> : 3}</span>
        <div className="stack" style={{ gap: 10, minWidth: 0 }}>
          <b>{e?.live ? "Your song is in" : "Upload it"}</b>
          {e?.error && <div className="notice bad small">{e.error}</div>}
          {e?.processing && <div className="notice info small">Getting your song ready to play…</div>}
          {e?.live && (
            <>
              <div className="row" style={{ gap: 10 }}>
                {e.coverThumbUrl && <Artwork seed={1} hue={168} size={44} radius={10} src={e.coverThumbUrl} alt="" />}
                <Link href={`/challenges/${c.id}/entries/${e.id}`} style={{ fontWeight: 750, overflowWrap: "anywhere" }}>{e.title}</Link>
              </div>
              <div className="row wrap" style={{ gap: 8 }}>
                <ShareButton path={`/challenges/${c.id}/entries/${e.id}`} title={e.title} text={`Listen to my entry “${e.title}” in “${c.title}” on SoundzRoot`} />
                <input ref={cover} type="file" hidden accept="image/*,.heic,.heif" onChange={(x) => { setCover(x.target.files?.[0]); x.target.value = ""; }} />
                <button className="btn btn-sm" disabled={busy} onClick={() => cover.current?.click()}><IconImage />{e.coverThumbUrl ? "Change cover" : "Add cover"}</button>
                {!editing && <button className="btn btn-sm btn-ghost" onClick={() => setEditing(true)}>Replace song</button>}
                <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => confirm("Take your song out of this challenge?") && run(async () => { await api(`/api/v1/challenge-entries/${e.id}`, { method: "POST", json: { action: "withdraw" } }); setTitle(""); router.refresh(); }, "Entry withdrawn")}>Withdraw</button>
              </div>
            </>
          )}
          {form && (
            <>
              <label className="label">Song title<input className="input" maxLength={80} value={title} onChange={(x) => setTitle(x.target.value)} /></label>
              <label className="label">Artist name<input className="input" maxLength={60} value={artist} onChange={(x) => setArtist(x.target.value)} /></label>
              <input ref={audio} type="file" hidden accept="audio/mpeg,audio/wav,.mp3,.wav" onChange={(x) => setFile(x.target.files?.[0] ?? null)} />
              <button className="btn btn-sm" style={{ justifySelf: "start", maxWidth: "100%" }} onClick={() => audio.current?.click()}><IconUpload /><span className="truncate">{file ? file.name : "Choose MP3 or WAV"}</span></button>
              <button className="btn btn-primary" disabled={!file || title.trim().length < 2 || artist.trim().length < 2 || progress !== null} onClick={submit}>{progress !== null ? `Uploading ${Math.round(progress * 100)}%` : e?.live ? "Replace my song" : "Enter the challenge"}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------- Blind pair voting
export function PairVote({ c }: { c: ChallengeView }) {
  const router = useRouter();
  const { busy, run } = useAsync();
  const [pair, setPair] = useState<Pair | null>(null);
  const [heard, setHeard] = useState({ a: 0, b: 0 });
  const [result, setResult] = useState<Reveal | null>(null);
  const track = usePlayer((s) => s.track);
  const time = usePlayer((s) => s.time);
  const playing = usePlayer((s) => s.playing);
  const last = useRef<{ id: string; t: number } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const tid = (side: "a" | "b") => `pair:${pair?.id}:${side}`;

  // Count only real listening: small steps forward in time, not jumps along the waveform.
  useEffect(() => {
    if (!pair || !track) return;
    const prev = last.current;
    last.current = { id: track.id, t: time };
    const side = track.id === tid("a") ? "a" : track.id === tid("b") ? "b" : null;
    if (!side || !prev || prev.id !== track.id) return;
    const d = time - prev.t;
    if (d > 0 && d < 2.5) setHeard((h) => ({ ...h, [side]: h[side] + d }));
  }, [time, track?.id, pair?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = () => run(async () => {
    player.pause();
    const p = await api<Pair>(`/api/v1/challenges/${c.id}`, { method: "POST", json: { action: "pair" } });
    setHeard({ a: 0, b: 0 }); setResult(null); last.current = null; setPair(p);
  });
  const send = (choice: "a" | "b") => run(async () => {
    const r = await api<Omit<Reveal, "choice">>(`/api/v1/challenge-matchups/${pair!.id}`, { method: "POST", json: { choice, heardA: Math.round(heard.a * 1000), heardB: Math.round(heard.b * 1000) } });
    player.pause();
    setResult({ ...r, choice });
  });
  const skip = () => run(async () => { await api(`/api/v1/challenge-matchups/${pair!.id}`, { method: "POST", json: { skip: true } }); await load(); });

  const v = c.viewer;
  if (!v.verified && !confirmed) {
    return (
      <div className="card stack" style={{ justifyItems: "stretch", maxWidth: 460 }}>
        <h3>Confirm your email to vote</h3>
        <p className="text-2 small">One person, one ballot, so nobody can stuff it. It takes under a minute.</p>
        <EmailGate viewer={v} cta="Start voting" onDone={async () => { setConfirmed(true); await load(); router.refresh(); }} />
        {!v.signedIn && <Link href={`/login?next=/challenges/${c.id}`} className="small teal" style={{ fontWeight: 700 }}>Sign in with a password</Link>}
      </div>
    );
  }
  if (!pair) {
    return (
      <div className="card stack" style={{ justifyItems: "start" }}>
        <h3>Which song is better?</h3>
        <p className="text-2 small">Listen to at least {LISTEN_S} seconds of each song, then choose. You won't see who made them until you've voted{v.entry?.live ? ", and you'll never be given your own" : ""}.</p>
        <button className="btn btn-primary" disabled={busy} onClick={load}>Get the first pair</button>
      </div>
    );
  }
  if (pair.done) {
    return (
      <div className="card stack" style={{ justifyItems: "start" }}>
        <h3>{pair.votes ? "That's every pair" : "There's nothing for you to vote on yet"}</h3>
        <p className="text-2 small">{pair.votes ? `You voted ${pair.votes} time${pair.votes === 1 ? "" : "s"}. Share the challenge so more people have their say.` : "There aren't two songs by other artists to compare."}</p>
        <ShareButton path={`/challenges/${c.id}`} title={c.title} text={`Help choose the winner of “${c.title}” on SoundzRoot`} primary />
      </div>
    );
  }
  const ready = heard.a >= LISTEN_S && heard.b >= LISTEN_S;
  return (
    <div className="stack">
      <div className="pair">
        {(["a", "b"] as const).map((side) => {
          const s = pair[side], id = tid(side), on = track?.id === id, h = Math.min(heard[side], LISTEN_S);
          const dur = s.durationMs / 1000, name = side.toUpperCase(), shown = result?.[side];
          const t = { id, title: shown ? shown.title : `Song ${name}`, subtitle: shown ? shown.artist : c.title, src: s.src, hue: side === "a" ? 168 : 40, artSeed: side === "a" ? 11 : 29, waveform: s.waveform, kind: "song" as const };
          return (
            <div key={side} className={`card stack pair-side ${result ? (result.choice === side ? "won" : "lost") : ""}`}>
              <div className="row">
                <button className="pb-play" style={{ width: 52, height: 52, flex: "none" }} onClick={() => player.toggle(t, [])} aria-label={on && playing ? `Pause song ${name}` : `Play song ${name}`}>{on && playing ? <IconPause /> : <IconPlay style={{ marginLeft: 3 }} />}</button>
                <div className="grow">
                  <b style={{ fontSize: "1.15rem", overflowWrap: "anywhere" }}>{t.title}</b>
                  <div className="muted small">{shown ? shown.artist : `${fmtTime(on ? time : 0)} / ${fmtTime(dur)}`}</div>
                </div>
                {result?.choice === side && <span className="badge ok">Your pick</span>}
              </div>
              <Waveform peaks={s.waveform} progress={on && dur ? time / dur : 0} duration={dur} height={56} hue={t.hue} active={on} onSeek={(f) => (on ? player.seek(f * dur) : player.play(t, []))} label={`Seek in song ${name}`} />
              {!result && (
                <>
                  <div className="heard"><i style={{ width: `${(h / LISTEN_S) * 100}%` }} /></div>
                  <button className="btn btn-primary" disabled={!ready || busy} onClick={() => send(side)}>{h >= LISTEN_S ? `Song ${name} is better` : `Listen ${Math.ceil(LISTEN_S - h)} more seconds`}</button>
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="row between wrap">
        <span className="muted small">{result ? `Thanks. That's ${result.votes} vote${result.votes === 1 ? "" : "s"} from you.` : ready ? "Which one is better?" : "Hear a bit of both before you choose."}</span>
        {result
          ? <button className="btn btn-primary" disabled={busy} onClick={load}>Next pair</button>
          : <button className="btn btn-ghost btn-sm" disabled={busy} onClick={skip}>Skip this pair</button>}
      </div>
      {c.status !== "voting" && <button className="btn btn-sm" onClick={() => router.refresh()}>See results</button>}
    </div>
  );
}

// ---------------- Songs and results
export function EntryList({ c }: { c: ChallengeView }) {
  const router = useRouter();
  const { busy, run } = useAsync();
  const ranked = c.status === "judging" || c.status === "finished";
  const tracks = c.entries.map((e) => entryTrack(e, c.title));
  const canPick = c.status === "judging" && c.viewer.isHost;
  const pick = (id: string, title: string, artist: string) => confirm(`Make “${title}” by ${artist} the winner? They'll get the ${c.prize.name} straight away, and this can't be changed.`)
    && run(async () => { await api(`/api/v1/challenges/${c.id}`, { method: "POST", json: { action: "pick_winner", entryId: id } }); router.refresh(); }, "Winner chosen. Their licence is on its way");
  return (
    <div className="stack" style={{ gap: 8 }}>
      {c.entries.map((e, i) => {
        const won = e.id === c.winnerEntryId;
        return (
          <div key={e.id} className={`entry-row ${won ? "won" : ""}`}>
            {ranked && <span className="entry-rank">{e.rank}</span>}
            <div className="entry-art"><Artwork seed={e.artSeed} hue={e.hue} size={52} radius={12} src={e.coverThumbUrl} alt="" /><PlayDisc track={tracks[i]} queue={tracks} /></div>
            <div className="entry-text">
              <Link href={`/challenges/${c.id}/entries/${e.id}`}><b>{e.title}</b></Link>
              <div className="muted small">{e.artist}{e.durationMs ? ` · ${fmtTime(e.durationMs / 1000)}` : ""}</div>
            </div>
            <div className="entry-end">
              {won && <span className="badge ok plain">🏆 Winner</span>}
              {ranked && e.rank === 1 && e.shown > 0 && <span className="badge plum plain"><IconStar width={12} />Fans' favourite</span>}
              {ranked && <span className="muted small">{e.shown ? `Won ${e.wins} of ${e.shown} pairs` : "No votes"}</span>}
              {canPick && e.rank <= 10 && <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => pick(e.id, e.title, e.artist)}>Pick winner</button>}
            </div>
          </div>
        );
      })}
      {c.entries.length === 0 && <div className="empty">{c.status === "open" ? "No songs yet. Be the first one in." : "No songs were entered."}</div>}
    </div>
  );
}

export function Phases({ c }: { c: ChallengeView }) {
  const at = { open: 0, voting: 1, judging: 2, finished: 3, cancelled: -1 }[c.status];
  if (at < 0) return null;
  const steps = [
    { t: "Record and enter", d: <>until {day(c.entriesCloseAt)}</> },
    { t: "Fans vote", d: <>until {day(c.votingCloseAt)}</> },
    { t: `${c.host.name} picks`, d: "from the fans' top 10" },
    { t: "Winner", d: "gets the licence" },
  ];
  return (
    <ol className="ch-phases">
      {steps.map((s, i) => (
        <li key={i} className={i < at || at === 3 ? "done" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}>
          <b>{s.t}</b><span>{s.d}</span>
        </li>
      ))}
    </ol>
  );
}

