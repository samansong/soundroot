// Video 3 — "Your studio, fully booked" (studio owners).
import React from "react";
import { AbsoluteFill } from "remotion";
import { body, C, Check, display, EndCard, Eyebrow, Glass, useP, useT, Wave } from "../brand";
import { Explainer, type Scene } from "../Explainer";

const Headline: React.FC<{ eyebrow?: string; children: React.ReactNode; color?: string }> = ({ eyebrow, children, color = C.teal }) => {
  const p = useP(0, 0.6);
  return (
    <div style={{ position: "absolute", top: 170, left: 80, right: 80, opacity: p, translate: `0 ${30 * (1 - p)}px` }}>
      {eyebrow && <Eyebrow color={color}>{eyebrow}</Eyebrow>}
      <div style={{ marginTop: 18, fontFamily: display, fontWeight: 800, fontSize: 100, lineHeight: 1, letterSpacing: -3, color: C.text }}>{children}</div>
    </div>
  );
};

const VoiceNote: React.FC<{ len: string }> = ({ len }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "20px 28px", borderRadius: 34, background: "#1f5c4c", width: 620 }}>
    <div style={{ width: 64, height: 64, borderRadius: 64, background: C.teal2, color: "#04211b", display: "grid", placeItems: "center", fontSize: 30, fontWeight: 900 }}>▶</div>
    <div style={{ flex: 1 }}><Wave bars={26} height={50} progress={0} seed={len.length} /></div>
    <span style={{ fontFamily: body, fontWeight: 700, fontSize: 30, color: C.text2 }}>{len}</span>
  </div>
);

const Hook = () => {
  const t = useT();
  const notes = ["2:14", "0:48", "3:02", "1:37", "4:20", "0:59"];
  const clash = useP(1.0, 1.4);
  const unpaid = useP(2.0, 2.4);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 180, left: 80, right: 80, display: "flex", gap: 20 }}>
        <Glass style={{ flex: 1, padding: 26, borderColor: `${C.rose}88`, opacity: clash, scale: String(0.9 + 0.1 * clash), rotate: `${-3 * clash}deg` }}>
          <div style={{ fontFamily: body, fontWeight: 800, fontSize: 30, color: C.rose }}>⚠ Double booking</div>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 40, color: C.text }}>Sat 14:00 × 2</div>
        </Glass>
        <Glass style={{ flex: 1, padding: 26, borderColor: `${C.gold}88`, opacity: unpaid, scale: String(0.9 + 0.1 * unpaid), rotate: `${3 * unpaid}deg` }}>
          <div style={{ fontFamily: body, fontWeight: 800, fontSize: 30, color: C.gold }}>⏳ Deposit</div>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 40, color: C.text }}>"I'll send am"</div>
        </Glass>
      </div>
      <div style={{ position: "absolute", top: 470, left: 90, right: 90, display: "grid", gap: 18 }}>
        {notes.map((n, i) => {
          const p = Math.min(1, Math.max(0, (t - 2.6 - i * 0.28) / 0.3));
          return <div key={n} style={{ justifySelf: i % 2 ? "end" : "start", opacity: p, translate: `${(i % 2 ? 1 : -1) * 80 * (1 - p)}px 0`, rotate: `${(i % 2 ? 1.5 : -1.5)}deg` }}><VoiceNote len={n} /></div>;
        })}
      </div>
    </AbsoluteFill>
  );
};

