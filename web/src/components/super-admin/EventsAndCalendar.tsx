"use client";
import { useState, useMemo } from "react";
import { academicYearLabel, schoolDate } from "@/config/school.config";
import { Calendar, Plus, Trash2, Edit, X, CheckCircle, MapPin, Clock, Image, MoreVertical } from "lucide-react";
import { useSchoolData, SchoolEvent } from "@/context/SuperAdminDataContext";
import { useConfirm } from "@/context/ConfirmContext";
import ClassSectionDropdown from "@/components/shared/ClassSectionDropdown";
import { useLightbox } from "@/components/shared/ImageLightbox";
import { MediaField, VideoButton, type MediaInfo } from "@/components/shared/MediaKit";
import { MEDIA_LIMITS } from "@/config/school.config";
import type { ClassItem } from "@/context/SuperAdminDataContext";

export const STAFF_ONLY_LABEL = "Teachers/Staff only";

/** "All", "Teachers/Staff only", or the chosen class-sections such as "Class 1 A, Class 2 B". */
export function audienceLabel(audience: SchoolEvent["audience"], classList: ClassItem[], audienceType?: SchoolEvent["audienceType"]) {
  if (audienceType === "staff") return STAFF_ONLY_LABEL;
  if (!audience || audience.length === 0) return "All";
  return audience.map(a => `${classList.find(c => c.id === a.classId)?.name ?? a.classId} ${a.section}`).join(", ");
}

const TYPE_COLOR: Record<string,string> = {
  Cultural:"bg-purple-100 text-purple-700", Academic:"bg-blue-100 text-blue-700",
  Sports:"bg-green-100 text-green-700", Examination:"bg-red-100 text-red-700",
  Holiday:"bg-amber-100 text-amber-700", Meeting:"bg-teal-100 text-teal-700",
  Workshop:"bg-indigo-100 text-indigo-700", Other:"bg-gray-100 text-gray-700",
};

