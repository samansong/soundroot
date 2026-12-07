// Video 4 — "From beat to master" (artists). Lyrics → beat → studio → mixes → approved master.
import React from "react";
import { AbsoluteFill } from "remotion";
import { body, C, Check, display, EndCard, Glass, Headline, Photo, Pill, stagger, useP, useT, Wave } from "../brand";
import { Explainer, type Scene } from "../Explainer";

const Hook = () => {
  const t = useT();
  const title = useP(0.1, 0.7);
  const rows = [{ n: "Lyrics", done: true }, { n: "Beat" }, { n: "Studio" }, { n: "Master" }];
  return (
    <AbsoluteFill>
      <Photo src="img/vocalist.jpg" style={{ position: "absolute", inset: 0, opacity: 0.55 }} position="40% center" zoom={[1.1, 1.22]} />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(7,13,16,0.35), rgba(7,13,16,0.92) 60%)" }} />
      <div style={{ position: "absolute", top: 230, left: 80, right: 80, opacity: title, translate: `0 ${40 * (1 - title)}px`, fontFamily: display, fontWeight: 800, fontSize: 120, lineHeight: 0.98, letterSpacing: -4, color: C.text }}>
        Got the <span style={{ color: C.gold }}>lyrics?</span>
      </div>
      <div style={{ position: "absolute", top: 560, left: 80, right: 80, display: "grid", gap: 22 }}>
        {rows.map((r, i) => {
          const p = stagger(t, 0.6 + i * 0.35);
          return (
            <Glass key={r.n} style={{ padding: "26px 34px", display: "flex", alignItems: "center", gap: 26, opacity: p, translate: `${-60 * (1 - p)}px 0` }}>
              {r.done ? <Check size={58} /> : <div style={{ width: 58, height: 58, borderRadius: 58, border: `4px dashed ${C.muted}` }} />}
              <span style={{ fontFamily: display, fontWeight: 800, fontSize: 52, color: r.done ? C.text : C.text2 }}>{r.n}</span>
            </Glass>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const FindBeat = () => {
  const t = useT();
  const query = "afrobeats 100 bpm";
  const typed = query.slice(0, Math.floor(Math.max(0, t - 0.3) * 18));
  const pick = useP(1.8, 2.2);
  const lic = useP(2.6, 3.0);
  const paid = useP(3.8, 4.3);
  const beats = [{ n: "Golden Hour", g: "Afrobeats · 104" }, { n: "Kente Nights", g: "Afrobeats · 100" }, { n: "Osu Drive", g: "Amapiano · 112" }];
  return (
    <AbsoluteFill>
      <Headline eyebrow="Step 1 · The beat">Find your sound.</Headline>
      <div style={{ position: "absolute", top: 460, left: 90, right: 90, display: "grid", gap: 18 }}>
        <Glass style={{ padding: "22px 30px", borderRadius: 999, fontFamily: body, fontWeight: 700, fontSize: 36, color: C.text }}>🔍 {typed}<span style={{ opacity: Math.sin(t * 10) > 0 ? 1 : 0, color: C.gold }}>|</span></Glass>
        {beats.map((b, i) => {
          const p = stagger(t, 0.9 + i * 0.2);
          const sel = i === 1;
          return (
            <Glass key={b.n} style={{ padding: 22, display: "flex", alignItems: "center", gap: 22, opacity: p * (sel ? 1 : 1 - 0.5 * pick), borderColor: sel && pick > 0 ? `${C.gold}aa` : undefined, scale: sel ? String(1 + 0.03 * pick) : "1" }}>
              <div style={{ width: 84, height: 84, borderRadius: 20, background: sel ? `linear-gradient(135deg, ${C.gold}, ${C.clay})` : `linear-gradient(135deg, ${C.ink3}, ${C.plum}55)`, display: "grid", placeItems: "center", fontSize: 34, color: "#1b1305", fontWeight: 900 }}>{sel && pick > 0 ? "❚❚" : "▶"}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: display, fontWeight: 800, fontSize: 42, color: C.text }}>{b.n}</div>
                <div style={{ fontFamily: body, fontWeight: 600, fontSize: 28, color: C.text2 }}>{b.g}</div>
              </div>
              {sel && <div style={{ width: 200, opacity: pick }}><Wave bars={20} height={60} progress={(t - 1.8) / 3} color={C.gold} seed={5} /></div>}
            </Glass>
          );
        })}
        <div style={{ display: "flex", gap: 14, justifyContent: "center", opacity: lic, translate: `0 ${30 * (1 - lic)}px` }}>
          {["Basic", "Premium", "Exclusive"].map((l, i) => (
            <Pill key={l} size={32} color={i === 1 ? "#1b1305" : C.text2} bg={i === 1 ? `linear-gradient(135deg, ${C.gold2}, ${C.gold})` : "rgba(255,255,255,0.08)"}>{l}</Pill>
          ))}
        </div>
      </div>
      <div style={{ position: "absolute", top: 1170, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: paid, scale: String(0.8 + 0.2 * paid) }}>
        <Pill size={38} color={C.ok} bg="rgba(79,211,154,0.14)"><Check size={46} /> Paid with MoMo · licence in your inbox</Pill>
      </div>
    </AbsoluteFill>
  );
};

const BookStudio = () => {
  const card = useP(0.2, 0.8);
  const day = useP(1.4, 1.7);
  const slot = useP(2.4, 2.7);
  const paid = useP(3.6, 4.1);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Step 2 · The studio" color={C.teal}>Book the room.</Headline>
      <div style={{ position: "absolute", top: 460, left: 110, right: 110, opacity: card, translate: `0 ${70 * (1 - card)}px` }}>
        <Glass style={{ padding: 28 }}>
          <Photo src="img/producer.jpg" style={{ height: 300, borderRadius: 26 }} position="60% center" />
          <div style={{ marginTop: 20, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontFamily: display, fontWeight: 800, fontSize: 46, color: C.text }}>Lagoon Studios</span>
            <span style={{ fontFamily: body, fontWeight: 800, fontSize: 32, color: C.teal2 }}>GHS 150/hr</span>
          </div>
          <div style={{ marginTop: 20, display: "flex", gap: 12 }}>
            {["Thu 12", "Fri 13", "Sat 14"].map((d, i) => {
              const on = i === 2 && day > 0;
              return <div key={d} style={{ flex: 1, padding: "16px 0", textAlign: "center", borderRadius: 18, fontFamily: body, fontWeight: 800, fontSize: 30, background: on ? "rgba(63,209,179,0.2)" : "rgba(255,255,255,0.06)", color: on ? C.teal2 : C.text2, border: `2px solid ${on ? C.teal : C.line}` }}>{d}</div>;
            })}
          </div>
          <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, opacity: day }}>
            {["10:00", "13:00", "16:00", "19:00"].map((s, i) => {
              const taken = i === 0;
              const sel = i === 2 && slot > 0;
              return <div key={s} style={{ padding: "16px 0", textAlign: "center", borderRadius: 16, fontFamily: body, fontWeight: 800, fontSize: 30, background: sel ? `linear-gradient(135deg, ${C.teal2}, ${C.teal})` : "rgba(255,255,255,0.06)", color: sel ? "#04211b" : taken ? "rgba(238,244,242,0.25)" : C.text, textDecoration: taken ? "line-through" : "none", scale: sel ? String(1 + 0.08 * Math.sin(slot * Math.PI)) : "1" }}>{s}</div>;
            })}
          </div>
        </Glass>
      </div>
      <div style={{ position: "absolute", top: 1170, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: paid, scale: String(0.8 + 0.2 * paid) }}>
        <Pill size={38} color={C.ok} bg="rgba(79,211,154,0.14)"><Check size={46} /> Deposit paid · Sat 16:00 booked</Pill>
      </div>
    </AbsoluteFill>
  );
};

