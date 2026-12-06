"use client";
import { useRouter } from "next/navigation";
import { api, useAsync } from "@/components/ui";

export function AcceptProjectInvite({ token, name }: { token: string; name: string }) {
  const router = useRouter();
  const { busy, run } = useAsync();
  return (
    <div className="stack">
      <button className="btn btn-primary btn-lg" disabled={busy} onClick={() => run(async () => {
        const r = await api<{ projectId: string }>(`/api/v1/project-invites/${token}`, { method: "POST" });
        router.push(`/projects/${r.projectId}`); router.refresh();
      }, "You're in — here's your project")}>Open my project</button>
      <span className="xs muted">You're signed in as {name}. The project will be added to this account.</span>
    </div>
  );
}