function EventModal({ event, onClose, onSave }: { event: SchoolEvent|null; onClose: ()=>void; onSave: (data: Partial<SchoolEvent>)=>void }) {
  const { eventTypes, currentUser, classList } = useSchoolData();
  const now = schoolDate();
  const [audience, setAudience] = useState<{ classId: string; section: string }[]>(event?.audience ?? []);
  // Teachers/Staff only: no parent sees it. Picking a class or "All" turns it off.
  const [staffOnly, setStaffOnly] = useState(event?.audienceType === "staff");
  const toggleAudience = (classId: string, section: string) => {
    setStaffOnly(false);
    setAudience(prev =>
      prev.some(a => a.classId === classId && a.section === section)
        ? prev.filter(a => !(a.classId === classId && a.section === section))
        : [...prev, { classId, section }]);
  };
  const audienceType: NonNullable<SchoolEvent["audienceType"]> = staffOnly ? "staff" : audience.length ? "classes" : "all";
  const [title,              setTitle]              = useState(event?.title||"");
  const [description,        setDescription]        = useState(event?.description||"");
  const [eventDate,          setEventDate]          = useState(event?.eventDate||now);
  const [eventType,          setEventType]          = useState(event?.eventType||eventTypes[0]||"");
  const [venue,              setVenue]              = useState(event?.venue||"");
  const [isCompleted,        setIsCompleted]        = useState(event?.isCompleted||false);
  const [invitationImageUrl, setInvitationImageUrl] = useState(event?.invitationImage||"");
  const [isUploadingPhoto,   setIsUploadingPhoto]   = useState(false);
  const [videoBusy,          setVideoBusy]          = useState(false);   // the video is still uploading: Save waits
  const [video,              setVideo]              = useState<MediaInfo | null>(event?.video ?? null);   // one video (optional)
  const [uploadError,        setUploadError]        = useState<string|null>(null);

  const handlePhotoUpload = async (file: File) => {
    setUploadError(null);
    setIsUploadingPhoto(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/content/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || "Upload failed");
      setInvitationImageUrl(data.url as string);
    } catch (err) {
      setUploadError((err as Error)?.message || "Failed to upload photo");
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setUploadError("Only JPEG and PNG images are allowed");
      return;
    }
    handlePhotoUpload(file);
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between rounded-t-2xl">
          <h2 className="text-lg font-black text-gray-800">{event?"Edit Event":"Add New Event"}</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg"><X className="w-5 h-5 text-gray-400" /></button>
        </div>
        <div className="p-6 space-y-4">
          <div><label className="block text-xs font-semibold text-gray-600 mb-1">Event Title *</label>
            <input value={title} onChange={e=>setTitle(e.target.value)} placeholder={`Annual Day ${academicYearLabel()}…`} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" required /></div>
          <div className="grid md:grid-cols-2 gap-4">
            <div><label className="block text-xs font-semibold text-gray-600 mb-1">Event Type</label>
              <select value={eventType} onChange={e=>setEventType(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
                {eventTypes.map(t=><option key={t}>{t}</option>)}
              </select></div>
            <div><label className="block text-xs font-semibold text-gray-600 mb-1">Date *</label>
              <input type="date" value={eventDate} onChange={e=>setEventDate(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none" /></div>
          </div>
          <div><label className="block text-xs font-semibold text-gray-600 mb-1">Visible to</label>
            <ClassSectionDropdown classList={classList} selected={audience} onSelect={toggleAudience}
              placeholder="All" allOption={{ label: "All", onSelectAll: () => { setAudience([]); setStaffOnly(false); } }}
              extraOption={{ label: STAFF_ONLY_LABEL, checked: staffOnly, onSelect: () => { setAudience([]); setStaffOnly(s => !s); } }} />
            <p className="text-xs text-gray-400 mt-1">
              {audienceType === "staff" ? "Only teachers, accountants and the office see this event; parents do not."
                : audienceType === "all" ? "Every parent, teacher and accountant sees this event."
                : "Teachers and accountants see it; only parents of the selected classes do."}
            </p></div>
          <div><label className="block text-xs font-semibold text-gray-600 mb-1">Venue</label>
            <input value={venue} onChange={e=>setVenue(e.target.value)} placeholder="School Auditorium…" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none" /></div>
          <div><label className="block text-xs font-semibold text-gray-600 mb-1">Description</label>
            <textarea value={description} onChange={e=>setDescription(e.target.value)} rows={3} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none focus:outline-none" /></div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-2">Invitation Photo</label>
            <div className="flex gap-4">
              <div className="flex-1">
                <div className="relative inline-block w-full">
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={handlePhotoChange}
                    disabled={isUploadingPhoto}
                    className="hidden"
                    id="photo-input"
                  />
                  <label htmlFor="photo-input" className="flex items-center justify-center gap-2 w-full px-4 py-2 border-2 border-dashed border-gray-300 rounded-lg hover:border-blue-400 hover:bg-blue-50 cursor-pointer transition-colors disabled:opacity-50" style={{ pointerEvents: isUploadingPhoto ? "none" : "auto" }}>
                    <Image className="w-4 h-4 text-gray-400" />
                    <span className="text-sm text-gray-600">{isUploadingPhoto ? "Uploading..." : "Upload photo (JPEG/PNG)"}</span>
                  </label>
                </div>
                {uploadError && <p className="text-xs text-red-600 mt-1">{uploadError}</p>}
              </div>
              {invitationImageUrl && (
                <div className="relative flex-shrink-0">
                  <img src={invitationImageUrl} alt="Invitation" className="w-20 h-20 object-cover rounded-lg border border-gray-200" />
                  <button
                    type="button"
                    aria-label="Delete photo" title="Delete photo"
                    onClick={() => { setInvitationImageUrl(""); setUploadError(null); }}
                    className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          </div>
          <div>
            <MediaField kind="video" owner="event" value={video} onChange={setVideo} canDelete={currentUser.role === "super_admin"} label="Event Video" onBusy={setVideoBusy} />
            <p className="text-xs text-gray-400 mt-1">The video is removed automatically {MEDIA_LIMITS.eventVideoKeepDays} days after the event is marked Completed.</p>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={isCompleted} onChange={e=>setIsCompleted(e.target.checked)} className="w-4 h-4" />
            <span className="text-sm font-medium text-gray-700">Mark as Completed</span>
          </label>
          <div className="flex gap-3 justify-end pt-4 border-t">
            <button type="button" onClick={onClose} className="px-5 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="button" onClick={()=>onSave({title,description,eventDate,eventType,venue,isCompleted,audience,audienceType,video,videoId:video?.id ?? null,invitationImage:invitationImageUrl||undefined,messagesSent:event?.messagesSent||false,createdBy:event?.createdBy||currentUser.name})} disabled={videoBusy} title={videoBusy ? "Wait for the video to finish uploading." : undefined} className="px-5 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 disabled:opacity-50">{event?"Update":"Add Event"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function EventsAndCalendar({ readOnly = false }: { readOnly?: boolean } = {}) {
  const { events, addEvent, updateEvent, deleteEvent, eventTypes, classList } = useSchoolData();
  const confirm = useConfirm();
  const lightbox = useLightbox();
  const [showModal,  setShowModal]  = useState(false);
  const [editingEvt, setEditingEvt] = useState<SchoolEvent|null>(null);
  const [filterType, setFilterType] = useState("All");
  const [view,       setView]       = useState<"upcoming"|"all"|"completed">("upcoming");
  const [menuFor,    setMenuFor]    = useState<number|null>(null); // which event's ⋮ menu is open

  const today = schoolDate();

  const filtered = useMemo(() => events.filter(e => {
    if (filterType!=="All" && e.eventType!==filterType) return false;
    if (view==="upcoming") return e.eventDate >= today && !e.isCompleted;
    if (view==="completed") return e.isCompleted;
    return true;
  }), [events, filterType, view, today]);

  const upcoming = events.filter(e=>e.eventDate>=today&&!e.isCompleted).sort((a,b)=>a.eventDate.localeCompare(b.eventDate));

  const handleSave = async (data: Partial<SchoolEvent>) => {
    if (editingEvt) {
      if (!(await confirm(`Save changes to "${editingEvt.title}"?`))) return;
      await updateEvent(editingEvt.id, data);
    } else {
      if (!(await confirm(`Add new event "${(data as any).title}"?`))) return;
      await addEvent(data as any);
    }
    setShowModal(false); setEditingEvt(null);
  };

  const fmtDate = (d: string) => {
    try {
      return new Date(d).toLocaleDateString("en-IN",{weekday:"short",day:"2-digit",month:"short",year:"numeric"});
    } catch { return d; }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
          <div><h2 className="text-xl font-black text-gray-800 flex items-center gap-2"><Calendar className="w-5 h-5 text-violet-500" /> Events & Academic Calendar</h2>
            <p className="text-sm text-gray-500 mt-0.5">{events.length} events · {upcoming.length} upcoming</p></div>
          <div className="flex items-center gap-3 w-full md:w-auto flex-wrap">
            <select value={filterType} onChange={e=>setFilterType(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
              <option value="All">All Types</option>
              {eventTypes.map(t=><option key={t}>{t}</option>)}
            </select>
            {!readOnly && (
              <button onClick={()=>{setEditingEvt(null);setShowModal(true);}} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm font-semibold flex-shrink-0"><Plus className="w-4 h-4" /> Add Event</button>
            )}
          </div>
        </div>
      </div>

      {/* View Tabs */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-1.5 flex gap-1">
        {[{id:"upcoming",label:`Upcoming (${upcoming.length})`},{id:"all",label:`All Events (${events.length})`},{id:"completed",label:"Completed"}].map(t=>(
          <button key={t.id} onClick={()=>setView(t.id as any)}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${view===t.id?"bg-[#0f1e3d] text-white":"text-gray-500 hover:bg-gray-50"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Upcoming Banner */}
      {view==="upcoming" && upcoming.length>0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
          <p className="text-xs font-semibold text-violet-500 mb-2">Next Event</p>
          <div className="max-w-xs sm:max-w-sm aspect-video rounded-xl overflow-hidden relative border border-gray-200">
            {upcoming[0].invitationImage ? (
              <img src={upcoming[0].invitationImage} alt={upcoming[0].title} onClick={()=>lightbox.open(upcoming[0].invitationImage!, upcoming[0].title)} className="w-full h-full object-cover cursor-zoom-in" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-violet-600 to-purple-700 flex items-center justify-center">
                <Calendar className="w-10 h-10 text-white/80" />
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3">
              <h3 className="text-white font-black truncate">{upcoming[0].title}</h3>
              <div className="flex items-center gap-3 mt-1 text-xs text-white/80">
                <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{fmtDate(upcoming[0].eventDate)}</span>
                {upcoming[0].venue&&<span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{upcoming[0].venue}</span>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Event List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-16 text-center text-gray-400"><Calendar className="w-12 h-12 mx-auto mb-3 text-gray-300" /><p>No events for this view</p></div>
        ) : filtered.sort((a,b)=>a.eventDate.localeCompare(b.eventDate)).map(ev => (
          <div key={ev.id} data-testid={`event-card-${ev.id}`} className={`bg-white rounded-xl shadow-sm border border-gray-100 p-3 flex gap-3 items-start ${ev.isCompleted?"opacity-70":""}`}>
            {/* Small square photo on the left (tap for full screen); no photo = the date on a coloured square */}
            {ev.invitationImage ? (
              // eslint-disable-next-line @next/next/no-img-element -- invitationImage may be any URL
              <img src={ev.invitationImage} alt={ev.title} onClick={()=>lightbox.open(ev.invitationImage!, ev.title)} className="w-24 h-24 rounded-lg object-cover cursor-zoom-in flex-shrink-0 border border-gray-100" />
            ) : (
              <div className="w-24 h-24 bg-violet-100 rounded-lg flex flex-col items-center justify-center flex-shrink-0 text-center">
                <p className="text-2xl font-black text-violet-700 leading-none">{ev.eventDate.split("-")[2]}</p>
                <p className="text-xs text-violet-500 font-semibold">{["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+ev.eventDate.split("-")[1]-1]}</p>
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-black text-gray-800">{ev.title}</h3>
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${TYPE_COLOR[ev.eventType]||"bg-gray-100 text-gray-700"}`}>{ev.eventType}</span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1 flex-wrap"><Clock className="w-3 h-3" />{fmtDate(ev.eventDate)}{ev.venue && <><span>·</span><MapPin className="w-3 h-3" />{ev.venue}</>}</p>
              <div className="flex items-center gap-2 flex-wrap mt-1.5">
                {!readOnly || (ev.audience?.length ?? 0) > 0 || ev.audienceType === "staff" ? <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${ev.audienceType === "staff" ? "bg-violet-50 text-violet-700" : "bg-sky-50 text-sky-700"}`} title="Who sees this event">For: {audienceLabel(ev.audience, classList, ev.audienceType)}</span> : null}
                {ev.isCompleted && <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold flex items-center gap-1"><CheckCircle className="w-3 h-3" />Done</span>}
                {ev.video && <VideoButton media={ev.video} />}
              </div>
              {ev.description && <p className="text-sm text-gray-600 mt-1.5 line-clamp-2">{ev.description}</p>}
            </div>
            {!readOnly && (
              <div className="relative flex-shrink-0">
                <button type="button" aria-label="Event options" title="Edit or delete" onClick={()=>setMenuFor(menuFor===ev.id?null:ev.id)} className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-lg"><MoreVertical className="w-4 h-4" /></button>
                {menuFor===ev.id && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={()=>setMenuFor(null)} />
                    <div className="absolute right-0 top-8 z-20 w-32 bg-white border border-gray-200 rounded-lg shadow-lg py-1">
                      <button type="button" onClick={()=>{setMenuFor(null);setEditingEvt(ev);setShowModal(true);}} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"><Edit className="w-4 h-4 text-emerald-600" /> Edit</button>
                      <button type="button" onClick={async ()=>{setMenuFor(null);if(await confirm("Delete this event?", { danger: true, confirmLabel: "Delete" }))deleteEvent(ev.id);}} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /> Delete</button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {lightbox.viewer}
      {showModal && <EventModal event={editingEvt} onClose={()=>{setShowModal(false);setEditingEvt(null);}} onSave={handleSave} />}
    </div>
  );
}
