import { readUpload, route } from "@/server/api";
import { addStudioPhoto, studioPhotos } from "@/server/modules/studio-photos";
import { requireStudio } from "@/server/auth";

type P = { studioId: string };
export const GET = route<P>(({ actor, params }) => { requireStudio(actor, params.studioId, "manager"); return studioPhotos(params.studioId); });
/** Multipart upload: field "file", optional "caption". */
export const POST = route<P>(async ({ actor, params, req }) => {
  const { file, form } = await readUpload(req);
  return addStudioPhoto(actor, params.studioId, file, String(form.get("caption") ?? ""));
}, { limit: 40 });
