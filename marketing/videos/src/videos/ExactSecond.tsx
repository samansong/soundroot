// Video 6 — "Feedback at the exact second" (artists + studios). Timestamped notes, share links, approve.
import React from "react";
import { AbsoluteFill } from "remotion";
import { body, C, Check, display, EndCard, Glass, Headline, Pill, stagger, useP, useT, Wave } from "../brand";
import { Explainer, type Scene } from "../Explainer";

const Hook = () => {
  const t = useT();
  const msgs = ["The part after the chorus…", "Which part? 😩", "No, the other part", "Around 1-something?", "Just send voice note"];
  const huh = useP(3.2, 3.7);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 220, left: 90, right: 90, display: "grid", gap: 22 }}>
        {msgs.map((m, i) => {
          const p = stagger(t, 0.1 + i * 0.5, 0.3);
          return (
            <div key={m} style={{ justifySelf: i % 2 ? "end" : "start", padding: "24px 32px", borderRadius: 34, borderBottomLeftRadius: i % 2 ? 34 : 8, borderBottomRightRadius: i % 2 ? 8 : 34, background: i % 2 ? "#1f5c4c" : "#24343a", fontFamily: body, fontWeight: 700, fontSize: 42, color: C.text, opacity: p * (1 - 0.5 * huh), scale: String(0.8 + 0.2 * p) }}>{m}</div>
          );
        })}
      </div>
      <div style={{ position: "absolute", top: 1010, left: 80, right: 80, opacity: huh, translate: `0 ${40 * (1 - huh)}px`, fontFamily: display, fontWeight: 800, fontSize: 104, lineHeight: 1, letterSpacing: -3, color: C.text }}>
        Sound <span style={{ color: C.gold }}>familiar?</span>
      </div>
    </AbsoluteFill>
  );
};

