// Video 7 — "Licences without the confusion" (artists). Terms shown up front; PDF locked to the version bought.
import React from "react";
import { AbsoluteFill } from "remotion";
import { body, C, Check, display, EndCard, Glass, Headline, Photo, Pill, stagger, useP, useT } from "../brand";
import { Explainer, type Scene } from "../Explainer";

const Row: React.FC<{ k: string; v: string; p: number; hi?: boolean }> = ({ k, v, p, hi }) => (
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "14px 0", borderTop: `2px solid ${C.line}`, opacity: p, translate: `${30 * (1 - p)}px 0` }}>
    <span style={{ fontFamily: body, fontWeight: 700, fontSize: 32, color: C.text2 }}>{k}</span>
    <span style={{ fontFamily: display, fontWeight: 800, fontSize: 38, color: hi ? C.gold : C.text }}>{v}</span>
  </div>
);

const Hook = () => {
  const t = useT();
  const chips = [{ n: "Basic", c: C.teal, x: -110, y: 0, r: -6 }, { n: "Premium", c: C.gold, x: 190, y: 150, r: 5 }, { n: "Exclusive", c: C.plum, x: -30, y: 310, r: -3 }];
  const q = useP(2.4, 3.0);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 330, left: 0, right: 0, height: 500 }}>
        {chips.map((c, i) => {
          const p = stagger(t, 0.2 + i * 0.55);
          return (
            <div key={c.n} style={{ position: "absolute", left: "50%", top: c.y, translate: `calc(-50% + ${c.x}px) ${Math.sin(t * 2 + i) * 10}px`, rotate: `${c.r}deg`, opacity: p, scale: String(0.6 + 0.4 * p) }}>
              <Glass style={{ padding: "26px 46px", borderRadius: 999, borderColor: `${c.c}99` }}>
                <span style={{ fontFamily: display, fontWeight: 800, fontSize: 64, color: c.c }}>{c.n}<span style={{ color: C.text2 }}>?</span></span>
              </Glass>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", top: 960, left: 80, right: 80, opacity: q, translate: `0 ${40 * (1 - q)}px`, fontFamily: display, fontWeight: 800, fontSize: 100, lineHeight: 1, letterSpacing: -3, color: C.text }}>
        What do you <span style={{ color: C.gold }}>actually get?</span>
      </div>
    </AbsoluteFill>
  );
};

const Terms = () => {
  const t = useT();
  const card = useP(0.2, 0.7);
  const rows = [["Files", "MP3 + WAV"], ["Streams", "500,000"], ["Music videos", "3"], ["Term", "3 years"], ["Credit", "Prod. by Kojo Beats"]];
  return (
    <AbsoluteFill>
      <Headline eyebrow="Terms up front">Read it before you buy.</Headline>
      <div style={{ position: "absolute", top: 520, left: 100, right: 100, opacity: card, translate: `0 ${60 * (1 - card)}px` }}>
        <Glass style={{ padding: "34px 40px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 22, marginBottom: 14 }}>
            <Photo src="img/rooftop.jpg" style={{ width: 110, height: 110, borderRadius: 22 }} />
            <div>
              <div style={{ fontFamily: display, fontWeight: 800, fontSize: 46, color: C.text }}>Premium licence</div>
              <div style={{ fontFamily: body, fontWeight: 600, fontSize: 30, color: C.text2 }}>Kente Nights · GHS 250</div>
            </div>
          </div>
          {rows.map(([k, v], i) => <Row key={k} k={k} v={v} p={stagger(t, 1.6 + i * 0.6)} hi={i === 0} />)}
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Compare = () => {
  const t = useT();
  const tiers = [
    { n: "Basic", c: C.teal, at: 0.3, rows: [["Files", "MP3"], ["Streams", "100k"], ["Videos", "1"]] },
    { n: "Premium", c: C.gold, at: 2.2, rows: [["Files", "MP3 + WAV"], ["Streams", "500k"], ["Videos", "3"]] },
  ];
  const note = useP(3.6, 4.2);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Basic vs premium">More room to grow.</Headline>
      <div style={{ position: "absolute", top: 520, left: 70, right: 70, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        {tiers.map((x, i) => {
          const p = stagger(t, x.at, 0.5);
          return (
            <Glass key={x.n} style={{ padding: "30px 28px", borderTop: `8px solid ${x.c}`, opacity: p, translate: `0 ${60 * (1 - p)}px`, scale: i === 1 ? String(1 + 0.03 * p) : "1" }}>
              <div style={{ fontFamily: display, fontWeight: 800, fontSize: 52, color: x.c }}>{x.n}</div>
              {x.rows.map(([k, v]) => (
                <div key={k} style={{ marginTop: 22 }}>
                  <div style={{ fontFamily: body, fontWeight: 700, fontSize: 28, color: C.muted }}>{k}</div>
                  <div style={{ fontFamily: display, fontWeight: 800, fontSize: 44, color: C.text }}>{v}</div>
                </div>
              ))}
            </Glass>
          );
        })}
      </div>
      <div style={{ position: "absolute", top: 1180, left: 80, right: 80, textAlign: "center", opacity: note, fontFamily: body, fontWeight: 700, fontSize: 30, color: C.muted }}>Example terms · each producer sets their own</div>
    </AbsoluteFill>
  );
};

const Exclusive = () => {
  const card = useP(0.1, 0.6);
  const gone = useP(2.4, 3.2);
  const grid = ["Golden Hour", "Kente Nights", "Osu Drive", "Accra Rain"];
  return (
    <AbsoluteFill>
      <Headline eyebrow="Exclusive" color={C.plum}>Yours alone.</Headline>
      <div style={{ position: "absolute", top: 470, left: 90, right: 90, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, opacity: card }}>
        {grid.map((g, i) => {
          const sold = i === 1;
          return (
            <Glass key={g} style={{ padding: 22, opacity: sold ? 1 - 0.75 * gone : 1, scale: sold ? String(1 - 0.12 * gone) : "1", borderColor: sold ? `${C.plum}aa` : undefined, position: "relative" }}>
              <div style={{ height: 170, borderRadius: 20, background: `linear-gradient(135deg, ${[C.gold, C.plum, C.teal, C.clay][i]}aa, ${C.ink3})` }} />
              <div style={{ marginTop: 14, fontFamily: display, fontWeight: 800, fontSize: 36, color: C.text }}>{g}</div>
              {sold && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", opacity: gone }}><Pill size={30} color="#1b1305" bg={C.gold}>Sold exclusively</Pill></div>}
            </Glass>
          );
        })}
      </div>
      <div style={{ position: "absolute", top: 1180, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: gone }}>
        <Pill size={36} color="#c4b2ff" bg="rgba(155,123,240,0.18)">Off the store · no one else can buy it</Pill>
      </div>
    </AbsoluteFill>
  );
};

const Pdf = () => {
  const doc = useP(0.2, 0.8);
  const stamp = useP(3.0, 3.4);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Your licence PDF" color={C.teal}>The terms you keep.</Headline>
      <div style={{ position: "absolute", top: 500, left: 150, right: 150, opacity: doc, translate: `0 ${70 * (1 - doc)}px`, rotate: `${-2 * (1 - doc)}deg` }}>
        <div style={{ background: "#f4f1ea", borderRadius: 26, padding: "44px 46px", boxShadow: "0 50px 120px -30px rgba(0,0,0,0.9)", position: "relative" }}>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 44, color: C.ink }}>Licence agreement</div>
          <div style={{ fontFamily: body, fontWeight: 700, fontSize: 28, color: "#5a6a66", marginTop: 6 }}>Kente Nights · Premium · version 2</div>
          {[0.9, 0.75, 0.85, 0.6, 0.8, 0.7].map((w, i) => <div key={i} style={{ marginTop: i ? 18 : 34, height: 16, width: `${w * 100}%`, borderRadius: 8, background: "#d9d3c6" }} />)}
          <div style={{ marginTop: 34, display: "flex", justifyContent: "space-between", fontFamily: body, fontWeight: 800, fontSize: 26, color: "#5a6a66" }}><span>Buyer: Ama K.</span><span>Prod. by Kojo Beats</span></div>
          <div style={{ position: "absolute", right: 34, top: 150, rotate: "-12deg", opacity: stamp, scale: String(1.6 - 0.6 * stamp), border: `6px solid ${C.ok}`, color: "#1c8a5d", borderRadius: 18, padding: "10px 20px", fontFamily: display, fontWeight: 800, fontSize: 40 }}>LOCKED TO v2</div>
        </div>
      </div>
      <div style={{ position: "absolute", top: 1180, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: stamp }}>
        <Pill size={36} color={C.ok} bg="rgba(79,211,154,0.14)"><Check size={44} /> Later edits never change your deal</Pill>
      </div>
    </AbsoluteFill>
  );
};

export const licenceScenes: Scene[] = [
  { vo: "v7-1", el: <Hook />, bg: "gold", captions: false },
  { vo: "v7-2", el: <Terms />, bg: "gold" },
  { vo: "v7-3", el: <Compare />, bg: "teal" },
  { vo: "v7-4", el: <Exclusive />, bg: "plum" },
  { vo: "v7-5", el: <Pdf />, bg: "teal" },
  { vo: "v7-6", el: <EndCard line="Licences without the confusion." cta="Browse beats · free to join" start={0.1} />, bg: "gold", captions: false },
];

export const Licences: React.FC = () => <Explainer scenes={licenceScenes} />;
