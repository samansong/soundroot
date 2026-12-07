// Video 8 — "Stop chasing deposits" (studios). 15-minute holds, MoMo/card deposits, studio-set policy.
import React from "react";
import { AbsoluteFill } from "remotion";
import { body, C, Check, display, EndCard, Glass, Headline, Pill, stagger, useP, useT } from "../brand";
import { Explainer, type Scene } from "../Explainer";

const Hook = () => {
  const t = useT();
  const msg = useP(0.1, 0.5);
  const seen = useP(1.6, 1.9);
  const nothing = useP(2.8, 3.3);
  const dots = Math.floor(t * 3) % 4;
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 300, left: 90, right: 90, display: "grid", gap: 20 }}>
        <div style={{ justifySelf: "start", maxWidth: 820, padding: "28px 34px", borderRadius: 36, borderBottomLeftRadius: 8, background: "#24343a", fontFamily: body, fontWeight: 700, fontSize: 46, color: C.text, opacity: msg, scale: String(0.85 + 0.15 * msg) }}>
          I'm coming, I'll send the deposit 🙏
        </div>
        <div style={{ justifySelf: "start", fontFamily: body, fontWeight: 700, fontSize: 30, color: C.muted, opacity: seen }}>Seen · Friday 9:14 pm</div>
        <div style={{ justifySelf: "end", padding: "22px 34px", borderRadius: 36, borderBottomRightRadius: 8, background: "#1f5c4c", fontFamily: body, fontWeight: 800, fontSize: 46, color: C.text, opacity: seen }}>{"Bro?" + ".".repeat(dots)}</div>
      </div>
      <div style={{ position: "absolute", top: 820, left: 80, right: 80, opacity: nothing, translate: `0 ${40 * (1 - nothing)}px`, fontFamily: display, fontWeight: 800, fontSize: 120, lineHeight: 1, letterSpacing: -4, color: C.text }}>
        Then… <span style={{ color: C.rose }}>nothing.</span>
      </div>
    </AbsoluteFill>
  );
};

