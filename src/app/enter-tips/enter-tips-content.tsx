"use client";

import { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Trophy, Star, CheckCircle, Lock, Send } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import RaceEntryDeadlineClock, { isDeadlinePassed } from "@/components/racing/race-entry-deadline-clock";
import { isChristmasSeason, FestiveStrip, CandyDivider, Bauble } from "@/components/seasonal/christmas";

// Saddlecloth colours for runner numbers 1 to 8 (repeats from 9).
const CLOTHS = [
  { bg: "#D32F2F", fg: "#FFFFFF", border: "#D32F2F" },
  { bg: "#FFFFFF", fg: "#1E293B", border: "#94A3B8" },
  { bg: "#1976D2", fg: "#FFFFFF", border: "#1976D2" },
  { bg: "#FBC02D", fg: "#412402", border: "#FBC02D" },
  { bg: "#2E7D32", fg: "#FFFFFF", border: "#2E7D32" },
  { bg: "#212121", fg: "#FFFFFF", border: "#212121" },
  { bg: "#F57C00", fg: "#FFFFFF", border: "#F57C00" },
  { bg: "#EC407A", fg: "#FFFFFF", border: "#EC407A" },
];

// Course badge colours, handed out in the order courses first appear.
const COURSE_COLOURS = [
  { bg: "#E1F5EE", fg: "#085041" },
  { bg: "#EEEDFE", fg: "#3C3489" },
  { bg: "#FAECE7", fg: "#712B13" },
  { bg: "#E6F1FB", fg: "#0C447C" },
  { bg: "#FAEEDA", fg: "#633806" },
  { bg: "#FBEAF0", fg: "#72243E" },
];

// Race Name convention: "Course | Race name". Without a "|" the name is shown as before.
function splitRaceName(name?: string | null): { course: string | null; title: string } {
  if (!name) return { course: null, title: "" };
  const idx = name.indexOf("|");
  if (idx === -1) return { course: null, title: name.trim() };
  const course = name.slice(0, idx).trim();
  const title = name.slice(idx + 1).trim();
  return { course: course || null, title };
}

