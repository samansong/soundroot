// Video 5 — "Open to offers: exclusives your way" (beatmakers).
import React from "react";
import { AbsoluteFill } from "remotion";
import { body, C, Check, display, EndCard, Glass, Headline, Photo, Pill, stagger, useP, useT } from "../brand";
import { Explainer, type Scene } from "../Explainer";

const Hook = () => {
  const t = useT();
  const guesses = ["1,000", "5,000", "500", "20,000", "2,000"];
  const g = guesses[Math.min(guesses.length - 1, Math.floor(Math.max(0, t - 0.4) / 0.4))];
  const box = useP(0.1, 0.6);
  const no = useP(2.4, 2.8);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 260, left: 80, right: 80, fontFamily: display, fontWeight: 800, fontSize: 108, lineHeight: 1, letterSpacing: -3, color: C.text, opacity: box }}>
        Exclusive price<span style={{ color: C.plum }}>?</span>
      </div>
      <div style={{ position: "absolute", top: 560, left: 120, right: 120, opacity: box, scale: String(0.9 + 0.1 * box) }}>
        <Glass style={{ padding: "40px 44px", borderColor: no > 0 ? `${C.rose}aa` : undefined }}>
          <div style={{ fontFamily: body, fontWeight: 700, fontSize: 32, color: C.text2 }}>Exclusive licence · price</div>
          <div style={{ marginTop: 10, fontFamily: display, fontWeight: 800, fontSize: 120, letterSpacing: -3, color: no > 0 ? C.muted : C.text, textDecoration: no > 0 ? "line-through" : "none", textDecorationColor: C.rose }}>GHS {g}<span style={{ color: C.plum }}>?</span></div>
        </Glass>
      </div>
      <div style={{ position: "absolute", top: 980, left: 0, right: 0, textAlign: "center", opacity: no, scale: String(0.7 + 0.3 * no), fontFamily: display, fontWeight: 800, fontSize: 84, color: C.rose }}>Don't guess.</div>
    </AbsoluteFill>
  );
};

