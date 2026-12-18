"use client";
import { useCallback, useEffect, useState } from "react";
import { Images, FolderPlus, ArrowLeft, Pencil, Trash2, Upload, Download, Lock, AlertCircle, Video, Play } from "lucide-react";
import { useConfirm } from "@/context/ConfirmContext";
import { useLightbox } from "@/components/shared/ImageLightbox";
import { MEDIA_LIMITS } from "@/config/school.config";
import { checkMedia, uploadMedia, deleteMediaFile, fmtBytes, fmtSeconds, type MediaInfo } from "@/components/shared/MediaKit";

// The school Gallery: albums of photos and videos.
//   manage = true   super admin and accountant: create / rename / delete albums, upload several files at once, delete items,
//                   see the storage used (3 GB in all, 500 MB for the Permanent Album)
//   manage = false  parents and teachers: look at the albums, play videos, download
// Items in an album other than the Permanent Album are removed 30 days after upload.
interface Album { id: number; name: string; permanent: boolean; items: number; photos: number; videos: number; bytes: number; coverUrl: string | null; createdAt: string }
interface Usage { used: number; limit: number; permanentUsed: number; permanentLimit: number }
interface Uploading { name: string; pct: number; error?: string }

export function Gallery({ manage = false }: { manage?: boolean }) {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState("");
  const confirm = useConfirm();

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/gallery/albums", { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not load the gallery");
      setAlbums(d.albums || []); if (d.usage) setUsage(d.usage);
    } catch (e: any) { setError(e.message); setAlbums([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const createAlbum = async () => {
    const name = window.prompt("Album name");
    if (!name?.trim()) return;
    const r = await fetch("/api/gallery/albums", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setError(d.error || "Could not create the album"); return; }
    await load(); setOpen(d.id);
  };

  if (open != null) return <AlbumScreen id={open} manage={manage} onBack={() => { setOpen(null); void load(); }} confirm={confirm} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="text-xl font-black text-gray-800 flex items-center gap-2"><Images className="w-5 h-5 text-rose-500" /> Gallery</h2>
        {manage && <button onClick={createAlbum} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"><FolderPlus className="w-4 h-4" /> New Album</button>}
      </div>
      {manage && usage && <StorageBar usage={usage} />}
      {error && <p className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2"><AlertCircle className="w-4 h-4" />{error}</p>}
      {albums === null ? <p className="text-center text-sm text-gray-400 py-10">Loading albums…</p> : albums.length === 0 ? <p className="text-center text-sm text-gray-400 py-10">No albums yet</p> : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {albums.map(a => (
            <button key={a.id} onClick={() => setOpen(a.id)} data-testid="gallery-album" className="text-left bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden hover:shadow-md transition-shadow">
              <div className="aspect-video bg-gradient-to-br from-rose-100 to-violet-100 flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- a private file served by /api/media */}
                {a.coverUrl ? <img src={a.coverUrl} alt="" className="w-full h-full object-cover" /> : <Images className="w-10 h-10 text-rose-300" />}
              </div>
              <div className="p-3">
                <p className="font-bold text-gray-800 truncate flex items-center gap-1">{a.permanent && <Lock className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />}{a.name}</p>
                <p className="text-xs text-gray-400">{a.photos} photo{a.photos === 1 ? "" : "s"} · {a.videos} video{a.videos === 1 ? "" : "s"}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StorageBar({ usage }: { usage: Usage }) {
  const pct = Math.min(100, Math.round((100 * usage.used) / usage.limit));
  const ppct = Math.min(100, Math.round((100 * usage.permanentUsed) / usage.permanentLimit));
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 grid md:grid-cols-2 gap-4" data-testid="storage-bar">
      {[["All photos & videos", usage.used, usage.limit, pct], ["Permanent Album", usage.permanentUsed, usage.permanentLimit, ppct]].map(([l, u, lim, p]) => (
        <div key={l as string}>
          <div className="flex justify-between text-xs font-semibold text-gray-500 mb-1"><span>{l as string}</span><span>{usedPercentLabel(u as number, lim as number)}</span></div>
          <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden"><div className={`h-full ${(p as number) > 90 ? "bg-red-500" : (p as number) > 70 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${p}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

/** "12% used" for the storage bars ("Less than 1% used" for a tiny amount). Only the % is shown, never the size. */
export function usedPercentLabel(used: number, limit: number): string {
  if (!(limit > 0)) return "0% used";
  const p = (100 * used) / limit;
  if (p > 0 && p < 1) return "Less than 1% used";
  return `${Math.min(100, Math.round(p))}% used`;
}

function AlbumScreen({ id, manage, onBack, confirm }: { id: number; manage: boolean; onBack: () => void; confirm: ReturnType<typeof useConfirm> }) {
  const [album, setAlbum] = useState<{ id: number; name: string; permanent: boolean } | null>(null);
  const [items, setItems] = useState<MediaInfo[] | null>(null);
  const [uploads, setUploads] = useState<Uploading[]>([]);
  const [playing, setPlaying] = useState<MediaInfo | null>(null);
  const [error, setError] = useState("");
  const lightbox = useLightbox();

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/gallery/albums/${id}`, { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not load the album");
      setAlbum(d.album); setItems(d.items || []);
    } catch (e: any) { setError(e.message); setItems([]); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files];
    setUploads(list.map(f => ({ name: f.name, pct: 0 })));
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const kind = f.type.startsWith("video/") || /\.(mp4|mov)$/i.test(f.name) ? "video" : "photo";
      const set = (u: Partial<Uploading>) => setUploads(prev => prev.map((x, j) => (j === i ? { ...x, ...u } : x)));
      const c = await checkMedia(f, kind);
      if (c.error) { set({ error: c.error }); continue; }
      try { await uploadMedia(f, { owner: "gallery", kind, albumId: id, name: f.name, seconds: c.seconds }, pct => set({ pct })); set({ pct: 100 }); }
      catch (e: any) { set({ error: e.message }); }
    }
    await load();
    setUploads(prev => prev.filter(u => u.error));
  };
  const rename = async () => {
    const name = window.prompt("New album name", album?.name ?? "");
    if (!name?.trim()) return;
    const r = await fetch(`/api/gallery/albums/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    if (!r.ok) { setError((await r.json().catch(() => ({}))).error || "Could not rename"); return; }
    await load();
  };
  const removeAlbum = async () => {
    if (!(await confirm(`Delete the album "${album?.name}" and all ${items?.length ?? 0} photos and videos in it?`, { danger: true, confirmLabel: "Delete" }))) return;
    const r = await fetch(`/api/gallery/albums/${id}`, { method: "DELETE" });
    if (!r.ok) { setError((await r.json().catch(() => ({}))).error || "Could not delete the album"); return; }
    onBack();
  };
  const removeItem = async (m: MediaInfo) => {
    if (!(await confirm(`Delete this ${m.kind}? It cannot be brought back.`, { danger: true, confirmLabel: "Delete" }))) return;
    try { await deleteMediaFile(m.id); await load(); } catch (e: any) { setError(e.message); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <button onClick={onBack} aria-label="Back to albums" className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex-1 min-w-0">
          <h2 className="text-xl font-black text-gray-800 truncate flex items-center gap-2">{album?.permanent && <Lock className="w-4 h-4 text-amber-600" />}{album?.name ?? "Album"}</h2>
          <p className="text-xs text-gray-500">{album?.permanent ? "Kept permanently." : `Each photo and video is kept for ${MEDIA_LIMITS.galleryKeepDays} days.`}</p>
        </div>
        {manage && (
          <div className="flex items-center gap-2 flex-wrap">
            <label className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer">
              <Upload className="w-4 h-4" /> Add photos / videos
              <input type="file" multiple accept="image/jpeg,image/png,video/mp4,video/quicktime,.mp4,.mov" data-testid="gallery-files" className="hidden" onChange={e => { void addFiles(e.target.files); e.target.value = ""; }} />
            </label>
            <button onClick={rename} className="flex items-center gap-1 px-3 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50"><Pencil className="w-4 h-4" /> Rename</button>
            {!album?.permanent && <button onClick={removeAlbum} className="flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 text-sm font-semibold text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /> Delete album</button>}
          </div>
        )}
      </div>
      {manage && <p className="text-xs text-gray-400">Videos: up to {MEDIA_LIMITS.video.maxSeconds / 60} minutes and {fmtBytes(MEDIA_LIMITS.video.maxBytes)} each. Photos: JPEG or PNG up to {fmtBytes(MEDIA_LIMITS.photo.maxBytes)}.</p>}
      {uploads.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 space-y-2">
          {uploads.map((u, i) => (
            <div key={i} className="text-xs">
              <div className="flex justify-between"><span className="truncate">{u.name}</span><span className={u.error ? "text-red-600" : "text-gray-500"}>{u.error ?? `${u.pct}%`}</span></div>
              {!u.error && <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden mt-1"><div className="h-full bg-blue-500" style={{ width: `${u.pct}%` }} /></div>}
            </div>
          ))}
        </div>
      )}
      {error && <p className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2"><AlertCircle className="w-4 h-4" />{error}</p>}
      {items === null ? <p className="text-center text-sm text-gray-400 py-10">Loading…</p> : items.length === 0 ? <p className="text-center text-sm text-gray-400 py-10">No photos or videos in this album yet</p> : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {items.map(m => (
            <div key={m.id} className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden" data-testid="gallery-item">
              <div className="aspect-square bg-gray-900 flex items-center justify-center relative">
                {m.kind === "photo"
                  // eslint-disable-next-line @next/next/no-img-element -- a private file served by /api/media
                  ? <img src={m.url} alt={m.name} onClick={() => lightbox.open(m.url, m.name)} className="w-full h-full object-cover cursor-zoom-in bg-white" />
                  : <button onClick={() => setPlaying(m)} aria-label={`Play ${m.name}`} className="w-full h-full flex flex-col items-center justify-center text-white"><Play className="w-10 h-10" /><span className="text-xs mt-1 flex items-center gap-1"><Video className="w-3 h-3" />{fmtSeconds(m.seconds)}</span></button>}
              </div>
              <div className="p-2 flex items-center gap-1">
                <span className="flex-1 min-w-0 text-[11px] text-gray-400 truncate">{m.removeOn ? `Removed on ${m.removeOn}` : ""}</span>
                <a href={m.downloadUrl} download title="Download" aria-label="Download" className="p-1.5 rounded-lg text-gray-600 hover:bg-gray-100"><Download className="w-4 h-4" /></a>
                {manage && <button onClick={() => removeItem(m)} title="Delete" aria-label="Delete" className="p-1.5 rounded-lg text-red-500 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {playing && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setPlaying(null)}>
          <div className="w-full max-w-3xl" onClick={e => e.stopPropagation()}>
            <video src={playing.url} controls autoPlay className="w-full max-h-[80vh] rounded-xl bg-black" />
            <div className="flex justify-end gap-2 mt-2">
              <a href={playing.downloadUrl} download className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white text-sm font-semibold text-gray-700"><Download className="w-4 h-4" /> Download</a>
              <button onClick={() => setPlaying(null)} className="px-3 py-1.5 rounded-lg bg-white/20 text-sm font-semibold text-white">Close</button>
            </div>
          </div>
        </div>
      )}
      {lightbox.viewer}
    </div>
  );
}
