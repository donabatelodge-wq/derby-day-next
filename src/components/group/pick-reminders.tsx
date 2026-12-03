"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const COOLDOWN_MS = 3 * 60 * 60 * 1000;

function dayLabel(d: string) {
  try { return format(new Date(d), "d MMM"); } catch { return d; }
}

// Organiser-only card: emails players who haven't submitted their selections
// for a chosen meeting (one reminder every 3 hours), and builds a WhatsApp
// nudge for the organiser's own group chat.
export function PickReminders({ group, meetings, raceCounts, entries, onGroupUpdate }: {
  group: any;
  meetings: any[];
  raceCounts: Record<string, number>;
  entries: any[];
  onGroupUpdate: (u: any) => void;
}) {
  const sorted = [...meetings].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const todayStr = new Date().toISOString().slice(0, 10);
  const preferred =
    sorted.find(m => String(m.date).slice(0, 10) >= todayStr && !["closed", "completed"].includes(m.status)) || sorted[0];

  const [meetingId, setMeetingId] = useState<string>(preferred?.id ?? "");
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [edited, setEdited] = useState(false);
  const [sending, setSending] = useState(false);
  const [waOpen, setWaOpen] = useState(false);
  const [waText, setWaText] = useState("");
  const [waEdited, setWaEdited] = useState(false);
  const [lockLabel, setLockLabel] = useState<string | null>(null);

  const meeting = sorted.find(m => m.id === meetingId) || sorted[0];
  const organiserName =
    (group.member_names || {})[group.owner_email] || String(group.owner_email).split("@")[0];

  const owner = String(group.owner_email).trim().toLowerCase();
  const submitted = new Set(
    entries
      .filter(e => e.meeting_id === meeting?.id && e.submitted)
      .map(e => String(e.user_email).trim().toLowerCase())
  );
  const missing: string[] = Array.from(
    new Set<string>((group.member_emails || []).map((e: string) => String(e).trim().toLowerCase()))
  ).filter((e: string) => e && e !== owner && !submitted.has(e));
  const missingKey = missing.join("|");

  // Short display name for the WhatsApp message: "John M." (or just the first name).
  const nameMap: Record<string, string> = {};
  Object.entries(group.member_names || {}).forEach(([k, v]) => { nameMap[k.toLowerCase()] = String(v); });
  const displayName = (email: string) => {
    const full = (nameMap[email] || email.split("@")[0]).trim();
    const parts = full.split(/\s+/);
    const first = parts[0];
    const initial = parts.length > 1 ? parts[parts.length - 1].charAt(0).toUpperCase() : "";
    return initial ? `${first} ${initial}.` : first;
  };

  const buildNudge = () => {
    if (!meeting) return "";
    const names = missing.map(displayName);
    const shown = names.slice(0, 15);
    const more = names.length - shown.length;
    const url = `${window.location.origin}/enter-tips?meetingId=${meeting.id}&groupId=${group.id}`;
    return [
      `🏇 ${meeting.name} (${dayLabel(meeting.date)}) – ${group.name}`,
      lockLabel
        ? `Picks close at ${lockLabel}, 30 minutes before the first race.`
        : `Picks close 30 minutes before the first race.`,
      `Still to pick (${names.length}): ${shown.join(", ")}${more > 0 ? ` and ${more} more` : ""}`,
      `Get yours in here 👇`,
      url,
    ].join("\n");
  };

  // Lock time for the chosen meeting: earliest race time minus 30 minutes.
  useEffect(() => {
    if (!meeting?.id) return;
    let cancelled = false;
    createClient()
      .from("races")
      .select("race_time")
      .eq("meeting_id", meeting.id)
      .then(({ data }: any) => {
        if (cancelled) return;
        const times = (data ?? [])
          .map((r: any) => r.race_time)
          .filter((t: any) => typeof t === "string" && /^\d{2}:\d{2}$/.test(t))
          .sort();
        if (times.length === 0) { setLockLabel(null); return; }
        const [h, m] = (times[0] as string).split(":").map(Number);
        const t = h * 60 + m - 30;
        setLockLabel(
          t < 0 ? null : `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`
        );
      });
    return () => { cancelled = true; };
  }, [meeting?.id]);

  // Keep the default email message in step with the chosen meeting until the
  // organiser starts editing it.
  useEffect(() => {
    if (open && !edited && meeting) {
      setText(
        `Hi! A quick reminder from ${organiserName}: your selections for ${meeting.name} in ${group.name} aren't in yet. Please get them in before the first race. Good luck!`
      );
    }
  }, [open, meetingId]);

  // Same for the WhatsApp nudge.
  useEffect(() => {
    if (waOpen && !waEdited && meeting) setWaText(buildNudge());
  }, [waOpen, meetingId, missingKey, lockLabel]);

  if (sorted.length === 0 || !meeting) return null;

  const racesAvailable = (raceCounts[meeting.id] || 0) > 0;
  const closed =
    ["closed", "completed"].includes(meeting.status) ||
    (meeting.close_at && new Date(meeting.close_at).getTime() < Date.now());

  const last = group.last_picks_reminder_at ? new Date(group.last_picks_reminder_at).getTime() : 0;
  const msLeft = last ? COOLDOWN_MS - (Date.now() - last) : 0;
  const coolingDown = msLeft > 0;
  const waitLabel = (() => {
    const mins = Math.ceil(msLeft / 60000);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  })();
  const lastLabel = (() => {
    if (!last) return null;
    try { return format(new Date(last), "d MMM, HH:mm"); } catch { return null; }
  })();

  const send = async () => {
    setSending(true);
    try {
      const res = await fetch("/api/groups/remind-picks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId: group.id, meetingId: meeting.id, message: text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Couldn't send the reminder. Please try again.");
      } else {
        toast.success(`Reminder sent to ${data.sent} player${data.sent !== 1 ? "s" : ""}.`);
        onGroupUpdate({ last_picks_reminder_at: new Date().toISOString() });
        setOpen(false);
      }
    } catch {
      toast.error("Couldn't send the reminder. Please try again.");
    }
    setSending(false);
  };

  const openWhatsApp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(waText)}`, "_blank", "noopener,noreferrer");
  };

  const copyNudge = () => {
    navigator.clipboard.writeText(waText)
      .then(() => toast.success("Message copied."))
      .catch(() => toast.error("Couldn't copy. Select the text and copy it by hand."));
  };

  return (
    <div className="rounded-3xl border p-5 space-y-3" style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}>
      <div className="flex items-center gap-2">
        <Clock className="w-5 h-5 text-green-500" />
        <h2 className="font-semibold text-base" style={{ color: "var(--text-primary)" }}>Pick reminders</h2>
      </div>
      <p className="text-sm" style={{ color: "var(--text-muted)" }}>
        Email the players who haven&apos;t submitted their selections for a meeting, or nudge them in your WhatsApp group. Players who have submitted never get it.
      </p>

      <div>
        <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Meeting</label>
        <select value={meeting.id}
          onChange={e => { setMeetingId(e.target.value); setEdited(false); setWaEdited(false); }}
          disabled={sending}
          className="w-full h-12 rounded-xl border px-3 text-base bg-white"
          style={{ borderColor: "var(--border)" }}>
          {sorted.map(m => (
            <option key={m.id} value={m.id}>{m.name} · {dayLabel(m.date)}</option>
          ))}
        </select>
      </div>

      {!racesAvailable ? (
        <p className="text-sm rounded-xl px-3 py-2 bg-amber-50 text-amber-700 border border-amber-200">
          Races for this meeting haven&apos;t been added yet. You can send a reminder once they are.
        </p>
      ) : closed ? (
        <p className="text-sm rounded-xl px-3 py-2 bg-slate-50 text-slate-600 border border-slate-200">
          Selections for this meeting have closed.
        </p>
      ) : missing.length === 0 ? (
        <p className="text-sm font-semibold text-green-600">Everyone has submitted ✓</p>
      ) : !open ? (
        <>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            {missing.length} player{missing.length !== 1 ? "s haven't" : " hasn't"} submitted yet.
          </p>
          <button onClick={() => setOpen(true)} disabled={coolingDown}
            className="w-full h-12 rounded-2xl text-white text-sm font-bold transition-all active:scale-95 disabled:opacity-50"
            style={{ background: "linear-gradient(135deg, #22c55e 0%, #16a34a 100%)" }}>
            {coolingDown ? `Next reminder in ${waitLabel}` : `Remind ${missing.length} player${missing.length !== 1 ? "s" : ""} to pick`}
          </button>
        </>
      ) : (
        <div className="space-y-3">
          <textarea value={text} onChange={e => { setText(e.target.value); setEdited(true); }}
            maxLength={1000} rows={5}
            className="w-full rounded-xl border px-3 py-2 text-base"
            style={{ borderColor: "var(--border)" }} />
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            {text.length}/1000 · Goes to {missing.length} player{missing.length !== 1 ? "s" : ""}, each by their own email, with a button to make their selections. Replies come to you.
          </p>
          <div className="flex gap-2">
            <button onClick={send} disabled={sending || !text.trim()}
              className="flex-1 h-12 rounded-2xl text-white text-sm font-bold disabled:opacity-50 transition-all active:scale-95"
              style={{ background: "linear-gradient(135deg, #22c55e 0%, #16a34a 100%)" }}>
              {sending ? "Sending..." : `Send to ${missing.length} player${missing.length !== 1 ? "s" : ""}`}
            </button>
            <button onClick={() => setOpen(false)} disabled={sending}
              className="px-4 h-12 rounded-2xl border border-slate-200 text-sm font-semibold text-slate-600">Cancel</button>
          </div>
        </div>
      )}

      {racesAvailable && !closed && missing.length > 0 && (
        <div className="pt-3 border-t space-y-3" style={{ borderColor: "var(--border)" }}>
          {!waOpen ? (
            <button onClick={() => { setWaEdited(false); setWaOpen(true); }}
              className="w-full h-12 rounded-2xl text-white text-sm font-bold transition-all active:scale-95"
              style={{ background: "linear-gradient(135deg, #25D366 0%, #128C7E 100%)" }}>
              WhatsApp nudge ({missing.length} yet to pick)
            </button>
          ) : (
            <>
              <textarea value={waText} onChange={e => { setWaText(e.target.value); setWaEdited(true); }}
                rows={8}
                className="w-full rounded-xl border px-3 py-2 text-base"
                style={{ borderColor: "var(--border)" }} />
              <div className="flex gap-2">
                <button onClick={openWhatsApp} disabled={!waText.trim()}
                  className="flex-1 h-12 rounded-2xl text-white text-sm font-bold disabled:opacity-50 transition-all active:scale-95"
                  style={{ background: "linear-gradient(135deg, #25D366 0%, #128C7E 100%)" }}>
                  Open WhatsApp
                </button>
                <button onClick={copyNudge} disabled={!waText.trim()}
                  className="px-4 h-12 rounded-2xl border border-slate-200 text-sm font-semibold text-slate-600">Copy</button>
                <button onClick={() => setWaOpen(false)}
                  className="px-4 h-12 rounded-2xl border border-slate-200 text-sm font-semibold text-slate-600">Close</button>
              </div>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Opens WhatsApp with this message ready. Choose your group and send. The list updates as players submit, and you can edit the text first.
              </p>
            </>
          )}
        </div>
      )}

      {lastLabel && (
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Last pick reminder sent {lastLabel}. One can be sent every 3 hours.
        </p>
      )}
    </div>
  );
}
