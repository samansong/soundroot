import { readUpload, route } from "@/server/api";
import { submitEntry } from "@/server/modules/challenges";

/** Multipart upload: "file" (MP3 or WAV) "title" and "artist" (the name shown with the song). Sending it again replaces the artist's entry. */
export const POST = route<{ id: string }>(async ({ actor, params, req }) => {
  const { file, form } = await readUpload(req);
  return submitEntry(actor, params.id, file, form.get("title"), form.get("artist"));
}, { limit: 10 });
