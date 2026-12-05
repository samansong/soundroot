"use client";
import { useRef, useState } from "react";
import { Artwork } from "@/components/Artwork";
import { IconImage, IconTrash } from "@/components/icons";
import { api, uploadWithProgress, useToast } from "@/components/ui";

/** Upload, replace or remove a beat's cover art. Without one, the beat keeps its generative artwork. */
export function CoverArtField({ beatId, seed, hue, coverUrl, onChange }: { beatId: string; seed: number; hue: number; coverUrl?: string | null; onChange: () => void | Promise<void> }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [drag, setDrag] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  const upload = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/") && !/\.(heic|heif)$/i.test(f.name)) return toast("Choose an image file (JPG, PNG, WebP or HEIC)", "bad");
    setPreview(URL.createObjectURL(f));
    const form = new FormData();
    form.set("file", f);
    try {
      await uploadWithProgress(`/api/v1/beats/${beatId}/cover`, form, setProgress);
      toast("Cover art updated", "ok");
      await onChange();
    } catch (e: any) { toast(e.message, "bad"); }
    setProgress(null);
    setPreview(null);
  };
  const remove = async () => {
    if (!confirm("Remove this cover? The beat goes back to its generated artwork.")) return;
    try { await api(`/api/v1/beats/${beatId}/cover`, { method: "DELETE" }); toast("Cover removed", "ok"); await onChange(); }
    catch (e: any) { toast(e.message, "bad"); }
  };

  return (
    <div className={`cover-field ${drag ? "drag" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); void upload(e.dataTransfer.files[0]); }}>
      <button type="button" className="cover-preview" onClick={() => input.current?.click()} aria-label={coverUrl ? "Replace cover art" : "Upload cover art"}>
        {preview ? <div className="art"><img src={preview} alt="" /></div> : <Artwork seed={seed} hue={hue} src={coverUrl} alt="Cover art" />}
        {progress !== null && <span className="cover-progress"><i style={{ width: `${progress * 100}%` }} /></span>}
      </button>
      <div className="stack" style={{ gap: 8 }}>
        <b>Cover art</b>
        <span className="muted small">Square image, at least 500×500px (3000×3000 is ideal). JPG, PNG, WebP or HEIC, up to 15 MB. We crop it square and match the player colours to it.</span>
        <div className="row wrap">
          <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
          <button type="button" className="btn btn-sm btn-primary" disabled={progress !== null} onClick={() => input.current?.click()}><IconImage width={15} />{coverUrl ? "Replace cover" : "Upload cover"}</button>
          {coverUrl && <button type="button" className="btn btn-sm btn-ghost" disabled={progress !== null} onClick={remove}><IconTrash width={15} />Remove</button>}
        </div>
        {!coverUrl && <span className="xs muted">No cover yet — buyers see the generated artwork on the left.</span>}
      </div>
    </div>
  );
}
