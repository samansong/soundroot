"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconChevronLeft, IconChevronRight, IconImage, IconStar, IconTrash } from "@/components/icons";
import { api, uploadWithProgress, useToast } from "@/components/ui";

export type Photo = { id: string; caption: string; width: number; height: number; url: string; thumbUrl: string };
const MAX = 12;

/** Upload, order, caption and remove studio photos. The first photo is the cover. */
export function StudioPhotos({ studioId, onChange }: { studioId: string; onChange?: () => void }) {
  const toast = useToast();
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [queue, setQueue] = useState<{ name: string; progress: number }[]>([]);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const base = `/api/v1/studio/${studioId}/photos`;
  const load = useCallback(() => api<Photo[]>(base).then(setPhotos), [base]);
  useEffect(() => { void load(); }, [load]);

  const upload = async (files: FileList | File[]) => {
    const list = [...files].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    const room = MAX - (photos?.length ?? 0);
    if (!list.length) return toast("Choose image files (JPG, PNG, WebP or HEIC)", "bad");
    if (list.length > room) toast(`Only ${room} more photo${room === 1 ? "" : "s"} fit — uploading the first ${room}`, "info");
    const batch = list.slice(0, Math.max(0, room));
    setQueue(batch.map((f) => ({ name: f.name, progress: 0 })));
    let ok = 0;
    for (const [i, f] of batch.entries()) {
      const form = new FormData();
      form.set("file", f);
      try {
        await uploadWithProgress(base, form, (p) => setQueue((q) => q.map((x, j) => (j === i ? { ...x, progress: p } : x))));
        ok++;
      } catch (e: any) { toast(`${f.name}: ${e.message}`, "bad"); }
      setQueue((q) => q.map((x, j) => (j === i ? { ...x, progress: 1 } : x)));
    }
    setQueue([]);
    await load();
    onChange?.();
    if (ok) toast(`${ok} photo${ok === 1 ? "" : "s"} added`, "ok");
  };

  const edit = async (id: string, body: object, msg?: string) => {
    try { setPhotos(await api<Photo[]>(`${base}/${id}`, { method: "PATCH", json: body })); onChange?.(); if (msg) toast(msg, "ok"); }
    catch (e: any) { toast(e.message, "bad"); }
  };
  const remove = async (id: string) => {
    if (!confirm("Remove this photo from your studio page?")) return;
    try { setPhotos(await api<Photo[]>(`${base}/${id}`, { method: "DELETE" })); onChange?.(); toast("Photo removed", "ok"); }
    catch (e: any) { toast(e.message, "bad"); }
  };

  const full = (photos?.length ?? 0) >= MAX;
  return (
    <div className="card stack">
      <div className="row between wrap">
        <div><h3>Photos</h3><p className="muted small" style={{ marginTop: 4 }}>Show artists your rooms, gear and vibe. The first photo is your cover.</p></div>
        <span className="badge neutral plain">{photos?.length ?? 0} / {MAX}</span>
      </div>

      {!full && (
        <label
          className={`dropzone photo-drop ${drag ? "drag" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); void upload(e.dataTransfer.files); }}
        >
          <input ref={input} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = ""; }} />
          <IconImage width={30} height={30} style={{ margin: "0 auto 8px", color: "var(--gold)" }} />
          <b>Add photos</b>
          <div className="muted small">Tap to choose or drag them here · JPG, PNG, WebP or HEIC · up to 15 MB each</div>
        </label>
      )}

      {queue.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          {queue.map((q, i) => (
            <div key={i} className="small"><div className="row between"><span className="truncate">{q.name}</span><span className="muted">{q.progress >= 1 ? "Processing…" : `${Math.round(q.progress * 100)}%`}</span></div><div className="progress" style={{ marginTop: 4 }}><i style={{ width: `${q.progress * 100}%` }} /></div></div>
          ))}
        </div>
      )}

      {photos === null ? <div className="muted small">Loading photos…</div> : photos.length > 0 && (
        <div className="photo-grid">
          {photos.map((p, i) => (
            <figure key={p.id} className={`photo-tile ${i === 0 ? "cover" : ""}`}>
              <div className="photo-img">
                <img src={p.thumbUrl} alt={p.caption || `Studio photo ${i + 1}`} loading="lazy" />
                {i === 0 && <span className="photo-cover-badge"><IconStar width={12} />Cover</span>}
                <div className="photo-tools">
                  {i > 0 && <button type="button" className="photo-btn" title="Make cover" aria-label="Make cover photo" onClick={() => edit(p.id, { move: "cover" }, "Cover photo updated")}><IconStar width={15} /></button>}
                  {i > 0 && <button type="button" className="photo-btn" title="Move left" aria-label="Move earlier" onClick={() => edit(p.id, { move: "left" })}><IconChevronLeft width={15} /></button>}
                  {i < photos.length - 1 && <button type="button" className="photo-btn" title="Move right" aria-label="Move later" onClick={() => edit(p.id, { move: "right" })}><IconChevronRight width={15} /></button>}
                  <button type="button" className="photo-btn danger" title="Remove" aria-label="Remove photo" onClick={() => remove(p.id)}><IconTrash width={15} /></button>
                </div>
              </div>
              <input className="input photo-caption" maxLength={120} placeholder="Add a caption" defaultValue={p.caption}
                onBlur={(e) => e.target.value.trim() !== p.caption && edit(p.id, { caption: e.target.value }, "Caption saved")}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} aria-label={`Caption for photo ${i + 1}`} />
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