const Toggle = () => {
  const card = useP(0.1, 0.6);
  const on = useP(1.2, 1.6);
  const note = useP(2.0, 2.5);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Exclusive licence" color={C.plum}>Open it to offers.</Headline>
      <div style={{ position: "absolute", top: 480, left: 100, right: 100, opacity: card, translate: `0 ${60 * (1 - card)}px` }}>
        <Glass style={{ padding: 30 }}>
          <div style={{ display: "flex", gap: 26, alignItems: "center" }}>
            <Photo src="img/rooftop.jpg" style={{ width: 180, height: 180, borderRadius: 26 }} />
            <div>
              <div style={{ fontFamily: display, fontWeight: 800, fontSize: 50, color: C.text }}>Kente Nights</div>
              <div style={{ fontFamily: body, fontWeight: 600, fontSize: 30, color: C.text2 }}>Afrobeats · 100 BPM</div>
            </div>
          </div>
          <div style={{ marginTop: 30, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "24px 28px", borderRadius: 24, background: "rgba(255,255,255,0.05)", border: `2px solid ${on > 0.5 ? `${C.plum}aa` : C.line}` }}>
            <span style={{ fontFamily: body, fontWeight: 800, fontSize: 38, color: C.text }}>Open to offers</span>
            <div style={{ width: 130, height: 70, borderRadius: 70, background: on > 0.5 ? C.plum : "rgba(255,255,255,0.16)", position: "relative" }}>
              <div style={{ position: "absolute", top: 7, left: 7 + 60 * on, width: 56, height: 56, borderRadius: 56, background: C.text }} />
            </div>
          </div>
          <div style={{ marginTop: 22, opacity: note, fontFamily: body, fontWeight: 700, fontSize: 32, color: "#c4b2ff" }}>No fixed price — artists send you an offer.</div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Inbox = () => {
  const t = useT();
  const offers = [{ who: "Ama K.", amt: "GHS 1,800", msg: "For my debut single 🙏" }, { who: "Nii Sound", amt: "GHS 2,500", msg: "Lead single for my EP — can we deal?" }, { who: "Efua B.", amt: "GHS 2,200", msg: "Love this one. Open to talk." }];
  return (
    <AbsoluteFill>
      <Headline eyebrow="Your dashboard · Offers" color={C.plum}>Real offers, real artists.</Headline>
      <div style={{ position: "absolute", top: 520, left: 90, right: 90, display: "grid", gap: 20 }}>
        {offers.map((o, i) => {
          const p = stagger(t, 0.7 + i * 0.6);
          return (
            <Glass key={o.who} style={{ padding: "24px 30px", borderLeft: `8px solid ${C.plum}`, opacity: p, translate: `${80 * (1 - p)}px 0` }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span style={{ fontFamily: body, fontWeight: 800, fontSize: 32, color: C.text2 }}>{o.who}</span>
                <span style={{ fontFamily: display, fontWeight: 800, fontSize: 50, color: C.gold }}>{o.amt}</span>
              </div>
              <div style={{ marginTop: 6, fontFamily: body, fontWeight: 600, fontSize: 32, color: C.text }}>“{o.msg}”</div>
            </Glass>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const Respond = () => {
  const t = useT();
  const card = useP(0.1, 0.5);
  const counter = useP(1.4, 1.8);
  const typed = "2,800".slice(0, Math.floor(Math.max(0, t - 1.8) * 10));
  const press = useP(2.8, 3.1);
  const paid = useP(4.0, 4.5);
  return (
    <AbsoluteFill>
      <Headline eyebrow="You decide" color={C.plum}>Accept, set your price, or pass.</Headline>
      <div style={{ position: "absolute", top: 560, left: 100, right: 100, opacity: card }}>
        <Glass style={{ padding: 34 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontFamily: body, fontWeight: 800, fontSize: 32, color: C.text2 }}>Nii Sound offered</span>
            <span style={{ fontFamily: display, fontWeight: 800, fontSize: 54, color: C.gold }}>GHS 2,500</span>
          </div>
          <div style={{ marginTop: 26, display: "flex", alignItems: "center", gap: 16, padding: "18px 24px", borderRadius: 20, background: "rgba(255,255,255,0.06)", border: `2px solid ${counter > 0 ? C.teal : C.line}`, opacity: 0.4 + 0.6 * counter }}>
            <span style={{ fontFamily: body, fontWeight: 700, fontSize: 32, color: C.text2 }}>Your price</span>
            <span style={{ fontFamily: display, fontWeight: 800, fontSize: 46, color: C.text }}>GHS {typed}<span style={{ color: C.teal, opacity: t > 1.6 && t < 2.9 && Math.sin(t * 10) > 0 ? 1 : 0 }}>|</span></span>
          </div>
          <div style={{ marginTop: 22, display: "flex", gap: 16 }}>
            <div style={{ flex: 2, padding: "22px 0", textAlign: "center", borderRadius: 999, background: `linear-gradient(135deg, ${C.teal2}, ${C.teal})`, color: "#04211b", fontFamily: display, fontWeight: 800, fontSize: 38, scale: String(1 - 0.06 * Math.sin(press * Math.PI)) }}>Accept at GHS 2,800</div>
            <div style={{ flex: 1, padding: "22px 0", textAlign: "center", borderRadius: 999, border: `2px solid ${C.line}`, color: C.text2, fontFamily: display, fontWeight: 800, fontSize: 38, opacity: 1 - 0.6 * press }}>Decline</div>
          </div>
        </Glass>
      </div>
      <div style={{ position: "absolute", top: 1170, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: paid, scale: String(0.8 + 0.2 * paid) }}>
        <Pill size={38} color={C.ok} bg="rgba(79,211,154,0.14)"><Check size={46} /> Paid · exclusive sold</Pill>
      </div>
    </AbsoluteFill>
  );
};

export const offersScenes: Scene[] = [
  { vo: "v5-1", el: <Hook />, bg: "plum", captions: false },
  { vo: "v5-2", el: <Toggle />, bg: "plum" },
  { vo: "v5-3", el: <Inbox />, bg: "gold" },
  { vo: "v5-4", el: <Respond />, bg: "teal" },
  { vo: "v5-5", el: <EndCard line="Exclusives, your way." cta="Open to offers · free to join" start={0.1} />, bg: "plum", captions: false },
];

export const OpenToOffers: React.FC = () => <Explainer scenes={offersScenes} music="music/bed-alt.mp3" />;
