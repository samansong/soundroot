import { route } from "@/server/api";
import { deleteStudioPhoto, updateStudioPhoto } from "@/server/modules/studio-photos";

type P = { studioId: string; photoId: string };
/** { caption?: string, move?: "cover" | "left" | "right" } */
export const PATCH = route<P>(async ({ actor, params, json }) => updateStudioPhoto(actor, params.studioId, params.photoId, await json()));
export const DELETE = route<P>(({ actor, params }) => deleteStudioPhoto(actor, params.studioId, params.photoId));
