import Link from "next/link";

/** Tabs shared by the settings pages. */
export function SettingsNav({ active }: { active: "account" | "email" }) {
  return (
    <nav className="tabs" aria-label="Settings sections" style={{ marginTop: 18 }}>
      <Link href="/settings/account" className={`tab ${active === "account" ? "on" : ""}`} aria-current={active === "account" ? "page" : undefined}>Account</Link>
      <Link href="/settings/email" className={`tab ${active === "email" ? "on" : ""}`} aria-current={active === "email" ? "page" : undefined}>Email preferences</Link>
    </nav>
  );
}