const Calendar = () => {
  const grid = useP(0.2, 0.8);
  const b1 = useP(1.0, 1.4);
  const b2 = useP(1.6, 2.0);
  const clash = useP(3.6, 4.0);
  const shake = Math.sin(clash * Math.PI * 6) * 18 * (1 - clash);
  const days = ["Thu", "Fri", "Sat"];
  const hours = ["10", "12", "14", "16", "18"];
  const H = 104;
  return (
    <AbsoluteFill>
      <Headline eyebrow="Your booking page">No more double bookings.</Headline>
      <div style={{ position: "absolute", top: 520, left: 90, right: 90, opacity: grid }}>
        <Glass style={{ padding: 28 }}>
          <div style={{ display: "grid", gridTemplateColumns: "90px repeat(3, 1fr)", gap: 10, fontFamily: body, fontWeight: 800, fontSize: 30, color: C.text2 }}>
            <span />{days.map((d) => <span key={d} style={{ textAlign: "center" }}>{d}</span>)}
          </div>
          <div style={{ position: "relative", marginTop: 14, display: "grid", gridTemplateColumns: "90px repeat(3, 1fr)", gridTemplateRows: `repeat(5, ${H}px)`, gap: 0 }}>
            {hours.map((h, r) => (
              <React.Fragment key={h}>
                <span style={{ fontFamily: body, fontWeight: 700, fontSize: 28, color: C.muted, gridRow: r + 1, gridColumn: 1 }}>{h}:00</span>
                {days.map((d, c) => <div key={d} style={{ gridRow: r + 1, gridColumn: c + 2, borderTop: `2px solid ${C.line}`, borderLeft: `2px solid ${C.line}` }} />)}
              </React.Fragment>
            ))}
            <div style={{ position: "absolute", left: "calc(90px + 4px)", width: "calc((100% - 90px) / 3 - 8px)", top: H * 0 + 4, height: H * 2 - 8, borderRadius: 18, background: `linear-gradient(160deg, ${C.teal}, #1f8a76)`, padding: 14, opacity: b1, scale: String(0.8 + 0.2 * b1), fontFamily: body, fontWeight: 800, fontSize: 28, color: "#04211b" }}>Ama · Studio A</div>
            <div style={{ position: "absolute", left: "calc(90px + (100% - 90px) / 3 * 2 + 4px)", width: "calc((100% - 90px) / 3 - 8px)", top: H * 2 + 4, height: H * 2 - 8, borderRadius: 18, background: `linear-gradient(160deg, ${C.plum}, #6a4fc4)`, padding: 14, opacity: b2, scale: String(0.8 + 0.2 * b2), fontFamily: body, fontWeight: 800, fontSize: 28, color: C.text }}>Jay · Booth B</div>
            <div style={{ position: "absolute", left: "calc(90px + (100% - 90px) / 3 * 2 + 4px)", width: "calc((100% - 90px) / 3 - 8px)", top: H * 2.5, height: H * 1.6, borderRadius: 18, border: `4px dashed ${C.rose}`, background: "rgba(240,104,139,0.16)", opacity: clash > 0 ? 1 - Math.max(0, clash - 0.7) * 2 : 0, translate: `${shake}px 0`, display: "grid", placeItems: "center", fontFamily: body, fontWeight: 900, fontSize: 30, color: C.rose }}>Slot taken ✕</div>
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Deposit = () => {
  const sheet = useP(0.1, 0.6);
  const paid = useP(1.9, 2.4);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Deposits upfront">Paid before they arrive.</Headline>
      <div style={{ position: "absolute", top: 560, left: 110, right: 110, opacity: sheet, translate: `0 ${80 * (1 - sheet)}px` }}>
        <Glass style={{ padding: 44 }}>
          <div style={{ fontFamily: body, fontWeight: 700, fontSize: 34, color: C.text2 }}>Recording session · Sat 10:00</div>
          <div style={{ marginTop: 10, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontFamily: display, fontWeight: 800, fontSize: 60, color: C.text }}>Deposit (30%)</span>
            <span style={{ fontFamily: display, fontWeight: 800, fontSize: 70, color: C.gold }}>GHS 120</span>
          </div>
          <div style={{ marginTop: 30, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
            {["MTN MoMo", "Telecel Cash", "Card"].map((m, i) => (
              <div key={m} style={{ padding: "22px 0", textAlign: "center", borderRadius: 20, fontFamily: body, fontWeight: 800, fontSize: 30, background: i === 0 ? "rgba(242,184,75,0.18)" : "rgba(255,255,255,0.06)", border: `2px solid ${i === 0 ? C.gold : C.line}`, color: i === 0 ? C.gold2 : C.text2 }}>{m}</div>
            ))}
          </div>
          <div style={{ marginTop: 36, display: "flex", alignItems: "center", justifyContent: "center", gap: 20, opacity: paid, scale: String(0.7 + 0.3 * paid) }}>
            <Check size={76} /><span style={{ fontFamily: display, fontWeight: 800, fontSize: 56, color: C.ok }}>Booking confirmed</span>
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Review = () => {
  const card = useP(0.1, 0.6);
  const play = useP(0.4, 3.2);
  const c1 = useP(1.2, 1.6);
  const unlock = useP(3.9, 4.6);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Review & delivery">Feedback to the second.</Headline>
      <div style={{ position: "absolute", top: 560, left: 100, right: 100, opacity: card }}>
        <Glass style={{ padding: "40px 36px" }}>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 48, color: C.text }}>Esi — Single · Mix v2</div>
          <div style={{ position: "relative", marginTop: 50 }}>
            <Wave bars={56} height={140} progress={play} color={C.teal} seed={6} />
            <div style={{ position: "absolute", top: -30, left: "45%", width: 46, height: 46, borderRadius: 46, background: C.gold, color: "#1b1305", display: "grid", placeItems: "center", fontFamily: body, fontWeight: 900, fontSize: 26, opacity: c1, scale: String(c1) }}>1</div>
          </div>
          <div style={{ marginTop: 30, display: "flex", gap: 16, alignItems: "center", opacity: c1 }}>
            <span style={{ fontFamily: body, fontWeight: 800, fontSize: 30, color: C.gold, padding: "6px 14px", borderRadius: 12, background: "rgba(242,184,75,0.14)" }}>1:04</span>
            <span style={{ fontFamily: body, fontWeight: 700, fontSize: 34, color: C.text }}><span style={{ color: C.teal2 }}>Esi:</span> More reverb on the hook 🙏</span>
          </div>
          <div style={{ marginTop: 34, display: "flex", alignItems: "center", gap: 20, padding: "22px 26px", borderRadius: 24, background: unlock > 0.5 ? "rgba(79,211,154,0.12)" : "rgba(242,184,75,0.1)", border: `2px solid ${unlock > 0.5 ? C.ok : C.gold}66` }}>
            <span style={{ fontSize: 50 }}>{unlock > 0.5 ? "🔓" : "🔒"}</span>
            <span style={{ fontFamily: body, fontWeight: 800, fontSize: 36, color: unlock > 0.5 ? C.ok : C.gold }}>{unlock > 0.5 ? "Balance paid — master delivered" : "Master unlocks when the balance is paid"}</span>
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Outro = () => {
  const zero = useP(0.15, 0.7);
  const t = useT();
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 380, left: 80, right: 80, textAlign: "center", opacity: t < 2.6 ? zero : Math.max(0, 1 - (t - 2.6) / 0.4) }}>
        <div style={{ fontFamily: display, fontWeight: 800, fontSize: 300, lineHeight: 0.9, letterSpacing: -10, color: C.teal, scale: String(0.7 + 0.3 * zero) }}>0%</div>
        <div style={{ marginTop: 20, fontFamily: display, fontWeight: 800, fontSize: 76, color: C.text }}>commission on your own clients</div>
      </div>
      {t > 2.7 && <EndCard line="Your studio, fully booked." cta="Set up your studio free" start={2.7} />}
    </AbsoluteFill>
  );
};

export const studioScenes: Scene[] = [
  { vo: "v3-1", el: <Hook />, bg: "plum" },
  { vo: "v3-2", el: <Calendar />, bg: "teal" },
  { vo: "v3-3", el: <Deposit />, bg: "gold" },
  { vo: "v3-4", el: <Review />, bg: "teal" },
  { vo: "v3-5", el: <Outro />, bg: "teal", captions: false },
];

export const Studios: React.FC = () => <Explainer scenes={studioScenes} />;