const Hold = () => {
  const t = useT();
  const card = useP(0.1, 0.6);
  // Clock runs fast for effect: 15:00 counts down over the scene.
  const left = Math.max(0, 15 * 60 - Math.max(0, t - 0.6) * 150);
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(Math.floor(left % 60)).padStart(2, "0");
  const frac = left / 900;
  const R = 150, L = 2 * Math.PI * R;
  return (
    <AbsoluteFill>
      <Headline eyebrow="15-minute hold" color={C.teal}>Pay to keep the slot.</Headline>
      <div style={{ position: "absolute", top: 500, left: 110, right: 110, opacity: card, translate: `0 ${60 * (1 - card)}px` }}>
        <Glass style={{ padding: 40, display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ fontFamily: body, fontWeight: 800, fontSize: 32, color: C.text2 }}>Sat 14:00 · Recording (2h) · held for you</div>
          <div style={{ position: "relative", width: 360, height: 360, marginTop: 30 }}>
            <svg width={360} height={360} viewBox="0 0 360 360" style={{ rotate: "-90deg" }}>
              <circle cx={180} cy={180} r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={22} />
              <circle cx={180} cy={180} r={R} fill="none" stroke={frac < 0.35 ? C.rose : C.teal} strokeWidth={22} strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - frac)} />
            </svg>
            <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontFamily: display, fontWeight: 800, fontSize: 96, color: C.text }}>{mm}:{ss}</div>
          </div>
          <div style={{ marginTop: 26, fontFamily: body, fontWeight: 700, fontSize: 32, color: C.muted }}>Unpaid holds release automatically</div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Pay = () => {
  const set = useP(0.2, 0.7);
  const pct = Math.round(20 + 10 * useP(1.0, 2.0));
  const pay = useP(2.6, 3.1);
  const pick = useP(3.6, 3.9);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Your rules" color={C.gold}>You set the deposit.</Headline>
      <div style={{ position: "absolute", top: 480, left: 90, right: 90, display: "grid", gap: 24 }}>
        <Glass style={{ padding: 32, opacity: set }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontFamily: body, fontWeight: 800, fontSize: 32, color: C.text2 }}>Deposit</span>
            <span style={{ fontFamily: display, fontWeight: 800, fontSize: 56, color: C.gold }}>{pct}%</span>
          </div>
          <div style={{ marginTop: 16, height: 16, borderRadius: 16, background: "rgba(255,255,255,0.08)", position: "relative" }}>
            <div style={{ width: `${pct}%`, height: "100%", borderRadius: 16, background: `linear-gradient(90deg, ${C.gold2}, ${C.gold})` }} />
            <div style={{ position: "absolute", top: -12, left: `calc(${pct}% - 20px)`, width: 40, height: 40, borderRadius: 40, background: C.text }} />
          </div>
          <div style={{ marginTop: 26, fontFamily: body, fontWeight: 600, fontSize: 28, color: C.text2, lineHeight: 1.35 }}>Cancellation policy: free up to 24 hours before. Deposits non-refundable after that.</div>
        </Glass>
        <Glass style={{ padding: 32, opacity: pay, translate: `0 ${50 * (1 - pay)}px` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontFamily: body, fontWeight: 800, fontSize: 32, color: C.text2 }}>Artist pays now</span>
            <span style={{ fontFamily: display, fontWeight: 800, fontSize: 52, color: C.text }}>GHS 120</span>
          </div>
          <div style={{ marginTop: 20, display: "flex", gap: 14 }}>
            {["MTN MoMo", "Telecel Cash", "Card"].map((m, i) => (
              <div key={m} style={{ flex: 1, padding: "18px 0", textAlign: "center", borderRadius: 18, fontFamily: body, fontWeight: 800, fontSize: 28, background: i === 0 && pick > 0 ? "rgba(242,184,75,0.2)" : "rgba(255,255,255,0.06)", border: `2px solid ${i === 0 && pick > 0 ? C.gold : C.line}`, color: i === 0 && pick > 0 ? C.gold2 : C.text2 }}>{m}</div>
            ))}
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Calendar = () => {
  const t = useT();
  const items = [{ d: "Thu 10:00", who: "Ama · Studio A" }, { d: "Fri 16:00", who: "Jay · Booth B" }, { d: "Sat 12:00", who: "Efua · Studio A" }, { d: "Sat 18:00", who: "Nii · Mix session" }];
  return (
    <AbsoluteFill>
      <Headline eyebrow="This week" color={C.ok}>No deposit, no booking.</Headline>
      <div style={{ position: "absolute", top: 500, left: 90, right: 90 }}>
        <Glass style={{ padding: 30, display: "grid", gap: 16 }}>
          {items.map((x, i) => {
            const p = stagger(t, 0.4 + i * 0.35);
            const paid = stagger(t, 1.8 + i * 0.4, 0.3);
            return (
              <div key={x.d} style={{ display: "flex", alignItems: "center", gap: 20, padding: "18px 22px", borderRadius: 22, background: "rgba(255,255,255,0.05)", border: `2px solid ${C.line}`, opacity: p, translate: `${-50 * (1 - p)}px 0` }}>
                <span style={{ width: 200, fontFamily: display, fontWeight: 800, fontSize: 36, color: C.text }}>{x.d}</span>
                <span style={{ flex: 1, fontFamily: body, fontWeight: 700, fontSize: 30, color: C.text2 }}>{x.who}</span>
                <div style={{ opacity: paid, scale: String(paid) }}><Pill size={26} color="#04211b" bg={C.ok}>Deposit paid</Pill></div>
              </div>
            );
          })}
        </Glass>
      </div>
      <div style={{ position: "absolute", top: 1170, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: stagger(t, 3.4, 0.5) }}>
        <Pill size={36} color={C.ok} bg="rgba(79,211,154,0.14)"><Check size={44} /> Every session on your calendar is paid</Pill>
      </div>
    </AbsoluteFill>
  );
};

export const depositScenes: Scene[] = [
  { vo: "v8-1", el: <Hook />, bg: "teal", captions: false },
  { vo: "v8-2", el: <Hold />, bg: "teal" },
  { vo: "v8-3", el: <Pay />, bg: "gold" },
  { vo: "v8-4", el: <Calendar />, bg: "plum" },
  { vo: "v8-5", el: <EndCard line="Stop chasing deposits." cta="Set up your studio free" start={0.1} />, bg: "teal", captions: false },
];

export const Deposits: React.FC = () => <Explainer scenes={depositScenes} music="music/bed-alt.mp3" />;
