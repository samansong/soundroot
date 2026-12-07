// Brand asset stills: logo mark, lockups, app icon and social images. Render with `npm run brand`.
import React from "react";
import { AbsoluteFill, Composition, Folder } from "remotion";
import { body, C, display, Mark } from "./brand";

const Word: React.FC<{ size: number; color?: string }> = ({ size, color = C.gold }) => (
  <div style={{ fontFamily: display, fontWeight: 800, fontSize: size, lineHeight: 1, letterSpacing: size * 0.14, marginRight: -size * 0.14, color }}>SOUNDZROOT</div>
);

const Ink: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: `radial-gradient(90% 70% at 30% 20%, ${C.ink3} 0%, ${C.ink} 70%)`, alignItems: "center", justifyContent: "center" }}>
    <AbsoluteFill style={{ background: `radial-gradient(40% 35% at 78% 82%, ${C.plum}30, transparent 70%), radial-gradient(40% 35% at 20% 18%, ${C.gold}26, transparent 70%)` }} />
    {children}
  </AbsoluteFill>
);

const center: React.CSSProperties = { alignItems: "center", justifyContent: "center" };

const MarkOnly: React.FC<{ mono?: string; light?: boolean }> = ({ mono, light }) => <AbsoluteFill style={center}><Mark size={1840} mono={mono} light={light} /></AbsoluteFill>;

const Lockup: React.FC<{ text?: string; light?: boolean }> = ({ text, light }) => (
  <AbsoluteFill style={{ ...center, flexDirection: "row", gap: 90 }}>
    <Mark size={380} light={light} />
    <Word size={250} color={text} />
  </AbsoluteFill>
);

const Stacked: React.FC<{ text?: string; light?: boolean }> = ({ text, light }) => (
  <AbsoluteFill style={{ ...center, flexDirection: "column", gap: 120 }}>
    <Mark size={1000} light={light} />
    <Word size={200} color={text} />
  </AbsoluteFill>
);

const AppIcon = () => <Ink><Mark size={700} /></Ink>;

const Banner: React.FC<{ w: number; tagline?: boolean }> = ({ w, tagline = true }) => (
  <Ink>
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: w * 0.022 }}>
      <div style={{ display: "flex", alignItems: "center", gap: w * 0.025 }}>
        <Mark size={w * 0.085} />
        <Word size={w * 0.055} />
      </div>
      {tagline && <div style={{ fontFamily: display, fontWeight: 700, fontSize: w * 0.03, color: C.text, letterSpacing: -0.5 }}>Where African music gets made.</div>}
      {tagline && <div style={{ fontFamily: body, fontWeight: 700, fontSize: w * 0.016, color: C.text2, letterSpacing: w * 0.0015, textTransform: "uppercase" }}>Beats · Studios · Finished songs</div>}
    </div>
  </Ink>
);

const still = (id: string, w: number, h: number, el: React.FC) => <Composition key={id} id={id} component={el} width={w} height={h} fps={30} durationInFrames={1} />;

export const BrandStills: React.FC = () => (
  <Folder name="Brand">
    {still("logo-mark", 2048, 2048, () => <MarkOnly />)}
    {still("logo-mark-on-light", 2048, 2048, () => <MarkOnly light />)}
    {still("logo-mark-white", 2048, 2048, () => <MarkOnly mono="#ffffff" />)}
    {still("logo-mark-ink", 2048, 2048, () => <MarkOnly mono={C.ink} />)}
    {still("logo-horizontal-on-dark", 3600, 800, () => <Lockup />)}
    {still("logo-horizontal-on-light", 3600, 800, () => <Lockup text={C.ink} light />)}
    {still("logo-horizontal-white", 3600, 800, () => <Lockup text="#ffffff" />)}
    {still("logo-stacked-on-dark", 2400, 2000, () => <Stacked />)}
    {still("logo-stacked-on-light", 2400, 2000, () => <Stacked text={C.ink} light />)}
    {still("app-icon", 1024, 1024, AppIcon)}
    {still("social-avatar", 1080, 1080, AppIcon)}
    {still("social-og-1200x630", 1200, 630, () => <Banner w={1200} />)}
    {still("social-x-header-1500x500", 1500, 500, () => <Banner w={1500} />)}
    {still("social-youtube-banner-2560x1440", 2560, 1440, () => <Banner w={2560} />)}
  </Folder>
);