const Mixes = () => {
  const t = useT();
  const versions = [{ v: "Rough mix", d: "v1 · Tue" }, { v: "Mix", d: "v2 · Thu" }, { v: "Mix", d: "v3 · just now", hot: true }];
  const toast = useP(2.6, 3.0);
  return (
    <AbsoluteFill>
      <Headline eyebrow="Step 3 · Record & mix" color={C.plum}>Every mix, one project.</Headline>
      <div style={{ position: "absolute", top: 1130, left: 80, right: 80, display: "flex", justifyContent: "center", opacity: toast, translate: `0 ${40 * (1 - toast)}px`, zIndex: 2 }}>
        <Glass style={{ padding: "18px 30px", display: "flex", alignItems: "center", gap: 18, borderRadius: 30, background: "rgba(22,43,50,0.95)" }}>
          <span style={{ fontSize: 40 }}>🔔</span>
          <span style={{ fontFamily: body, fontWeight: 800, fontSize: 32, color: C.text }}>Kofi uploaded <span style={{ color: C.plum }}>Mix v3</span></span>
        </Glass>
      </div>
      <div style={{ position: "absolute", top: 560, left: 100, right: 100 }}>
        <Glass style={{ padding: 34 }}>
          <div style={{ fontFamily: body, fontWeight: 800, fontSize: 30, letterSpacing: 4, color: C.muted, textTransform: "uppercase" }}>Project · Higher Ground</div>
          <div style={{ marginTop: 22, display: "grid", gap: 16 }}>
            {versions.map((x, i) => {
              const p = stagger(t, 0.8 + i * 0.7);
              return (
                <div key={x.d} style={{ display: "flex", alignItems: "center", gap: 20, padding: "18px 22px", borderRadius: 22, background: x.hot ? "rgba(155,123,240,0.16)" : "rgba(255,255,255,0.05)", border: `2px solid ${x.hot ? `${C.plum}99` : C.line}`, opacity: p, translate: `0 ${40 * (1 - p)}px` }}>
                  <div style={{ width: 60, height: 60, borderRadius: 60, background: x.hot ? C.plum : C.ink3, display: "grid", placeItems: "center", color: C.text, fontSize: 26, fontWeight: 900 }}>▶</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: display, fontWeight: 800, fontSize: 40, color: C.text }}>{x.v}</div>
                    <div style={{ fontFamily: body, fontWeight: 600, fontSize: 28, color: C.text2 }}>{x.d}</div>
                  </div>
                  {x.hot && <Pill size={26} color="#c4b2ff" bg="rgba(155,123,240,0.22)">New</Pill>}
                </div>
              );
            })}
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

