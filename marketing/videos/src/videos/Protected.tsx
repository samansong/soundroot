// Video 9 — "Your beats are protected" (beatmakers). Tagged 30 s previews, locked files, producer credit.
import React from "react";
import { AbsoluteFill } from "remotion";
import { body, C, Check, display, EndCard, Glass, Headline, Mark, Pill, stagger, useP, useT, Wave } from "../brand";
import { Explainer, type Scene } from "../Explainer";

const Hook = () => {
  const a = useP(0.2, 0.7);
  const arrow = useP(1.6, 2.2);
  const b = useP(2.0, 2.6);
  const stamp = useP(4.0, 4.4);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 230, left: 100, right: 100, opacity: a, translate: `0 ${40 * (1 - a)}px` }}>
        <Glass style={{ padding: 30 }}>
          <div style={{ fontFamily: body, fontWeight: 800, fontSize: 30, color: C.text2 }}>Your beat · posted online</div>
          <div style={{ marginTop: 18 }}><Wave bars={44} height={110} progress={1} color={C.gold} seed={2} /></div>
        </Glass>
      </div>
      <div style={{ position: "absolute", top: 540, left: 0, right: 0, textAlign: "center", fontSize: 90, color: C.rose, opacity: arrow, translate: `0 ${-30 * (1 - arrow)}px` }}>↓</div>
      <div style={{ position: "absolute", top: 680, left: 100, right: 100, opacity: b, translate: `0 ${40 * (1 - b)}px` }}>
        <Glass style={{ padding: 30, borderColor: `${C.rose}88`, position: "relative" }}>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 46, color: C.text }}>"Big Vibes" — Someone Else</div>
          <div style={{ fontFamily: body, fontWeight: 700, fontSize: 30, color: C.text2 }}>1.2M streams · Prod. by ???</div>
          <div style={{ position: "absolute", right: 30, top: -30, rotate: "10deg", opacity: stamp, scale: String(1.6 - 0.6 * stamp), border: `6px solid ${C.rose}`, color: C.rose, borderRadius: 16, padding: "8px 22px", fontFamily: display, fontWeight: 800, fontSize: 48, background: "rgba(7,13,16,0.85)" }}>UNPAID</div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Preview = () => {
  const t = useT();
  const card = useP(0.1, 0.6);
  const play = Math.min(1, Math.max(0, (t - 0.5) / 3.2));
  const tags = [0.3, 0.6, 0.9]; // chime every ~9 s
  return (
    <AbsoluteFill>
      <Headline eyebrow="What buyers hear">A tagged 30-second preview.</Headline>
      <div style={{ position: "absolute", top: 560, left: 90, right: 90, opacity: card }}>
        <Glass style={{ padding: "36px 34px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: body, fontWeight: 800, fontSize: 32, color: C.text2 }}><span>Kente Nights · preview</span><span style={{ color: C.gold }}>0:{String(Math.floor(play * 30)).padStart(2, "0")} / 0:30</span></div>
          <div style={{ position: "relative", marginTop: 46 }}>
            <Wave bars={52} height={150} progress={play} color={C.gold} seed={8} />
            {tags.map((x, i) => {
              const p = stagger(t, 0.5 + x * 3.2, 0.25);
              return <div key={i} style={{ position: "absolute", left: `${x * 100}%`, top: -44, translate: "-50% 0", opacity: p, scale: String(0.6 + 0.4 * p), display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 999, background: "rgba(7,13,16,0.9)", border: `2px solid ${C.gold}88` }}><Mark size={30} /><span style={{ fontFamily: body, fontWeight: 800, fontSize: 22, color: C.gold2 }}>tag</span></div>;
            })}
          </div>
          <div style={{ marginTop: 30, display: "flex", gap: 14 }}>
            <Pill size={28}>SoundzRoot chime every 9 s</Pill><Pill size={28} color={C.gold2} bg="rgba(242,184,75,0.14)">30 s only</Pill>
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Locked = () => {
  const t = useT();
  const files = [{ n: "Kente Nights (Master).wav", s: "48 MB" }, { n: "Kente Nights (Stems).zip", s: "212 MB" }];
  const paid = useP(2.6, 3.0);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Your files" color={C.teal}>Locked until they pay.</Headline>
      <div style={{ position: "absolute", top: 520, left: 90, right: 90, display: "grid", gap: 20 }}>
        {files.map((f, i) => {
          const p = stagger(t, 0.3 + i * 0.4);
          return (
            <Glass key={f.n} style={{ padding: "26px 30px", display: "flex", alignItems: "center", gap: 22, opacity: p, translate: `0 ${40 * (1 - p)}px`, borderColor: paid > 0 ? `${C.ok}88` : undefined }}>
              <div style={{ width: 76, height: 76, borderRadius: 20, display: "grid", placeItems: "center", fontSize: 40, background: paid > 0 ? "rgba(79,211,154,0.18)" : "rgba(255,255,255,0.08)" }}>{paid > 0.5 ? "🔓" : "🔒"}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: display, fontWeight: 800, fontSize: 36, color: C.text }}>{f.n}</div>
                <div style={{ fontFamily: body, fontWeight: 700, fontSize: 28, color: C.text2 }}>{f.s} · {paid > 0.5 ? "delivered to buyer" : "buyers only"}</div>
              </div>
            </Glass>
          );
        })}
      </div>
      <div style={{ position: "absolute", top: 1020, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: paid, scale: String(0.8 + 0.2 * paid) }}>
        <Pill size={38} color={C.ok} bg="rgba(79,211,154,0.14)"><Check size={46} /> Payment received · files unlocked</Pill>
      </div>
    </AbsoluteFill>
  );
};

const Credit = () => {
  const doc = useP(0.1, 0.6);
  const hi = useP(1.6, 2.3);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Every sale" color={C.gold}>Your name on it.</Headline>
      <div style={{ position: "absolute", top: 520, left: 120, right: 120, opacity: doc, translate: `0 ${60 * (1 - doc)}px` }}>
        <div style={{ background: "#f4f1ea", borderRadius: 26, padding: "40px 44px", boxShadow: "0 50px 120px -30px rgba(0,0,0,0.9)" }}>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 40, color: C.ink }}>Licence agreement · §4 Credit</div>
          {[0.85, 0.7].map((w, i) => <div key={i} style={{ marginTop: i ? 16 : 30, height: 14, width: `${w * 100}%`, borderRadius: 7, background: "#d9d3c6" }} />)}
          <div style={{ marginTop: 26, padding: "16px 18px", borderRadius: 14, fontFamily: body, fontWeight: 800, fontSize: 34, lineHeight: 1.3, color: C.ink, background: `linear-gradient(90deg, rgba(242,184,75,0.55) ${hi * 100}%, transparent ${hi * 100}%)` }}>
            Credit "Prod. by Kojo Beats" in titles and metadata
          </div>
          {[0.8, 0.6].map((w, i) => <div key={i} style={{ marginTop: 16, height: 14, width: `${w * 100}%`, borderRadius: 7, background: "#d9d3c6" }} />)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const protectedScenes: Scene[] = [
  { vo: "v9-1", el: <Hook />, bg: "plum" },
  { vo: "v9-2", el: <Preview />, bg: "gold" },
  { vo: "v9-3", el: <Locked />, bg: "teal" },
  { vo: "v9-4", el: <Credit />, bg: "gold" },
  { vo: "v9-5", el: <EndCard line="Your beats, protected." cta="Sell your beats · free to join" start={0.1} />, bg: "plum", captions: false },
];

export const Protected: React.FC = () => <Explainer scenes={protectedScenes} />;