const Tap = () => {
  const t = useT();
  const card = useP(0.1, 0.6);
  const play = useP(0.3, 1.4);
  const tap = useP(1.4, 1.7);
  const ring = Math.max(0, Math.min(1, (t - 1.4) / 0.6));
  const note = useP(1.8, 2.2);
  const text = "Kick too loud here";
  const typed = text.slice(0, Math.floor(Math.max(0, t - 2.1) * 18));
  const posted = useP(3.3, 3.6);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Tap the waveform">Notes at the exact second.</Headline>
      <div style={{ position: "absolute", top: 560, left: 90, right: 90, opacity: card }}>
        <Glass style={{ padding: "40px 34px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: body, fontWeight: 800, fontSize: 32, color: C.text2 }}><span>Higher Ground · Mix v2</span><span style={{ color: C.gold }}>1:04</span></div>
          <div style={{ position: "relative", marginTop: 50 }}>
            <Wave bars={56} height={160} progress={0.42 * play} color={C.gold} seed={6} />
            <div style={{ position: "absolute", top: -20, bottom: -20, left: `${42 * play}%`, width: 4, borderRadius: 4, background: C.text }} />
            <div style={{ position: "absolute", left: "42%", top: "50%", width: 40 + 160 * ring, height: 40 + 160 * ring, translate: "-50% -50%", borderRadius: 999, border: `4px solid ${C.gold}`, opacity: ring > 0 && ring < 1 ? 1 - ring : 0 }} />
            <div style={{ position: "absolute", left: "42%", top: -46, translate: "-50% 0", width: 54, height: 54, borderRadius: 54, background: C.gold, display: "grid", placeItems: "center", fontSize: 26, opacity: tap, scale: String(tap) }}>💬</div>
          </div>
          <div style={{ marginTop: 34, display: "flex", alignItems: "center", gap: 16, padding: "20px 24px", borderRadius: 22, background: "rgba(255,255,255,0.06)", border: `2px solid ${posted > 0 ? `${C.ok}88` : C.line}`, opacity: note, translate: `0 ${30 * (1 - note)}px` }}>
            <Pill size={28} color="#1b1305" bg={C.gold}>1:04</Pill>
            <span style={{ flex: 1, fontFamily: body, fontWeight: 700, fontSize: 34, color: C.text }}>{typed}</span>
            {posted > 0 && <div style={{ scale: String(posted) }}><Check size={46} /></div>}
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Share = () => {
  const card = useP(0.1, 0.6);
  const copied = useP(1.3, 1.6);
  const guest = useP(2.4, 3.0);
  const comment = useP(3.6, 4.0);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Share by link" color={C.teal}>Get a second opinion.</Headline>
      <div style={{ position: "absolute", top: 480, left: 90, right: 90, display: "grid", gap: 26 }}>
        <Glass style={{ padding: 28, opacity: card, translate: `0 ${50 * (1 - card)}px` }}>
          <div style={{ fontFamily: body, fontWeight: 800, fontSize: 30, color: C.text2 }}>Private listening link · Mix v2</div>
          <div style={{ marginTop: 16, display: "flex", gap: 16, alignItems: "center" }}>
            <div style={{ flex: 1, padding: "18px 22px", borderRadius: 18, background: "rgba(255,255,255,0.06)", fontFamily: body, fontWeight: 700, fontSize: 30, color: C.text, whiteSpace: "nowrap", overflow: "hidden" }}>soundzroot.com/listen/k7Qx…</div>
            <Pill size={30} color={copied > 0 ? "#04211b" : C.teal2} bg={copied > 0 ? C.teal : "rgba(63,209,179,0.14)"}>{copied > 0 ? "Copied ✓" : "Copy"}</Pill>
          </div>
        </Glass>
        <Glass style={{ padding: 30, opacity: guest, translate: `0 ${60 * (1 - guest)}px`, borderLeft: `8px solid ${C.teal}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontFamily: display, fontWeight: 800, fontSize: 42, color: C.text }}>Manager · guest</span>
            <Pill size={26}>No account needed</Pill>
          </div>
          <div style={{ marginTop: 22 }}><Wave bars={44} height={90} progress={0.7} color={C.teal} seed={7} /></div>
          <div style={{ marginTop: 22, display: "flex", gap: 16, alignItems: "center", opacity: comment, translate: `${40 * (1 - comment)}px 0` }}>
            <Pill size={28} color="#1b1305" bg={C.gold}>2:12</Pill>
            <span style={{ fontFamily: body, fontWeight: 700, fontSize: 34, color: C.text }}>Hook needs more energy 🔥</span>
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Resolve = () => {
  const t = useT();
  const notes = [{ ts: "0:32", who: "Ama", n: "Vocal a bit quiet" }, { ts: "1:04", who: "Ama", n: "Kick too loud here" }, { ts: "2:12", who: "Manager", n: "Hook needs more energy" }];
  const v3 = useP(2.8, 3.2);
  const ok = useP(3.8, 4.2);
  return (
    <AbsoluteFill>
      <Headline eyebrow="All in one place" color={C.ok}>Fix it. Approve it.</Headline>
      <div style={{ position: "absolute", top: 500, left: 90, right: 90 }}>
        <Glass style={{ padding: 32 }}>
          <div style={{ display: "grid", gap: 16 }}>
            {notes.map((x, i) => {
              const p = stagger(t, 0.3 + i * 0.25);
              const fixed = stagger(t, 1.6 + i * 0.35, 0.3);
              return (
                <div key={x.ts} style={{ display: "flex", alignItems: "center", gap: 18, opacity: p }}>
                  <Pill size={28} color="#1b1305" bg={C.gold}>{x.ts}</Pill>
                  <span style={{ flex: 1, fontFamily: body, fontWeight: 700, fontSize: 32, color: fixed > 0.5 ? C.muted : C.text, textDecoration: fixed > 0.5 ? "line-through" : "none" }}><span style={{ color: C.teal2 }}>{x.who}:</span> {x.n}</span>
                  <div style={{ opacity: fixed, scale: String(fixed) }}><Check size={44} /></div>
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: 30, display: "flex", alignItems: "center", gap: 18, padding: "20px 24px", borderRadius: 22, background: "rgba(155,123,240,0.16)", border: `2px solid ${C.plum}99`, opacity: v3, translate: `0 ${30 * (1 - v3)}px` }}>
            <span style={{ fontFamily: display, fontWeight: 800, fontSize: 38, color: C.text, flex: 1 }}>Mix v3 uploaded</span>
            <Pill size={30} color={ok > 0 ? "#04211b" : C.teal2} bg={ok > 0 ? C.ok : "rgba(63,209,179,0.14)"} style={{ scale: String(1 + 0.08 * Math.sin(ok * Math.PI)) }}>{ok > 0 ? "✓ Approved" : "Approve"}</Pill>
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

export const exactSecondScenes: Scene[] = [
  { vo: "v6-1", el: <Hook />, bg: "teal", captions: false },
  { vo: "v6-2", el: <Tap />, bg: "gold" },
  { vo: "v6-3", el: <Share />, bg: "teal" },
  { vo: "v6-4", el: <Resolve />, bg: "plum" },
  { vo: "v6-5", el: <EndCard line="Feedback at the exact second." cta="For artists & studios · free to join" start={0.1} />, bg: "gold", captions: false },
];

export const ExactSecond: React.FC = () => <Explainer scenes={exactSecondScenes} music="music/bed-alt.mp3" />;