const Approve = () => {
  const card = useP(0.1, 0.6);
  const play = useP(0.4, 4.5);
  const pin = useP(0.9, 1.3);
  const press = useP(2.3, 2.6);
  const ok = useP(2.6, 3.0);
  const dl = useP(3.4, 4.6);
  return (
    <AbsoluteFill>
      <Headline eyebrow="The finish" color={C.ok}>Approve. Download.</Headline>
      <div style={{ position: "absolute", top: 520, left: 100, right: 100, opacity: card }}>
        <Glass style={{ padding: "36px 34px" }}>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 46, color: C.text }}>Higher Ground · Mix v3</div>
          <div style={{ position: "relative", marginTop: 50 }}>
            <Wave bars={56} height={140} progress={play} color={C.plum} seed={4} />
            <div style={{ position: "absolute", top: -34, left: "44%", opacity: pin, scale: String(pin), width: 50, height: 50, borderRadius: 50, background: C.gold, display: "grid", placeItems: "center", fontFamily: body, fontWeight: 900, fontSize: 26, color: "#1b1305" }}>💬</div>
          </div>
          <div style={{ marginTop: 20, opacity: pin, fontFamily: body, fontWeight: 700, fontSize: 32, color: C.text }}><span style={{ color: C.gold }}>1:22</span> · "Perfect. This is the one 🔥"</div>
          <div style={{ marginTop: 34, display: "flex", gap: 18 }}>
            <div style={{ flex: 1, padding: "24px 0", textAlign: "center", borderRadius: 999, background: ok > 0 ? `linear-gradient(135deg, ${C.ok}, #2fae7c)` : `linear-gradient(135deg, ${C.teal2}, ${C.teal})`, color: "#04211b", fontFamily: display, fontWeight: 800, fontSize: 40, scale: String(1 - 0.06 * Math.sin(press * Math.PI)) }}>{ok > 0 ? "✓ Approved" : "Approve mix"}</div>
          </div>
          <div style={{ marginTop: 22, opacity: Math.min(1, dl * 4), padding: "20px 26px", borderRadius: 22, background: "rgba(255,255,255,0.06)", border: `2px solid ${C.line}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: body, fontWeight: 800, fontSize: 30, color: C.text }}>
              <span>⬇ Higher Ground (Master).wav</span><span style={{ color: C.gold }}>{Math.round(dl * 100)}%</span>
            </div>
            <div style={{ marginTop: 12, height: 14, borderRadius: 14, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
              <div style={{ width: `${dl * 100}%`, height: "100%", background: `linear-gradient(90deg, ${C.gold2}, ${C.gold})` }} />
            </div>
          </div>
        </Glass>
      </div>
    </AbsoluteFill>
  );
};

export const beatToMasterScenes: Scene[] = [
  { vo: "v4-1", el: <Hook />, bg: "gold" },
  { vo: "v4-2", el: <FindBeat />, bg: "gold" },
  { vo: "v4-3", el: <BookStudio />, bg: "teal" },
  { vo: "v4-4", el: <Mixes />, bg: "plum" },
  { vo: "v4-5", el: <Approve />, bg: "teal" },
  { vo: "v4-6", el: <EndCard line="From beat to master." cta="Start free · artists, producers & studios" start={0.1} />, bg: "gold", captions: false },
];

export const BeatToMaster: React.FC = () => <Explainer scenes={beatToMasterScenes} />;
