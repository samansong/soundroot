import { openShare } from "@/server/modules/project-sharing";
import { ListenPlayer } from "./ListenPlayer";

export const metadata = { title: "Listen", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ListenPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let share;
  try { share = openShare(token); } catch (e: any) {
    return <div className="page auth-wrap"><div className="card auth-card stack" style={{ padding: 30 }}><div className="eyebrow">Shared mix</div><h2>Link not available</h2><p className="text-2">{e.message}</p></div></div>;
  }
  return (
    <div className="page" style={{ maxWidth: 900 }}>
      <ListenPlayer token={token} share={share} />
    </div>
  );
}