export default function EnterTipsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const meetingId = searchParams.get("meetingId");
  const groupId = searchParams.get("groupId");
  const supabase = createClient();

  const [meeting, setMeeting] = useState<any>(null);
  const [races, setRaces] = useState<any[]>([]);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [name, setName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [nameSubmitted, setNameSubmitted] = useState(false);
  const [selections, setSelections] = useState<Record<string, string | null>>({});
  const [bestChance, setBestChance] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [alreadyEntered, setAlreadyEntered] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checkingName, setCheckingName] = useState(false);
  const [saving, setSaving] = useState(false);
  const [, setTick] = useState(0);
  const [meetingDate, setMeetingDate] = useState<string | null>(null);
  const [firstRaceTime, setFirstRaceTime] = useState<string | null>(null);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [organiserNote, setOrganiserNote] = useState<string | null>(null);
  const festive = isChristmasSeason(new Date());
  const [notMember, setNotMember] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!meetingId) return;
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push(`/login?next=/enter-tips?meetingId=${meetingId}&groupId=${groupId}`); return; }
      setUserEmail(user.email ?? "");

      const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).single();
      if (profile?.full_name) {
        const parts = profile.full_name.trim().split(" ");
        setFirstName(parts[0] || "");
        setLastName(parts.slice(1).join(" ") || "");
      }

      const [{ data: meetingData }, { data: racesData }] = await Promise.all([
        supabase.from("meetings").select("*").eq("id", meetingId).single(),
        supabase.from("races").select("*").eq("meeting_id", meetingId).order("race_number"),
      ]);

      setMeeting(meetingData);
      setRaces(racesData ?? []);

      // The organiser's note (same field as the leaderboard note), shown at the top of the pick screen.
      if (groupId) {
        const { data: g } = await supabase.from("groups").select("leaderboard_note, member_emails").eq("id", groupId).maybeSingle();
        const note = (g as any)?.leaderboard_note;
        if (g && !(((g as any).member_emails || []) as string[]).includes(user.email ?? "")) setNotMember(true); 
        if (typeof note === "string" && note.trim()) setOrganiserNote(note.trim());
      }

      // Already entered? Open the entry for editing (the lock still applies).
      let existingQuery = supabase.from("entries").select("id, participant_name, selections")
        .eq("meeting_id", meetingId).eq("user_email", user.email ?? "");
      if (groupId) existingQuery = existingQuery.eq("group_id", groupId);
      else existingQuery = existingQuery.is("group_id", null);
      const { data: existing } = await existingQuery.maybeSingle();
      if (existing) {
        const sel: Record<string, string | null> = {};
        let bc: string | null = null;
        for (const s of (existing.selections || []) as any[]) {
          if (s.horse_name) sel[s.race_id] = s.horse_name;
          if (s.is_best_chance) bc = s.race_id;
        }
        setSelections(sel);
        setBestChance(bc);
        setEditingEntryId(existing.id);
        setName(existing.participant_name || "");
        setNameSubmitted(true);
      }

      if (meetingData?.date) {
        setMeetingDate(meetingData.date);
        const sorted = (racesData ?? []).filter((r: any) => r.race_time).sort((a: any, b: any) => a.race_time.localeCompare(b.race_time));
        if (sorted.length > 0) setFirstRaceTime(sorted[0].race_time);
      }

      setLoading(false);
    };
    load();
  }, [meetingId]);

  const checkExistingEntry = async () => {
    let query = supabase.from("entries").select("id").eq("meeting_id", meetingId!).eq("user_email", userEmail);
    if (groupId) query = query.eq("group_id", groupId);
    else query = query.is("group_id", null);
    const { data } = await query;
    return data && data.length > 0;
  };

  const handleNameContinue = async () => {
    setCheckingName(true);
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    setName(fullName);
    const exists = await checkExistingEntry();
    if (exists) setAlreadyEntered(true);
    setNameSubmitted(true);
    setCheckingName(false);
  };

  const handleSelect = (raceId: string, horseName: string) => {
    const newVal = selections[raceId] === horseName ? null : horseName;
    setSelections(prev => ({ ...prev, [raceId]: newVal }));
    if (bestChance === raceId && !newVal) setBestChance(null);
  };

  const allSelected = races.length > 0 && races.every(r => selections[r.id]);
  const isNonRunner = (race: any, horseName?: string | null) =>
    !!horseName && (race.horses || []).some((h: any) => h.name === horseName && h.non_runner);
  const hasNonRunnerPick = races.some(r => isNonRunner(r, selections[r.id]));

  // Lock time shown to players: first race minus 30 minutes (HH:MM).
  const lockLabel = (() => {
    if (!firstRaceTime || !/^\d{2}:\d{2}$/.test(firstRaceTime)) return null;
    const [h, m] = firstRaceTime.split(":").map(Number);
    const t = h * 60 + m - 30;
    if (t < 0) return null;
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  })();

  // Courses in the order they appear, for badge colours and the summary line.
  const courseList = Array.from(
    new Set(races.map(r => splitRaceName(r.race_name).course).filter(Boolean) as string[])
  );
  const courseStyle = (course: string) =>
    COURSE_COLOURS[Math.max(0, courseList.indexOf(course)) % COURSE_COLOURS.length];

  const handleSubmit = async () => {
    if (isDeadlinePassed(meetingDate!, firstRaceTime!)) {
      toast.error("Entry deadline has passed. Picks are now locked.");
      return;
    }
    if (hasNonRunnerPick) {
      toast.error("One or more of your picks is a non-runner. Please change them first.");
      return;
    }
    const selArray = races.map(r => ({
      race_id: r.id,
      race_number: r.race_number,
      horse_name: selections[r.id] || "",
      is_best_chance: bestChance === r.id,
      finish_position: null,
    }));

    // Editing an existing entry: one atomic, server-checked update.
    if (editingEntryId) {
      setSaving(true);
      const { error } = await supabase.rpc("update_my_picks", { p_entry_id: editingEntryId, p_selections: selArray });
      if (error) {
        toast.error(error.message || "Couldn't update your picks. Please try again.");
      } else {
        setSubmitted(true);
        toast.success("Picks updated! Good luck!");
      }
      setSaving(false);
      return;
    }

    const exists = await checkExistingEntry();
    if (exists) {
      toast.error("You have already submitted an entry for this meeting.");
      setAlreadyEntered(true);
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("entries").insert({
      meeting_id: meetingId,
      group_id: groupId || null,
      user_email: userEmail,
      participant_name: name.trim(),
      selections: selArray,
      total_points: 0,
      submitted: true,
    });
    if (error) {
      if (error.code === "23505") {
        toast.error("You have already submitted an entry for this meeting.");
        setAlreadyEntered(true);
      } else {
        toast.error("Failed to submit entry. Please try again.");
      }
    } else {
      setSubmitted(true);
      toast.success("Entry submitted! Good luck!");
    }
    setSaving(false);
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg)" }}>
      <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!meeting) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg)", color: "var(--text-muted)" }}>
      Meeting not found.
    </div>
  );

  if (notMember) return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center" style={{ background: "var(--bg)" }}>
      <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mb-4">
        <Trophy className="w-8 h-8 text-amber-500" />
      </div>
      <h2 className="text-2xl font-bold mb-2" style={{ color: "var(--text-primary)" }}>You&apos;re not a player in this competition</h2>
      <p className="mb-6" style={{ color: "var(--text-muted)" }}>Only players can make picks. If you organise it, go back and tap &quot;Play too&quot;.</p>
      <Link href={`/group/${groupId}`} className="text-sm underline" style={{ color: "var(--text-muted)" }}>Back to competition</Link>
    </div>
  );

  if (meeting.status !== "open") {
    const messages: Record<string, { title: string; body: string }> = {
      upcoming:  { title: "Not Open Yet",     body: "This meeting isn't open for entries yet. Check back soon!" },
      closed:    { title: "Entries Closed",    body: "This meeting is no longer accepting entries." },
      completed: { title: "Meeting Completed", body: "This meeting has finished. Check the leaderboard for results." },
    };
    const msg = messages[meeting.status] || { title: "Unavailable", body: "Entries are not available for this meeting." };
    return (
      <div className="min-h-screen flex flex-col items-center px-4 pt-8 pb-24" style={{ background: "var(--bg)" }}>
        <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
          <Trophy className="w-8 h-8 text-slate-400" />
        </div>
        <h2 className="text-2xl font-bold mb-2" style={{ color: "var(--text-primary)" }}>{msg.title}</h2>
        <p className="mb-6" style={{ color: "var(--text-muted)" }}>{msg.body}</p>
        <Link href="/" className="text-sm underline" style={{ color: "var(--text-muted)" }}>Back to home</Link>
      </div>
    );
  }

  if (races.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center px-4 pt-8 pb-24" style={{ background: "var(--bg)" }}>
        <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
          <Trophy className="w-8 h-8 text-slate-400" />
        </div>
        <h2 className="text-2xl font-bold mb-2" style={{ color: "var(--text-primary)" }}>Races Not Yet Available</h2>
        <p className="mb-6 text-center" style={{ color: "var(--text-muted)" }}>
          {meeting.name} is open, but races haven&apos;t been added yet. Check back closer to the meeting.
        </p>
        {groupId
          ? <Link href={`/group/${groupId}`} className="text-sm underline" style={{ color: "var(--text-muted)" }}>Back to competition</Link>
          : <Link href="/" className="text-sm underline" style={{ color: "var(--text-muted)" }}>Back to home</Link>
        }
      </div>
    );
  }

  if (meetingDate && firstRaceTime && isDeadlinePassed(meetingDate, firstRaceTime)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center" style={{ background: "var(--bg)" }}>
        <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
          <Lock className="w-8 h-8 text-red-400" />
        </div>
        <h2 className="text-2xl font-bold mb-2" style={{ color: "var(--text-primary)" }}>Entries Locked</h2>
        <p className="mb-2" style={{ color: "var(--text-muted)" }}>The entry deadline has passed (30 minutes before the first race).</p>
        {firstRaceTime && <p className="text-sm mb-6" style={{ color: "var(--text-muted)" }}>First race: <span className="font-semibold">{firstRaceTime}</span></p>}
        <Link href="/" className="text-sm underline" style={{ color: "var(--text-muted)" }}>Back to home</Link>
      </div>
    );
  }

  if (submitted) return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center" style={{ background: "var(--bg)" }}>
      <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mb-4">
        <CheckCircle className="w-8 h-8 text-emerald-500" />
      </div>
      <h2 className="text-2xl font-bold text-slate-900 mb-2">{editingEntryId ? "Picks Updated!" : "Entry Submitted!"}</h2>
      <p className="text-slate-500 mb-3">Good luck, {name}. Check the leaderboard once results are in.</p>
      <p className="text-sm text-slate-500 mb-6">
        Changed your mind or a non-runner?{" "}
        <a href={`/enter-tips?meetingId=${meetingId}${groupId ? `&groupId=${groupId}` : ""}`} className="underline font-semibold">
          Change my picks{lockLabel ? ` until ${lockLabel}` : ""}
        </a>
      </p>
      {groupId
        ? <Link href={`/group/${groupId}`} className="text-sm text-slate-500 underline">Back to competition</Link>
        : <Link href="/" className="text-sm text-slate-500 underline">Back to home</Link>
      }
    </div>
  );

  if (nameSubmitted && alreadyEntered) return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center" style={{ background: "var(--bg)" }}>
      <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mb-4">
        <Trophy className="w-8 h-8 text-amber-500" />
      </div>
      <h2 className="text-2xl font-bold mb-2" style={{ color: "var(--text-primary)" }}>Already Entered</h2>
      <p className="mb-6" style={{ color: "var(--text-muted)" }}><strong>{name || userEmail}</strong> has already submitted an entry for this meeting.</p>
      {groupId
        ? <Link href={`/group/${groupId}`} className="text-sm underline" style={{ color: "var(--text-muted)" }}>Back to competition</Link>
        : <Link href="/" className="text-sm underline" style={{ color: "var(--text-muted)" }}>Back to home</Link>
      }
    </div>
  );

  if (!nameSubmitted) return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4" style={{ background: "var(--bg)" }}>
      <div className="w-full max-w-sm mt-4">
        {meetingDate && firstRaceTime && (
          <RaceEntryDeadlineClock meetingDate={meetingDate} firstRaceTime={firstRaceTime} />
        )}
        <h1 className="text-3xl font-bold text-slate-900 mb-1">{meeting.name}</h1>
        <p className="text-slate-500 mb-6">Enter your name to start picking horses.</p>
        <div className="space-y-4 mb-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input type="email" value={userEmail} disabled
              className="w-full h-12 rounded-xl border border-slate-200 px-4 text-sm bg-slate-50 text-slate-500 cursor-not-allowed" />
            <p className="text-xs text-slate-400 mt-1">Unique identifier — cannot be changed</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">First Name</label>
            <input placeholder="First name" value={firstName} onChange={e => setFirstName(e.target.value)}
              className="w-full h-12 rounded-xl border border-slate-200 px-4 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-400" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Surname</label>
            <input placeholder="Surname" value={lastName} onChange={e => setLastName(e.target.value)}
              onKeyDown={e => e.key === "Enter" && firstName.trim() && handleNameContinue()}
              className="w-full h-12 rounded-xl border border-slate-200 px-4 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-400" />
          </div>
        </div>
        <button onClick={handleNameContinue} disabled={!firstName.trim() || checkingName}
          className="w-full h-12 bg-slate-900 hover:bg-slate-700 text-white rounded-xl text-base font-semibold disabled:opacity-50">
          {checkingName ? "Checking..." : "Continue"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)" }}>
      <div className="max-w-xl mx-auto px-4 py-10">
       {meetingDate && firstRaceTime && (
          <RaceEntryDeadlineClock meetingDate={meetingDate} firstRaceTime={firstRaceTime} />
        )}
        {festive && (
          <FestiveStrip
            title={`Happy Christmas${firstName.trim() ? `, ${firstName.trim()}` : ""}!`}
            sub={lockLabel ? `Picks close ${lockLabel} · good luck` : "Good luck"}
          />
        )}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900">{meeting.name}</h1>

          <p className="mt-2 text-sm font-medium text-slate-600">
            {races.length} race{races.length !== 1 ? "s" : ""}
            {courseList.length > 0 && ` · ${courseList.join(", ")}`}
            {lockLabel && ` · Picks close ${lockLabel}`}
          </p>

          {organiserNote && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 mb-1">Organiser&apos;s note</p>
              <p className="text-sm text-amber-900 whitespace-pre-wrap">{organiserNote}</p>
            </div>
          )}

          <p className="text-slate-500 mt-4">
            Pick one horse per race · Mark your <span className="text-amber-500 font-semibold">Best Chance</span> for double points
          </p>
          <p className="text-xs text-slate-400 mt-2">
            If a horse you pick is a non-runner and you haven&apos;t changed it by the lock, it is replaced by the S.P. favourite.
          </p>
          {editingEntryId && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              You&apos;ve already entered. You can change your picks{lockLabel ? ` until ${lockLabel}` : " until the lock"}.
            </div>
          )}
          {hasNonRunnerPick && (
            <div className="mt-3 rounded-xl border-2 border-red-400 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
              ⚠️ One or more of your picks is a non-runner. Choose another horse in each affected race, then tap {editingEntryId ? "Update my picks" : "Submit Entry"}.
            </div>
          )}
        </div>

        <div className="space-y-4 mb-8">
          {races.map(race => {
            const { course, title } = splitRaceName(race.race_name);
            const cs = course ? courseStyle(course) : null;
            return (
               <div key={race.id} className={`bg-white rounded-2xl p-5 border border-slate-100 ${festive ? "overflow-hidden" : ""}`}>
                {festive && <CandyDivider className="-mx-5 -mt-5 mb-4" />}
                 
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {course && cs && (
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full" style={{ background: cs.bg, color: cs.fg }}>
                          {course}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Race {race.race_number}</span>
                      {race.race_time && <span className="text-xs text-slate-400">🕐 {race.race_time}</span>}
                    </div>
                    {title && <h3 className="font-semibold text-slate-900 mt-1">{title}</h3>}
                  </div>
                  <button
                    onClick={() => setBestChance(bestChance === race.id ? null : race.id)}
                    disabled={!selections[race.id]}
                    className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                      bestChance === race.id
                        ? "bg-amber-400 border-amber-400 text-white"
                        : "border-slate-200 text-slate-400 hover:border-amber-300 hover:text-amber-500 disabled:opacity-30"
                    }`}
                  >
                    {festive && bestChance === race.id ? <Bauble size={14} /> : <Star className="w-3.5 h-3.5" />}
                    Best Chance
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  {(race.horses || []).map((horse: any, hi: number) => {
                    const selected = selections[race.id] === horse.name;
                    const nr = !!horse.non_runner;
                    const n = Number(horse.number) || hi + 1;
                    const cloth = CLOTHS[(((n - 1) % 8) + 8) % 8];
                    const form = typeof horse.form === "string" ? horse.form.trim() : "";
                    return (
                      <button key={horse.name}
                        aria-pressed={selected}
                        disabled={nr && !selected}
                        onClick={() => handleSelect(race.id, selected ? "" : horse.name)}
                        className={`flex items-start gap-3 px-3 py-3 rounded-xl border-2 text-sm font-medium transition-all text-left w-full ${
                          nr && selected
                            ? "bg-red-50 border-red-400"
                            : nr
                            ? "bg-red-50 border-red-200 cursor-not-allowed"
                            : selected
                            ? "bg-green-50 border-green-500"
                            : "bg-slate-50 border-slate-200 hover:border-slate-400"
                        }`}
                      >
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold flex-shrink-0"
                          style={{
                            background: cloth.bg,
                            color: cloth.fg,
                            border: `1px solid ${cloth.border}`,
                            opacity: nr ? 0.5 : 1,
                          }}
                        >
                          {horse.number}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className={`font-semibold text-base leading-tight ${nr ? "line-through text-slate-400" : "text-slate-900"}`}>
                            {horse.name}
                            {nr && <span className="ml-2 text-xs font-bold text-red-600 no-underline inline-block" style={{ textDecoration: "none" }}>Non-runner</span>}
                          </div>
                          <div className="text-xs mt-1 leading-snug text-slate-500">
                            {horse.jockey?.trim() ? `J. ${horse.jockey}` : ""}
                            {horse.jockey?.trim() && horse.trainer?.trim() ? " · " : ""}
                            {horse.trainer?.trim() ? `T. ${horse.trainer}` : ""}
                            {!horse.jockey?.trim() && !horse.trainer?.trim() && <span className="italic opacity-50">No jockey/trainer info</span>}
                          </div>
                          {form && !nr && (
                            <div className="text-xs mt-1 font-mono text-slate-400">Form: {form}</div>
                          )}
                        </div>
                        {selected && (
                          <div className="flex-shrink-0 mt-0.5">
                            <CheckCircle className={`w-6 h-6 ${nr ? "text-red-500" : "text-green-600"}`} />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {selections[race.id] && (
                  <p className="text-xs text-slate-400 mt-3">
                    Selected: <span className="font-semibold text-slate-700">{selections[race.id]}</span>
                    {bestChance === race.id && <span className="ml-2 text-amber-500 font-semibold">★ Best Chance</span>}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {!bestChance && allSelected && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-700 mb-4">
            <Star className="w-4 h-4 inline mr-1" /> Don&apos;t forget to mark your <strong>Best Chance</strong> — it scores double points!
          </div>
        )}
        <button onClick={handleSubmit} disabled={!allSelected || !bestChance || saving || hasNonRunnerPick}
          className="w-full h-12 bg-slate-900 hover:bg-slate-700 text-white rounded-xl text-base font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
          <Send className="w-4 h-4" />
          {saving ? "Saving..." : editingEntryId ? "Update my picks" : "Submit Entry"}
        </button>
        <p className="text-center text-xs text-slate-400 mt-3">
          {Object.values(selections).filter(Boolean).length} of {races.length} races selected
        </p>
      </div>
    </div>
  );
}
