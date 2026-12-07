// Video 1 — "Where African music gets made" (everyone). Beat → studio → finished song → CTA.
import React from "react";
import { AbsoluteFill } from "remotion";
import { body, C, Check, display, EndCard, Eyebrow, Glass, LogoMark, Photo, useP, useT, Wave } from "../brand";
import { Explainer, type Scene } from "../Explainer";

const Headline: React.FC<{ eyebrow?: string; children: React.ReactNode; top?: number }> = ({ eyebrow, children, top = 170 }) => {
  const p = useP(0, 0.6);
  return (
    <div style={{ position: "absolute", top, left: 80, right: 80, opacity: p, translate: `0 ${30 * (1 - p)}px` }}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <div style={{ marginTop: 18, fontFamily: display, fontWeight: 800, fontSize: 104, lineHeight: 1, letterSpacing: -3, color: C.text }}>{children}</div>
    </div>
  );
};

const Hook = () => {
  const p = useP(0.15, 0.9);
  const three = useP(0.9, 1.4);
  return (
    <AbsoluteFill>
      <Photo src="img/listener.jpg" style={{ position: "absolute", inset: 0 }} position="68% center" zoom={[1.15, 1.3]} />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(7,13,16,0.2) 0%, rgba(7,13,16,0.55) 45%, rgba(7,13,16,0.95) 75%)" }} />
      <div style={{ position: "absolute", left: 80, right: 80, top: 760, opacity: p, translate: `0 ${50 * (1 - p)}px` }}>
        <div style={{ fontFamily: display, fontWeight: 800, fontSize: 132, lineHeight: 0.98, letterSpacing: -4, color: C.text }}>
          Your next hit needs{" "}
          <span style={{ color: C.gold, display: "inline-block", scale: String(0.6 + 0.4 * three), opacity: three }}>3 things.</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const TheBeat = () => {
  const card = useP(0.2, 0.9);
  const play = useP(0.8, 3.6);
  const paid = useP(3.0, 3.6);
  return (
    <AbsoluteFill>
      <Headline eyebrow="01 · The beat">A beat that slaps.</Headline>
      <div style={{ position: "absolute", top: 520, left: 120, right: 120, opacity: card, translate: `0 ${80 * (1 - card)}px` }}>
        <Glass style={{ padding: 30 }}>
          <Photo src="img/rooftop.jpg" style={{ height: 420, borderRadius: 28 }} />
          <div style={{ marginTop: 26, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontFamily: display, fontWeight: 800, fontSize: 56, color: C.text }}>Golden Hour</div>
              <div style={{ fontFamily: body, fontWeight: 600, fontSize: 34, color: C.text2 }}>Afrobeats · 104 BPM</div>
            </div>
            <div style={{ fontFamily: display, fontWeight: 800, fontSize: 56, color: C.gold }}>GHS 250</div>
          </div>
          <div style={{ marginTop: 22 }}><Wave bars={48} height={90} progress={play} color={C.gold} seed={1} /></div>
        </Glass>
      </div>
      <div style={{ position: "absolute", top: 1170, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: paid, scale: String(0.8 + 0.2 * paid) }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "16px 30px", borderRadius: 999, background: "rgba(79,211,154,0.14)", border: `2px solid ${C.ok}66` }}>
          <Check size={48} /><span style={{ fontFamily: body, fontWeight: 800, fontSize: 38, color: C.ok }}>Licensed · paid with MoMo</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const TheStudio = () => {
  const card = useP(0.2, 0.9);
  const pick = useP(2.0, 2.4);
  const paid = useP(3.4, 4.0);
  const slots = ["10:00", "12:00", "14:00", "16:00", "18:00", "20:00"];
  return (
    <AbsoluteFill>
      <Headline eyebrow="02 · The studio">Book in seconds.</Headline>
      <div style={{ position: "absolute", top: 520, left: 120, right: 120, opacity: card, translate: `0 ${80 * (1 - card)}px` }}>
        <Glass style={{ padding: 30 }}>
          <Photo src="img/producer.jpg" style={{ height: 330, borderRadius: 28 }} position="60% center" />
          <div style={{ marginTop: 22, fontFamily: display, fontWeight: 800, fontSize: 50, color: C.text }}>Accra Sound Lab</div>
          <div style={{ fontFamily: body, fontWeight: 600, fontSize: 32, color: C.text2 }}>Saturday · Recording session (2h)</div>
          <div style={{ marginTop: 24, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
            {slots.map((s, i) => {
              const sel = i === 2 && pick > 0;
              const taken = i === 0 || i === 4;
              return (
                <div key={s} style={{ padding: "20px 0", textAlign: "center", borderRadius: 18, fontFamily: body, fontWeight: 800, fontSize: 36,
                  background: sel ? `linear-gradient(135deg, ${C.teal2}, ${C.teal})` : "rgba(255,255,255,0.06)", color: sel ? "#04211b" : taken ? "rgba(238,244,242,0.25)" : C.text,
                  textDecoration: taken ? "line-through" : "none", border: `2px solid ${sel ? "transparent" : C.line}`, scale: sel ? String(1 + 0.08 * Math.sin(pick * Math.PI)) : "1" }}>{s}</div>
              );
            })}
          </div>
        </Glass>
      </div>
      <div style={{ position: "absolute", top: 1170, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: paid, scale: String(0.8 + 0.2 * paid) }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "16px 30px", borderRadius: 999, background: "rgba(79,211,154,0.14)", border: `2px solid ${C.ok}66` }}>
          <Check size={48} /><span style={{ fontFamily: body, fontWeight: 800, fontSize: 38, color: C.ok }}>Deposit paid · you're booked</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const TheFinish = () => {
  const card = useP(0.2, 0.9);
  const play = useP(0.6, 4.6);
  const c1 = useP(1.4, 1.8);
  const c2 = useP(2.6, 3.0);
  const ok = useP(3.9, 4.5);
  return (
    <AbsoluteFill>
      <Headline eyebrow="03 · The finish">Approve your master.</Headline>
      <div style={{ position: "absolute", top: 560, left: 100, right: 100, opacity: card, translate: `0 ${80 * (1 - card)}px` }}>
        <Glass style={{ padding: "40px 36px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ fontFamily: display, fontWeight: 800, fontSize: 50, color: C.text }}>Higher Ground · Mix v3</div>
            <div style={{ opacity: ok, scale: String(0.5 + 0.5 * ok) }}><Check size={60} /></div>
          </div>
          <div style={{ position: "relative", marginTop: 50 }}>
            <Wave bars={56} height={150} progress={play} color={C.plum} seed={4} />
            {[{ x: 0.3, p: c1, n: "1" }, { x: 0.62, p: c2, n: "2" }].map((m) => (
              <div key={m.n} style={{ position: "absolute", top: -30, left: `${m.x * 100}%`, width: 46, height: 46, borderRadius: 46, background: C.gold, color: "#1b1305", display: "grid", placeItems: "center", fontFamily: body, fontWeight: 900, fontSize: 26, opacity: m.p, scale: String(m.p) }}>{m.n}</div>
            ))}
          </div>
          <div style={{ marginTop: 34, display: "grid", gap: 16 }}>
            {[{ p: c1, ts: "0:42", who: "Ama", text: "Lift the vocal a touch here" }, { p: c2, ts: "1:18", who: "Kofi (engineer)", text: "Done — vocal up 1.5 dB" }].map((c) => (
              <div key={c.ts} style={{ display: "flex", gap: 18, alignItems: "center", opacity: c.p, translate: `${40 * (1 - c.p)}px 0` }}>
                <span style={{ fontFamily: body, fontWeight: 800, fontSize: 30, color: C.gold, padding: "6px 14px", borderRadius: 12, background: "rgba(242,184,75,0.14)" }}>{c.ts}</span>
                <span style={{ fontFamily: body, fontWeight: 700, fontSize: 34, color: C.text }}><span style={{ color: C.teal2 }}>{c.who}:</span> {c.text}</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 30, opacity: ok, fontFamily: body, fontWeight: 800, fontSize: 38, color: C.ok }}>Approved — final master unlocked</div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Outro = () => {
  const t = useT();
  const words = [{ w: "Beats.", c: C.gold, at: 0.2 }, { w: "Studios.", c: C.teal, at: 0.75 }, { w: "Finished songs.", c: C.plum, at: 1.4 }];
  const out = useP(2.5, 3.0);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 380, left: 80, right: 80, opacity: 1 - out, display: "grid", gap: 10 }}>
        {words.map((x) => {
          const p = Math.min(1, Math.max(0, (t - x.at) / 0.45));
          return <div key={x.w} style={{ fontFamily: display, fontWeight: 800, fontSize: 130, letterSpacing: -4, color: x.c, opacity: p, translate: `0 ${40 * (1 - p)}px` }}>{x.w}</div>;
        })}
        <div style={{ marginTop: 30, opacity: Math.min(1, Math.max(0, (t - 1.9) / 0.4)) }}><LogoMark size={110} /></div>
      </div>
      {t > 2.6 && <EndCard line="Where African music gets made." cta="Join free · MoMo & card payments" start={2.6} />}
    </AbsoluteFill>
  );
};

export const anthemScenes: Scene[] = [
  { vo: "v1-1", el: <Hook />, bg: "gold" },
  { vo: "v1-2", el: <TheBeat />, bg: "gold" },
  { vo: "v1-3", el: <TheStudio />, bg: "teal" },
  { vo: "v1-4", el: <TheFinish />, bg: "plum" },
  { vo: "v1-5", el: <Outro />, bg: "gold", captions: false },
];

export const Anthem: React.FC = () => <Explainer scenes={anthemScenes} />;
