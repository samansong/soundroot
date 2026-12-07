// Video 2 — "Sell your beats, get paid on MoMo" (beatmakers).
import React from "react";
import { AbsoluteFill } from "remotion";
import { body, C, Check, display, EndCard, Eyebrow, Glass, Photo, useP, useT, Wave } from "../brand";
import { Explainer, type Scene } from "../Explainer";

const Headline: React.FC<{ eyebrow?: string; children: React.ReactNode; color?: string }> = ({ eyebrow, children, color = C.gold }) => {
  const p = useP(0, 0.6);
  return (
    <div style={{ position: "absolute", top: 170, left: 80, right: 80, opacity: p, translate: `0 ${30 * (1 - p)}px` }}>
      {eyebrow && <Eyebrow color={color}>{eyebrow}</Eyebrow>}
      <div style={{ marginTop: 18, fontFamily: display, fontWeight: 800, fontSize: 100, lineHeight: 1, letterSpacing: -3, color: C.text }}>{children}</div>
    </div>
  );
};

const Hook = () => {
  const t = useT();
  const bubbles = ["DM me for price 💬", "Send your number…", "Pay first, I'll send the WAV 🙏", "Bro, the link expired"];
  const strike = useP(2.6, 3.2);
  const big = useP(3.0, 3.7);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 260, left: 90, right: 90, display: "grid", gap: 26 }}>
        {bubbles.map((b, i) => {
          const p = Math.min(1, Math.max(0, (t - 0.15 - i * 0.45) / 0.35));
          return (
            <div key={b} style={{ justifySelf: i % 2 ? "end" : "start", maxWidth: 760, padding: "26px 34px", borderRadius: 36, borderBottomLeftRadius: i % 2 ? 36 : 8, borderBottomRightRadius: i % 2 ? 8 : 36,
              background: i % 2 ? "#1f5c4c" : "#24343a", fontFamily: body, fontWeight: 700, fontSize: 44, color: C.text, opacity: p * (1 - 0.6 * strike), scale: String(0.8 + 0.2 * p), position: "relative" }}>
              {b}
              <div style={{ position: "absolute", left: 20, right: 20, top: "50%", height: 6, borderRadius: 6, background: C.rose, scale: `${strike} 1`, transformOrigin: "left" }} />
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", top: 1000, left: 80, right: 80, opacity: big, translate: `0 ${40 * (1 - big)}px`, fontFamily: display, fontWeight: 800, fontSize: 100, lineHeight: 1, letterSpacing: -3, color: C.text }}>
        Your beats deserve <span style={{ color: C.gold }}>better.</span>
      </div>
    </AbsoluteFill>
  );
};

const Upload = () => {
  const card = useP(0.2, 0.8);
  const prog = useP(0.6, 2.2);
  const done = useP(2.3, 2.8);
  const lock = useP(3.4, 4.0);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Step 1 · Upload">Your full track stays protected.</Headline>
      <div style={{ position: "absolute", top: 560, left: 100, right: 100, opacity: card, translate: `0 ${70 * (1 - card)}px` }}>
        <Glass style={{ padding: 40 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: body, fontWeight: 700, fontSize: 36, color: C.text2 }}>
            <span>golden-hour-master.wav</span><span>{Math.round(prog * 100)}%</span>
          </div>
          <div style={{ marginTop: 18, height: 18, borderRadius: 18, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
            <div style={{ width: `${prog * 100}%`, height: "100%", background: `linear-gradient(90deg, ${C.gold2}, ${C.gold})` }} />
          </div>
          <div style={{ marginTop: 44, opacity: done, position: "relative" }}>
            <Wave bars={56} height={150} progress={1} color={C.teal} seed={2} cut={0.32} />
            <div style={{ position: "absolute", top: -14, left: "32%", height: 180, width: 4, background: C.gold, borderRadius: 4 }} />
            <div style={{ position: "absolute", top: 40, left: "40%", right: 0, display: "flex", alignItems: "center", gap: 14, opacity: lock, fontFamily: body, fontWeight: 800, fontSize: 34, color: C.text2 }}>🔒 Full track — buyers only</div>
          </div>
          <div style={{ marginTop: 30, display: "flex", gap: 16, opacity: done }}>
            <span style={{ padding: "12px 22px", borderRadius: 999, background: "rgba(63,209,179,0.14)", color: C.teal2, fontFamily: body, fontWeight: 800, fontSize: 32 }}>Tagged preview · 0:30</span>
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Prices = () => {
  const cover = useP(0.1, 0.7);
  const tiers = [{ n: "Basic", p: "GHS 120", c: C.teal, at: 2.4 }, { n: "Premium", p: "GHS 250", c: C.gold, at: 2.9 }, { n: "Unlimited", p: "GHS 600", c: C.plum, at: 3.4 }];
  const t = useT();
  return (
    <AbsoluteFill>
      <Headline eyebrow="Step 2 · Cover & prices">You set the price.</Headline>
      <div style={{ position: "absolute", top: 500, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: cover, scale: String(0.85 + 0.15 * cover), rotate: `${-4 * (1 - cover)}deg` }}>
        <Photo src="img/vocalist.jpg" style={{ width: 420, height: 420, borderRadius: 36, boxShadow: "0 40px 100px -30px rgba(0,0,0,0.9)" }} position="45% center" />
      </div>
      <div style={{ position: "absolute", top: 980, left: 70, right: 70, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20 }}>
        {tiers.map((x) => {
          const p = Math.min(1, Math.max(0, (t - x.at) / 0.4));
          return (
            <Glass key={x.n} style={{ padding: "26px 18px", textAlign: "center", borderRadius: 30, borderLeft: `6px solid ${x.c}`, opacity: p, translate: `0 ${50 * (1 - p)}px` }}>
              <div style={{ fontFamily: body, fontWeight: 800, fontSize: 32, color: C.text2 }}>{x.n}</div>
              <div style={{ marginTop: 8, fontFamily: display, fontWeight: 800, fontSize: 52, color: x.c }}>{x.p}</div>
            </Glass>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const Offers = () => {
  const card = useP(0.15, 0.7);
  const offer = useP(1.6, 2.1);
  const accept = useP(2.9, 3.3);
  const done = useP(3.6, 4.1);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Exclusive · open to offers" color={C.plum}>Let them make an offer.</Headline>
      <div style={{ position: "absolute", top: 560, left: 100, right: 100, display: "grid", gap: 26 }}>
        <Glass style={{ padding: 34, borderLeft: `8px solid ${C.plum}`, opacity: card }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontFamily: display, fontWeight: 800, fontSize: 50, color: C.text }}>Exclusive</span>
            <span style={{ padding: "10px 22px", borderRadius: 999, background: "rgba(155,123,240,0.18)", color: "#c4b2ff", fontFamily: body, fontWeight: 800, fontSize: 30 }}>Open to offers</span>
          </div>
        </Glass>
        <div style={{ justifySelf: "start", maxWidth: 780, padding: "26px 32px", borderRadius: 34, borderBottomLeftRadius: 8, background: "#24343a", opacity: offer, scale: String(0.85 + 0.15 * offer) }}>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 54, color: C.gold }}>GHS 2,500</div>
          <div style={{ fontFamily: body, fontWeight: 600, fontSize: 36, color: C.text }}>“Lead single for my EP — can we deal?”</div>
        </div>
        <div style={{ justifySelf: "end", display: "flex", alignItems: "center", gap: 20, opacity: accept, translate: `${60 * (1 - accept)}px 0` }}>
          <div style={{ padding: "24px 40px", borderRadius: 999, background: `linear-gradient(135deg, ${C.teal2}, ${C.teal})`, color: "#04211b", fontFamily: display, fontWeight: 800, fontSize: 44 }}>Accept at GHS 2,800</div>
          <div style={{ opacity: done, scale: String(done) }}><Check size={70} /></div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Money = () => {
  const card = useP(0.1, 0.6);
  const count = useP(0.5, 2.2);
  const press = useP(2.4, 2.7);
  const sent = useP(2.9, 3.4);
  const amount = Math.round(3248 * count);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Get paid">Straight to Mobile Money.</Headline>
      <div style={{ position: "absolute", top: 560, left: 100, right: 100, opacity: card }}>
        <Glass style={{ padding: 44 }}>
          <div style={{ fontFamily: body, fontWeight: 700, fontSize: 34, color: C.text2 }}>Available to pay out</div>
          <div style={{ marginTop: 6, fontFamily: display, fontWeight: 800, fontSize: 130, letterSpacing: -3, color: C.teal }}>GHS {amount.toLocaleString("en-US")}</div>
          <div style={{ marginTop: 10, fontFamily: body, fontWeight: 600, fontSize: 32, color: C.muted }}>12 sales this month</div>
          <div style={{ marginTop: 40, padding: "28px 0", textAlign: "center", borderRadius: 999, background: `linear-gradient(135deg, ${C.gold2}, ${C.gold})`, color: "#1b1305", fontFamily: display, fontWeight: 800, fontSize: 50, scale: String(1 - 0.06 * Math.sin(press * Math.PI)) }}>Cash out to MoMo</div>
          <div style={{ marginTop: 30, display: "flex", alignItems: "center", gap: 18, justifyContent: "center", opacity: sent }}>
            <Check size={54} /><span style={{ fontFamily: body, fontWeight: 800, fontSize: 38, color: C.ok }}>Sent to 024 ••• 5678</span>
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

export const beatmakerScenes: Scene[] = [
  { vo: "v2-1", el: <Hook />, bg: "plum" },
  { vo: "v2-2", el: <Upload />, bg: "teal" },
  { vo: "v2-3", el: <Prices />, bg: "gold" },
  { vo: "v2-4", el: <Offers />, bg: "plum" },
  { vo: "v2-5", el: <Money />, bg: "teal" },
  { vo: "v2-6", el: <EndCard line="Sell your beats. Get paid on MoMo." cta="Start selling today · free to join" start={0.1} />, bg: "gold", captions: false },
];

export const Beatmakers: React.FC = () => <Explainer scenes={beatmakerScenes} />;
