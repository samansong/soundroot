import { z } from "zod";
import { route } from "@/server/api";
import { removeEntry, reportEntry, withdrawEntry } from "@/server/modules/challenges";

export const POST = route<{ id: string }>(async ({ actor, params, json }) => {
  const d = z.object({ action: z.enum(["withdraw", "remove", "report"]), reason: z.string().default("") }).parse(await json());
  if (d.action === "withdraw") return withdrawEntry(actor, params.id);
  if (d.action === "remove") return removeEntry(actor, params.id, d.reason);
  return reportEntry(actor, params.id, d.reason);
}, { limit: 20 });
