import { redirect } from "next/navigation";
import { getAccount } from "@/server/modules/account";
import { getActor } from "@/server/session";
import { SettingsNav } from "../SettingsNav";
import { AccountForm } from "./AccountForm";

export const metadata = { title: "Account settings" };
export const dynamic = "force-dynamic";

export default async function AccountSettingsPage() {
  const actor = await getActor();
  if (!actor) redirect("/login?next=/settings/account");
  return (
    <div className="page" style={{ maxWidth: 820 }}>
      <div className="eyebrow">Settings</div>
      <h1 style={{ marginTop: 10 }}>Your account</h1>
      <SettingsNav active="account" />
      <AccountForm initial={getAccount(actor)} />
    </div>
  );
}
