import Link from "next/link";
import { projectInviteInfo } from "@/server/modules/project-sharing";
import { getActor } from "@/server/session";
import { AcceptProjectInvite } from "./AcceptProjectInvite";

export const metadata = { title: "Your project" };
export const dynamic = "force-dynamic";

export default async function ProjectInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const actor = await getActor();
  let info;
  try { info = projectInviteInfo(token); } catch (e: any) {
    return <div className="page auth-wrap"><div className="card auth-card stack" style={{ padding: 30 }}><div className="eyebrow">Project invite</div><h2>Link not available</h2><p className="text-2">{e.message}</p></div></div>;
  }
  const next = `/project-invite/${token}`;
  return (
    <div className="page auth-wrap">
      <div className="card auth-card stack lg" style={{ padding: 30 }}>
        <div className="eyebrow">Project from {info.studioName}</div>
        <h2>{info.projectTitle}</h2>
        <p className="text-2">{info.studioName} shares your mixes here. Listen to every version, leave comments at exact moments, approve the one you love and download your finals.</p>
        {actor ? (
          <AcceptProjectInvite token={token} name={actor.name} />
        ) : (
          <div className="stack">
            <Link className="btn btn-primary btn-lg" href={`/signup?next=${encodeURIComponent(next)}`}>Create a free account</Link>
            <Link className="btn" href={`/login?next=${encodeURIComponent(next)}`}>I already have an account</Link>
            <span className="xs muted">Invite sent to {info.email}.</span>
          </div>
        )}
      </div>
    </div>
  );
}
