"use client";

import { useState, useEffect, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Plus, Trash2, Check, Trophy, ChevronDown, ChevronUp,
  Pencil, AlertCircle, X, Zap, RefreshCw, Lock, ClipboardPaste
} from "lucide-react";

const EMPTY_FORM = {
  race_number: "", race_name: "", race_type: "Thoroughbred",
  distance: "", race_time: "", horses: [{ number: 1, name: "", jockey: "", trainer: "" }]
};

const EMPTY_SHEETS_FORM = {
  race_number: "", race_name: "", race_time: "", distance: "", paste: "",
};

// Credentials for the Racing API live server-side only (RACING_API_USERNAME/PASSWORD
// env vars, read by /api/racing) — nothing is sent from the browser.
async function racingApiCall(endpoint: string) {
  const res = await fetch("/api/racing", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || `API error ${res.status}`);
  }
  return res.json();
}

function parseSheetsRows(paste: string) {
  return paste
    .split("\n")
    .map(line => line.trim())
    .filter(line => line.length > 0)
    .map((line, idx) => {
      const cols = line.includes("\t") ? line.split("\t") : line.split(",");
      const [colNumber, colName, colJockey, colTrainer, colForm] = cols.map(c => (c ?? "").trim());
      return {
        number: Number(colNumber) || idx + 1,
        name: colName || "",
        jockey: colJockey || "",
        trainer: colTrainer || "",
        form: colForm || "",
      };
    })
    .filter(h => h.name);
}

export default function AdminRacesContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const meetingId = searchParams.get("meetingId");
  const supabase = createClient();

  const [meeting, setMeeting] = useState<any>(null);
  const [races, setRaces] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [results, setResults] = useState<Record<string, any>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [savingResult, setSavingResult] = useState<Record<string, boolean>>({});
  const [editingRace, setEditingRace] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingRace, setDeletingRace] = useState<string | null>(null);
  const [nonRunnerPanel, setNonRunnerPanel] = useState<any>(null);
  const [nonRunnerReplacement, setNonRunnerReplacement] = useState("");
  const [nonRunnerEntries, setNonRunnerEntries] = useState<any[]>([]);
  const [applyingNonRunner, setApplyingNonRunner] = useState(false);
  const [apiCourse, setApiCourse] = useState("");
  const [apiDate, setApiDate] = useState(new Date().toISOString().slice(0, 10));
  const [showApiImport, setShowApiImport] = useState(false);
  const [apiImporting, setApiImporting] = useState(false);
  const [apiImportResult, setApiImportResult] = useState<any>(null);
  const [apiImportError, setApiImportError] = useState("");
  const [fetchingResults, setFetchingResults] = useState(false);
  const [fetchResultsMsg, setFetchResultsMsg] = useState("");
  const [showResultsForm, setShowResultsForm] = useState(false);
  const [joinDeadline, setJoinDeadline] = useState("");
  const [editingDeadline, setEditingDeadline] = useState(false);
  const [savingDeadline, setSavingDeadline] = useState(false);
  const [showSheetsImport, setShowSheetsImport] = useState(false);
  const [sheetsForm, setSheetsForm] = useState(EMPTY_SHEETS_FORM);
  const [sheetsSaving, setSheetsSaving] = useState(false);
  const [sheetsError, setSheetsError] = useState("");

  const load = useCallback(async () => {
    if (!meetingId) return;
    const [{ data: m }, { data: raceList }] = await Promise.all([
      supabase.from("meetings").select("*").eq("id", meetingId).single(),
      supabase.from("races").select("*").eq("meeting_id", meetingId).order("race_number"),
    ]);
    setMeeting(m);
    setRaces(raceList ?? []);
    if (m?.close_at) setJoinDeadline(format(new Date(m.close_at), "yyyy-MM-dd'T'HH:mm"));
    const r: Record<string, any> = {};
    (raceList ?? []).forEach((race: any) => {
      r[race.id] = { result_1st: race.result_1st || "", result_2nd: race.result_2nd || "", result_3rd: race.result_3rd || "" };
    });
    setResults(r);
    setLoading(false);
  }, [meetingId]);

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/login"); return; }
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
      if (profile?.role !== "admin") { router.push("/"); return; }
      setIsAdmin(true);
      await load();
    };
    init();
  }, [meetingId]);

  // Returns { ok, failedCount } instead of silently swallowing failures, so
  // callers (handleSaveResult etc.) can tell the admin exactly what didn't
  // stick rather than showing a blanket "success" toast regardless.
  const recalcPoints = async (raceList: any[]): Promise<{ ok: boolean; failedCount: number }> => {
    const { data: entries, error: fetchError } = await supabase.from("entries").select("*").eq("meeting_id", meetingId!);
    if (fetchError) {
      toast.error(`Couldn't load entries to recalculate scores: ${fetchError.message}`);
      return { ok: false, failedCount: 0 };
    }
    if (!entries || !meeting) return { ok: true, failedCount: 0 };
    const p1 = meeting.points_1st ?? 3;
    const p2 = meeting.points_2nd ?? 2;
    const p3 = meeting.points_3rd ?? 1;
    const bc1 = meeting.best_chance_multiplier_1st ?? 2;
    const bc2 = meeting.best_chance_multiplier_2nd ?? 2;
    const bc3 = meeting.best_chance_multiplier_3rd ?? 2;
    const raceMap: Record<string, any> = {};
    raceList.forEach(r => { raceMap[r.id] = r; });
    const failedEntries: string[] = [];
    for (const entry of entries) {
      let total = 0;
      const updatedSelections = (entry.selections || []).map((sel: any) => {
        const race = raceMap[sel.race_id];
        if (!race || !race.result_entered) return sel;
        let pts = 0; let multiplier = 1; let finish_position = null;
        if      (sel.horse_name === race.result_1st) { pts = p1; multiplier = bc1; finish_position = 1; }
        else if (sel.horse_name === race.result_2nd) { pts = p2; multiplier = bc2; finish_position = 2; }
        else if (sel.horse_name === race.result_3rd) { pts = p3; multiplier = bc3; finish_position = 3; }
        if (sel.is_best_chance) pts *= multiplier;
        total += pts;
        return { ...sel, finish_position };
      });
      const { error } = await supabase.from("entries").update({ selections: updatedSelections, total_points: total }).eq("id", entry.id);
      if (error) failedEntries.push(entry.participant_name || entry.user_email || entry.id);
    }
    if (failedEntries.length > 0) {
      toast.error(`Scores failed to update for ${failedEntries.length} entr${failedEntries.length === 1 ? "y" : "ies"}: ${failedEntries.slice(0, 3).join(", ")}${failedEntries.length > 3 ? "…" : ""}`);
    }
    return { ok: failedEntries.length === 0, failedCount: failedEntries.length };
  };

  const maybeAutoCompleteMeeting = async (raceList: any[]): Promise<boolean> => {
    // A meeting is only truly "done" once every one of its races has a result entered.
    // Auto-flip its status here so completion never depends on an admin remembering
    // to also update the separate Status dropdown on the Meetings page.
    if (!meetingId || raceList.length === 0) return true;
    const allResultsIn = raceList.every((r: any) => r.result_entered);
    if (allResultsIn && meeting?.status !== "completed") {
      const { error } = await supabase.from("meetings").update({ status: "completed" }).eq("id", meetingId);
      if (error) { toast.error(`Couldn't mark meeting completed: ${error.message}`); return false; }
    } else if (!allResultsIn && meeting?.status === "completed") {
      // A result was cleared/edited after being marked complete — reopen it.
      const { error } = await supabase.from("meetings").update({ status: "open" }).eq("id", meetingId);
      if (error) { toast.error(`Couldn't reopen meeting: ${error.message}`); return false; }
    }
    return true;
  };

  const handleSaveResult = async (raceId: string) => {
    setSavingResult(s => ({ ...s, [raceId]: true }));
    const r = results[raceId];
    const { error: saveError } = await supabase.from("races").update({ ...r, result_entered: true }).eq("id", raceId);
    if (saveError) {
      toast.error(`Failed to save result: ${saveError.message}`);
      setSavingResult(s => ({ ...s, [raceId]: false }));
      return;
    }
    const { data: raceList, error: fetchError } = await supabase.from("races").select("*").eq("meeting_id", meetingId!);
    if (fetchError) {
      toast.error(`Result saved, but couldn't reload races to recalculate scores: ${fetchError.message}`);
      setSavingResult(s => ({ ...s, [raceId]: false }));
      return;
    }
    const { ok: recalcOk } = await recalcPoints(raceList ?? []);
    const completeOk = await maybeAutoCompleteMeeting(raceList ?? []);
    await load();
    if (recalcOk && completeOk) {
      toast.success("Result saved and scores updated!");
    } else {
      toast.error("Result was saved, but some scores may not have updated — check entries before relying on the leaderboard.");
    }
    setSavingResult(s => ({ ...s, [raceId]: false }));
  };

  const handleSaveJoinDeadline = async () => {
    setSavingDeadline(true);
    const { error } = await supabase.from("meetings").update({ close_at: joinDeadline ? new Date(joinDeadline).toISOString() : null }).eq("id", meetingId!);
    setEditingDeadline(false);
    setSavingDeadline(false);
    if (error) {
      toast.error(`Failed to save join deadline: ${error.message}`);
      return;
    }
    toast.success("Join deadline saved.");
    load();
  };

    const handleCreateRace = async () => {
    if (!/^\d{2}:\d{2}$/.test(form.race_time)) { toast.error("Please set the race time (24-hour, e.g. 13:30)."); return; }
    setSaving(true);
    const { error } = await supabase.from("races").insert({
      meeting_id: meetingId,
      race_number: Number(form.race_number),
      race_name: form.race_name,
      race_type: form.race_type,
      distance: form.distance,
      race_time: form.race_time,
      horses: form.horses.filter(h => h.name.trim()),
      result_entered: false,
    });
    if (error) {
      toast.error(`Failed to create race: ${error.message}`);
      setSaving(false);
      return;
    }
    setForm(EMPTY_FORM);
    setShowForm(false);
    const { data: raceList } = await supabase.from("races").select("*").eq("meeting_id", meetingId!);
    await maybeAutoCompleteMeeting(raceList ?? []);
    await load();
    setSaving(false);
    toast.success("Race created!");
  };

  const handleSheetsCreateRace = async () => {
    setSheetsError("");
    if (!sheetsForm.race_number.trim()) { setSheetsError("Please enter a race number."); return; }
    if (!/^\d{2}:\d{2}$/.test(sheetsForm.race_time)) { setSheetsError("Please set the race time (24-hour, e.g. 13:30)."); return; }
    const horses = parseSheetsRows(sheetsForm.paste);
    if (horses.length === 0) { setSheetsError("No runners found in the pasted text. Expected columns: Number, Name, Jockey, Trainer, Form (optional)."); return; }
    setSheetsSaving(true);
    const { error } = await supabase.from("races").insert({
      meeting_id: meetingId,
      race_number: Number(sheetsForm.race_number),
      race_name: sheetsForm.race_name,
      race_type: "Thoroughbred",
      distance: sheetsForm.distance,
      race_time: sheetsForm.race_time,
      horses,
      result_entered: false,
    });
    if (error) {
      setSheetsError(`Failed to create race: ${error.message}`);
      setSheetsSaving(false);
      return;
    }
    setSheetsForm(EMPTY_SHEETS_FORM);
    setShowSheetsImport(false);
    const { data: raceList } = await supabase.from("races").select("*").eq("meeting_id", meetingId!);
    await maybeAutoCompleteMeeting(raceList ?? []);
    await load();
    setSheetsSaving(false);
    toast.success(`Race created with ${horses.length} runners!`);
  };

  const handleSaveEdit = async (raceId: string) => {
    if (!/^\d{2}:\d{2}$/.test(editForm.race_time || "")) { toast.error("Please set the race time (24-hour, e.g. 13:30)."); return; }
    setSavingEdit(true);
    const { error } = await supabase.from("races").update({
      race_number: Number(editForm.race_number),
      race_name: editForm.race_name,
      race_type: editForm.race_type,
      distance: editForm.distance,
      race_time: editForm.race_time,
      horses: editForm.horses.filter((h: any) => h.name?.trim()),
    }).eq("id", raceId);
    if (error) {
      toast.error(`Failed to save changes: ${error.message}`);
      setSavingEdit(false);
      return;
    }
    setEditingRace(null);
    await load();
    setSavingEdit(false);
    toast.success("Race updated!");
  };

  const handleDeleteRace = async (raceId: string) => {
    if (!confirm("Delete this race? This also removes it from every player's picks.")) return;
    setDeletingRace(raceId);
    const { data: entries, error: entriesError } = await supabase.from("entries").select("*").eq("meeting_id", meetingId!);
    if (entriesError) {
      toast.error(`Failed to delete race: couldn't load entries (${entriesError.message})`);
      setDeletingRace(null);
      return;
    }
    const failedUnlinks: string[] = [];
    for (const entry of entries ?? []) {
      const selections = (entry.selections || []).filter((s: any) => s.race_id !== raceId);
      const { error } = await supabase.from("entries").update({ selections }).eq("id", entry.id);
      if (error) failedUnlinks.push(entry.participant_name || entry.user_email || entry.id);
    }
    if (failedUnlinks.length > 0) {
      toast.error(`Couldn't remove this race from ${failedUnlinks.length} entr${failedUnlinks.length === 1 ? "y" : "ies"} — aborting delete so picks stay consistent.`);
      setDeletingRace(null);
      return;
    }
    const { error: deleteError } = await supabase.from("races").delete().eq("id", raceId);
    if (deleteError) {
      toast.error(`Failed to delete race: ${deleteError.message}`);
      setDeletingRace(null);
      return;
    }
    const { data: raceList } = await supabase.from("races").select("*").eq("meeting_id", meetingId!);
    await recalcPoints(raceList ?? []);
    await maybeAutoCompleteMeeting(raceList ?? []);
    await load();
    setDeletingRace(null);
    toast.success("Race deleted.");
  };

  const openNonRunnerPanel = async (raceId: string, horseName: string) => {
    const { data: entries } = await supabase.from("entries").select("*").eq("meeting_id", meetingId!);
    const affected = (entries ?? []).filter((e: any) => (e.selections || []).some((s: any) => s.race_id === raceId && s.horse_name === horseName));
    setNonRunnerEntries(affected);
    setNonRunnerPanel({ raceId, horseName });
    setNonRunnerReplacement("");
  };

  const handleApplyNonRunner = async () => {
    setApplyingNonRunner(true);
    const { raceId, horseName } = nonRunnerPanel;
    const failed: string[] = [];
    for (const entry of nonRunnerEntries) {
      const selections = (entry.selections || []).map((s: any) =>
        s.race_id === raceId && s.horse_name === horseName ? { ...s, horse_name: nonRunnerReplacement } : s
      );
      const { error } = await supabase.from("entries").update({ selections }).eq("id", entry.id);
      if (error) failed.push(entry.participant_name || entry.user_email || entry.id);
    }
    const { data: raceList } = await supabase.from("races").select("*").eq("meeting_id", meetingId!);
    const { ok: recalcOk } = await recalcPoints(raceList ?? []);
    setNonRunnerPanel(null);
    await load();
    setApplyingNonRunner(false);
    if (failed.length > 0) {
      toast.error(`Replacement failed for ${failed.length} entr${failed.length === 1 ? "y" : "ies"}: ${failed.slice(0, 3).join(", ")}${failed.length > 3 ? "…" : ""}`);
    } else if (!recalcOk) {
      toast.error("Replacement applied, but scores may not have fully recalculated — check entries.");
    } else {
      toast.success("Non-runner replacement applied!");
    }
  };
  // Flag / un-flag a horse as a non-runner. The horse stays in the list and
  // nobody's picks are touched; players see it struck through and can change.
  const toggleNonRunner = async (raceId: string, horseName: string) => {
    const race = races.find((r: any) => r.id === raceId);
    if (!race) return;
    const horses = (race.horses || []).map((h: any) =>
      h.name === horseName ? { ...h, non_runner: !h.non_runner } : h
    );
    const flagged = !!horses.find((h: any) => h.name === horseName)?.non_runner;
    const { error } = await supabase.from("races").update({ horses }).eq("id", raceId);
    if (error) { toast.error(`Couldn't update: ${error.message}`); return; }
    await load();
    toast.success(flagged ? `${horseName} marked as a non-runner.` : `${horseName} reinstated.`);
  };
  const handleApiImport = async () => {
    if (!apiCourse.trim()) { setApiImportError("Please enter a course name."); return; }
    setApiImporting(true);
    setApiImportError("");
    setApiImportResult(null);
    try {
      const data = await racingApiCall(`racecards/standard?date=${apiDate}`);
      const allRaces = data.racecards || [];
      const courseRaces = allRaces.filter((r: any) => r.course.toLowerCase().startsWith(apiCourse.toLowerCase().trim()));
      if (courseRaces.length === 0) {
        const available = [...new Set(allRaces.map((r: any) => r.course))].join(", ");
        setApiImportError(`No races found for "${apiCourse}". Available today: ${available || "none"}`);
        setApiImporting(false); return;
      }

      // Safety check: this import DELETES every existing race for the meeting
      // before re-inserting. If results are already entered or players have
      // already submitted picks, wiping the races would silently orphan those
      // references (entries would stop scoring for that leg with no error).
      // Confirm explicitly, and say plainly what's at stake.
      if (races.length > 0) {
        const hasResults = races.some((r: any) => r.result_entered);
        const { data: existingEntries, error: entriesCheckError } = await supabase
          .from("entries").select("id").eq("meeting_id", meetingId!).limit(1);
        if (entriesCheckError) {
          setApiImportError(`Couldn't check for existing entries before import: ${entriesCheckError.message}`);
          setApiImporting(false); return;
        }
        const hasEntries = (existingEntries?.length ?? 0) > 0;
        const stakes = hasResults && hasEntries
          ? "This meeting already has results entered AND player entries."
          : hasResults
          ? "This meeting already has results entered."
          : hasEntries
          ? "Players have already submitted entries for this meeting."
          : null;
        const warning = stakes
          ? `${stakes} Importing will DELETE all ${races.length} existing race(s) and replace them with ${courseRaces.length} new one(s) — any picks or results tied to the old races will be lost or stop scoring. This cannot be undone. Continue?`
          : `This will delete the ${races.length} existing race(s) for this meeting and replace them with ${courseRaces.length} imported race(s). Continue?`;
        if (!confirm(warning)) { setApiImporting(false); return; }
      }

      const { error: deleteError } = await supabase.from("races").delete().eq("meeting_id", meetingId!);
      if (deleteError) {
        setApiImportError(`Failed to clear existing races: ${deleteError.message}`);
        setApiImporting(false); return;
      }
      const failedRaceNumbers: number[] = [];
      for (let i = 0; i < courseRaces.length; i++) {
        const r = courseRaces[i];
        const horses = (r.runners || []).map((runner: any) => ({
          number: Number(runner.number) || (i + 1),
          name: runner.horse, jockey: runner.jockey || "", trainer: runner.trainer || "",
        }));
        const { error } = await supabase.from("races").insert({
          meeting_id: meetingId, race_number: i + 1,
          race_name: r.race_name || `Race ${i + 1}`,
          race_time: r.off_time || "", distance: r.distance_f ? `${r.distance_f}f` : "",
          horses, result_entered: false,
        });
        if (error) failedRaceNumbers.push(i + 1);
      }
      if (failedRaceNumbers.length > 0) {
        setApiImportError(`Existing races were cleared, but race #${failedRaceNumbers.join(", ")} failed to import. Reload this page and check before relying on this meeting.`);
        setApiImporting(false); return;
      }
      setApiImportResult({ racesImported: courseRaces.length, course: apiCourse });
      toast.success(`Imported ${courseRaces.length} races from ${apiCourse}!`);
      setShowApiImport(false);
      const { data: raceList } = await supabase.from("races").select("*").eq("meeting_id", meetingId!);
      await maybeAutoCompleteMeeting(raceList ?? []);
      await load();
    } catch (e: any) {
      setApiImportError(e.message || "Import failed.");
    }
    setApiImporting(false);
  };

  const handleFetchResults = async () => {
    setFetchingResults(true);
    setFetchResultsMsg("");
    try {
      const { data: raceList } = await supabase.from("races").select("*").eq("meeting_id", meetingId!);
      const course = encodeURIComponent(meeting?.venue || meeting?.name || "");
      const data = await racingApiCall(`results?date=${meeting?.date}&course=${course}`);
      let resultsApplied = 0;
      const failedRaces: number[] = [];
      for (const race of raceList ?? []) {
        if (!race.race_time) continue;
        const matchedRace = (data.results || []).find((r: any) => r.off_time === race.race_time);
        if (!matchedRace) continue;
        const runners = matchedRace.runners || [];
        const getPos = (pos: number) => runners.find((r: any) => r.position === String(pos))?.horse || "";
        const { error } = await supabase.from("races").update({
          result_1st: getPos(1), result_2nd: getPos(2), result_3rd: getPos(3), result_entered: true,
        }).eq("id", race.id);
        if (error) { failedRaces.push(race.race_number); continue; }
        resultsApplied++;
      }
      const { data: updatedRaces } = await supabase.from("races").select("*").eq("meeting_id", meetingId!);
      const { ok: recalcOk } = await recalcPoints(updatedRaces ?? []);
      const completeOk = await maybeAutoCompleteMeeting(updatedRaces ?? []);
      await load();
      const failedNote = failedRaces.length > 0 ? ` (race ${failedRaces.join(", ")} failed to save)` : "";
      setFetchResultsMsg(`${failedRaces.length === 0 && recalcOk && completeOk ? "✅" : "⚠️"} ${resultsApplied} of ${raceList?.length} races scored${failedNote}.`);
      setShowResultsForm(false);
      if (failedRaces.length === 0 && recalcOk && completeOk) {
        toast.success(`Results applied! ${resultsApplied} races scored.`);
      } else {
        toast.error("Results were applied, but something didn't fully save — check the message below before trusting the leaderboard.");
      }
    } catch (e: any) {
      setFetchResultsMsg("Error: " + (e.message || "Unknown error"));
    }
    setFetchingResults(false);
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg)" }}>
      <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
    </div>
  );
  if (!isAdmin) return null;

  const sheetsPreviewCount = parseSheetsRows(sheetsForm.paste).length;

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)" }}>
      <div className="max-w-2xl mx-auto px-4 py-8">
        <div className="mb-6">
          <span className="text-xs font-semibold tracking-widest uppercase" style={{ color: "var(--text-muted)" }}>Admin · Races</span>
          <h1 className="text-2xl font-bold mt-0.5" style={{ color: "var(--text-primary)" }}>{meeting?.name || "Meeting"}</h1>
          {meeting?.date && <p className="text-sm mt-0.5" style={{ color: "var(--text-muted)" }}>{format(new Date(meeting.date), "EEEE, d MMMM yyyy")}</p>}
        </div>

        <div className="rounded-3xl p-5 border mb-5" style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}>
          <div className="flex items-center gap-2 mb-2">
            <Lock className="w-4 h-4 text-amber-500" />
            <p className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>Player Join Deadline</p>
          </div>
          <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>Leave blank for auto 30-min-before-first-race deadline.</p>
          {editingDeadline ? (
            <div className="flex items-center gap-2">
              <input type="datetime-local" value={joinDeadline} onChange={e => setJoinDeadline(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 h-9 text-sm px-3" />
              <button onClick={handleSaveJoinDeadline} disabled={savingDeadline}
                className="px-5 py-3 rounded-2xl bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">
                {savingDeadline ? "Saving..." : "Save"}
              </button>
              <button onClick={() => setEditingDeadline(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-600">Cancel</button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <p className="text-sm flex-1" style={{ color: meeting?.close_at ? "var(--text-primary)" : "var(--text-muted)" }}>
                {meeting?.close_at ? `🔒 Closes: ${format(new Date(meeting.close_at), "d MMM yyyy, h:mm a")}` : "Auto (30 mins before first race)"}
              </p>
              <button onClick={() => setEditingDeadline(true)} className="text-xs font-semibold text-amber-500 hover:text-amber-600">
                {meeting?.close_at ? "Edit" : "Set deadline"}
              </button>
            </div>
          )}
        </div>

        <div className="rounded-3xl p-5 border mb-5" style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}>
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-blue-500" />
              <p className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>Import Runners from Racing API</p>
            </div>
            <button onClick={() => { setShowApiImport(!showApiImport); setApiImportError(""); setApiImportResult(null); }}
              className="text-xs font-semibold text-blue-500 hover:text-blue-600">
              {showApiImport ? "Cancel" : "Import"}
            </button>
          </div>
          <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>Fetches runners for ONE course. Replaces ALL existing races. Don't use on multi-course days.</p>
          {showApiImport && (
            <div className="space-y-3 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Course name</label>
                  <input placeholder="e.g. Goodwood, Galway" value={apiCourse} onChange={e => setApiCourse(e.target.value)}
                    className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Date</label>
                  <input type="date" value={apiDate} onChange={e => setApiDate(e.target.value)}
                    className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm" />
                </div>
              </div>
              {apiImportError && <p className="text-xs text-red-500 rounded-lg bg-red-50 px-3 py-2">{apiImportError}</p>}
              {apiImportResult && <p className="text-xs text-emerald-600 rounded-lg bg-emerald-50 px-3 py-2">✅ {apiImportResult.racesImported} races imported from {apiImportResult.course}</p>}
              <button onClick={handleApiImport} disabled={!apiCourse.trim() || apiImporting}
                className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
                <Zap className="w-4 h-4" />
                {apiImporting ? "Importing..." : "Import Runners"}
              </button>
            </div>
          )}
        </div>

        <div className="rounded-3xl p-5 border mb-5" style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}>
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <ClipboardPaste className="w-4 h-4 text-purple-500" />
              <p className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>Bulk Add Race from Google Sheets</p>
            </div>
            <button onClick={() => { setShowSheetsImport(!showSheetsImport); setSheetsError(""); }}
              className="text-xs font-semibold text-purple-500 hover:text-purple-600">
              {showSheetsImport ? "Cancel" : "Add Race"}
            </button>
          </div>
          <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>
            Copy a range from your sheet (Number, Name, Jockey, Trainer, Form columns) and paste it below. Creates a new race. Race Number = running order (1, 2, 3…).
          </p>
          {showSheetsImport && (
            <div className="space-y-3 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Race Number</label>
                  <input type="number" placeholder="1, 2, 3… in running order" value={sheetsForm.race_number} onChange={e => setSheetsForm(f => ({ ...f, race_number: e.target.value }))}
                    className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Race Time</label>
                   <input type="time" value={sheetsForm.race_time} onChange={e => setSheetsForm(f => ({ ...f, race_time: e.target.value }))}
                    className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Race Name</label>
                  <input placeholder="Course | Race name, e.g. Leopardstown | Savills Chase" value={sheetsForm.race_name} onChange={e => setSheetsForm(f => ({ ...f, race_name: e.target.value }))}
                    className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Distance</label>
                  <input placeholder="Optional" value={sheetsForm.distance} onChange={e => setSheetsForm(f => ({ ...f, distance: e.target.value }))}
                    className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm" />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>
                  Paste runners (Number, Name, Jockey, Trainer, Form)
                </label>
                <textarea rows={6} placeholder={"4\tHighland Reel\tR L Moore\tA P O'Brien\t1-2P31\n7\tSea Of Class\tJ Doyle\tW Haggas\t2F-114"}
                  value={sheetsForm.paste} onChange={e => setSheetsForm(f => ({ ...f, paste: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono" />
                <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                  {sheetsPreviewCount > 0 ? `${sheetsPreviewCount} runner${sheetsPreviewCount !== 1 ? "s" : ""} detected` : "No runners detected yet"}
                </p>
              </div>
              {sheetsError && <p className="text-xs text-red-500 rounded-lg bg-red-50 px-3 py-2">{sheetsError}</p>}
              <button onClick={handleSheetsCreateRace} disabled={!sheetsForm.race_number.trim() || sheetsPreviewCount === 0 || sheetsSaving}
                className="w-full py-3.5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
                <ClipboardPaste className="w-4 h-4" />
                {sheetsSaving ? "Creating..." : `Create Race${sheetsPreviewCount > 0 ? ` (${sheetsPreviewCount} runners)` : ""}`}
              </button>
            </div>
          )}
        </div>

        <div className="rounded-3xl p-5 border mb-5" style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}>
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-emerald-500" />
              <p className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>Auto-Fetch Results & Score</p>
            </div>
            <button onClick={() => setShowResultsForm(!showResultsForm)}
              className="text-xs font-semibold text-emerald-500 hover:text-emerald-600">
              {showResultsForm ? "Cancel" : "Fetch Results"}
            </button>
          </div>
          <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>Fetches official results and recalculates all scores automatically.</p>
          {fetchResultsMsg && (
            <p className="text-xs rounded-lg px-3 py-2 mb-3" style={{ background: "var(--bg)", color: "var(--text-secondary)", border: "1px solid var(--border)" }}>
              {fetchResultsMsg}
            </p>
          )}
          {showResultsForm && (
            <div className="pt-3 border-t" style={{ borderColor: "var(--border)" }}>
              <button onClick={handleFetchResults} disabled={fetchingResults}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
                <RefreshCw className={`w-4 h-4 ${fetchingResults ? "animate-spin" : ""}`} />
                {fetchingResults ? "Fetching..." : "Fetch Results & Auto-Score"}
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between mb-4">
          <p className="font-semibold" style={{ color: "var(--text-primary)" }}>Races ({races.length})</p>
          <button onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-700 text-white text-sm font-semibold">
            <Plus className="w-4 h-4" /> Add Race Manually
          </button>
        </div>

        {showForm && (
          <div className="rounded-3xl p-5 border mb-5 space-y-4" style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}>
            <h3 className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>New Race</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Race Number</label>
                <input type="number" value={form.race_number} onChange={e => setForm(f => ({ ...f, race_number: e.target.value }))}
                  className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm" />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Race Time</label>
                <input type="time" value={form.race_time} onChange={e => setForm(f => ({ ...f, race_time: e.target.value }))}
                  className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Race Name</label>
              <input placeholder="Optional" value={form.race_name} onChange={e => setForm(f => ({ ...f, race_name: e.target.value }))}
                className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Runners</p>
              {form.horses.map((h, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <input type="number" value={h.number}
                    onChange={e => { const horses = [...form.horses]; horses[i] = { ...horses[i], number: Number(e.target.value) }; setForm(f => ({ ...f, horses })); }}
                    className="w-16 rounded-xl border border-slate-200 px-2 text-sm text-center h-9" />
                  <input placeholder="Horse name" value={h.name}
                    onChange={e => { const horses = [...form.horses]; horses[i] = { ...horses[i], name: e.target.value }; setForm(f => ({ ...f, horses })); }}
                    className="flex-1 rounded-xl border border-slate-200 px-3 text-sm h-9" />
                  <input placeholder="Jockey" value={h.jockey}
                    onChange={e => { const horses = [...form.horses]; horses[i] = { ...horses[i], jockey: e.target.value }; setForm(f => ({ ...f, horses })); }}
                    className="flex-1 rounded-xl border border-slate-200 px-3 text-sm h-9" />
                  <button onClick={() => setForm(f => ({ ...f, horses: f.horses.filter((_, idx) => idx !== i) }))}
                    className="text-slate-300 hover:text-red-400"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
              <button onClick={() => setForm(f => ({ ...f, horses: [...f.horses, { number: f.horses.length + 1, name: "", jockey: "", trainer: "" }] }))}
                className="text-sm flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
                <Plus className="w-3.5 h-3.5" /> Add runner
              </button>
            </div>
            <div className="flex gap-2">
              <button onClick={handleCreateRace} disabled={!form.race_number || saving}
                className="flex-1 py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-700 text-white text-sm font-semibold disabled:opacity-50">
                {saving ? "Saving..." : "Create Race"}
              </button>
              <button onClick={() => { setShowForm(false); setForm(EMPTY_FORM); }}
                className="px-4 py-3.5 rounded-2xl border border-slate-200 text-sm text-slate-600">Cancel</button>
            </div>
          </div>
        )}

        {races.length === 0 ? (
          <div className="text-center py-16" style={{ color: "var(--text-muted)" }}>
            <Trophy className="w-8 h-8 mx-auto mb-3 opacity-40" />
            <p>No races yet. Use Racing API import, paste from Sheets, or add manually.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {races.map(race => (
              <div key={race.id} className="rounded-3xl border overflow-hidden" style={{ background: "var(--bg-card)", borderColor: "var(--border)" }}>
                <div className="flex items-center justify-between px-5 py-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Race {race.race_number}</span>
                      {race.race_time && <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">🕐 {race.race_time}</span>}
                      {race.result_entered && <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-600">✅ Result entered</span>}
                    </div>
                    {race.race_name && <p className="font-semibold text-sm mt-0.5 truncate" style={{ color: "var(--text-primary)" }}>{race.race_name}</p>}
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>{(race.horses || []).length} runners</p>
                  </div>
                  <div className="flex items-center gap-1.5 ml-3 flex-shrink-0">
                    <button onClick={() => { setEditingRace(race.id); setEditForm({ race_number: race.race_number, race_name: race.race_name || "", race_type: race.race_type || "Thoroughbred", distance: race.distance || "", race_time: race.race_time || "", horses: race.horses ? [...race.horses] : [] }); setExpanded(e => ({ ...e, [race.id]: true })); }}
                      className="w-8 h-8 flex items-center justify-center rounded-xl border border-slate-200">
                      <Pencil className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                    <button onClick={() => handleDeleteRace(race.id)} disabled={deletingRace === race.id}
                      className="w-8 h-8 flex items-center justify-center rounded-xl border border-slate-200 text-slate-300 hover:text-red-400">
                      {deletingRace === race.id ? <div className="w-4 h-4 border-2 border-red-300 border-t-transparent rounded-full animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                    <button onClick={() => setExpanded(e => ({ ...e, [race.id]: !e[race.id] }))}
                      className="w-8 h-8 flex items-center justify-center rounded-xl border border-slate-200">
                      {expanded[race.id] ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                    </button>
                  </div>
                </div>
                {expanded[race.id] && (
                  <div className="px-5 pb-5 border-t pt-4" style={{ borderColor: "var(--border)" }}>
                    {editingRace === race.id ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Race Number</label>
                            <input type="number" value={editForm.race_number} onChange={e => setEditForm((f: any) => ({ ...f, race_number: e.target.value }))}
                              className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm" />
                          </div>
                          <div>
                            <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Race Name</label>
                            <input placeholder="Course | Race name" value={editForm.race_name} onChange={e => setEditForm((f: any) => ({ ...f, race_name: e.target.value }))}
                              className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm" />
                          </div>
                        </div>
                         <div>
                          <label className="text-xs font-medium mb-1 block" style={{ color: "var(--text-muted)" }}>Race Time</label>
                          <input type="time" value={editForm.race_time || ""} onChange={e => setEditForm((f: any) => ({ ...f, race_time: e.target.value }))}
                            className="w-full h-11 rounded-xl border border-slate-200 px-3 text-sm" />
                        </div>
                        <div className="space-y-2">
                          <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Runners</p>
                          {editForm.horses.map((h: any, i: number) => (
                            <div key={i} className="flex gap-2 items-center">
                              <input type="number" value={h.number}
                                onChange={e => { const horses = [...editForm.horses]; horses[i] = { ...horses[i], number: Number(e.target.value) }; setEditForm((f: any) => ({ ...f, horses })); }}
                                className="w-16 rounded-xl border border-slate-200 px-2 text-sm text-center h-9" />
                              <input placeholder="Horse name" value={h.name}
                                onChange={e => { const horses = [...editForm.horses]; horses[i] = { ...horses[i], name: e.target.value }; setEditForm((f: any) => ({ ...f, horses })); }}
                                className="flex-1 rounded-xl border border-slate-200 px-3 text-sm h-9" />
                              <button onClick={() => setEditForm((f: any) => ({ ...f, horses: f.horses.filter((_: any, idx: number) => idx !== i) }))}
                                className="text-slate-300 hover:text-red-400"><Trash2 className="w-4 h-4" /></button>
                            </div>
                          ))}
                          <button onClick={() => setEditForm((f: any) => ({ ...f, horses: [...f.horses, { number: f.horses.length + 1, name: "", jockey: "", trainer: "" }] }))}
                            className="text-sm flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
                            <Plus className="w-3.5 h-3.5" /> Add runner
                          </button>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => handleSaveEdit(race.id)} disabled={savingEdit}
                            className="flex-1 py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-700 text-white text-sm font-semibold disabled:opacity-50">
                            {savingEdit ? "Saving..." : "Save Changes"}
                          </button>
                          <button onClick={() => setEditingRace(null)} className="px-4 py-3.5 rounded-2xl border border-slate-200 text-sm text-slate-600">Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {(race.horses || []).length > 0 && (
                          <div className="mb-4">
                            <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--text-muted)" }}>Runners</p>
                            <div className="space-y-1">
                                {race.horses.map((h: any) => (
                                <div key={h.name} className={`text-xs rounded-lg px-3 py-2 border flex items-center gap-2 flex-wrap ${h.non_runner ? "opacity-70" : ""}`} style={{ background: "var(--bg)", borderColor: "var(--border)" }}>
                                  <span className="w-5 flex-shrink-0" style={{ color: "var(--text-muted)" }}>{h.number}.</span>
                                  <div className="flex-1 min-w-[120px]">
                                    <span className={`font-medium ${h.non_runner ? "line-through" : ""}`} style={{ color: "var(--text-primary)" }}>{h.name}</span>
                                    {h.non_runner && <span className="ml-2 font-semibold text-red-600">Non-runner</span>}
                                    {(h.jockey || h.trainer) && (
                                      <span className="ml-2" style={{ color: "var(--text-muted)" }}>
                                        {h.jockey && `J: ${h.jockey}`}{h.jockey && h.trainer && " · "}{h.trainer && `T: ${h.trainer}`}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-shrink-0">
                                    <button onClick={() => toggleNonRunner(race.id, h.name)}
                                      className={`flex items-center gap-1 text-xs font-semibold border rounded-lg px-2.5 py-1 ${h.non_runner ? "bg-green-100 text-green-700 hover:bg-green-200 border-green-300" : "bg-red-100 text-red-600 hover:bg-red-200 border-red-300"}`}>
                                      {h.non_runner ? "Reinstate" : "Mark NR"}
                                    </button>
                                    <button onClick={() => openNonRunnerPanel(race.id, h.name)}
                                      className="flex items-center gap-1 text-xs font-semibold bg-orange-100 text-orange-600 hover:bg-orange-200 border border-orange-300 rounded-lg px-2.5 py-1">
                                      <AlertCircle className="w-3.5 h-3.5" /> Replace picks
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="pt-4 border-t" style={{ borderColor: "var(--border)" }}>
                          <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>
                            Official Results {race.result_entered && <span className="text-emerald-500 normal-case font-normal">(entered)</span>}
                          </p>
                          <div className="grid grid-cols-3 gap-2 mb-3">
                            {[{ field: "result_1st", label: "🥇 1st" }, { field: "result_2nd", label: "🥈 2nd" }, { field: "result_3rd", label: "🥉 3rd" }].map(({ field, label }) => (
                              <div key={field}>
                                <label className="text-xs mb-1 block font-medium" style={{ color: "var(--text-muted)" }}>{label}</label>
                                <select value={results[race.id]?.[field] || ""}
                                  onChange={e => setResults(prev => ({ ...prev, [race.id]: { ...prev[race.id], [field]: e.target.value } }))}
                                  className="w-full h-11 rounded-xl border border-slate-200 px-2 text-sm bg-white">
                                  <option value="">—</option>
                                  {(race.horses || []).map((h: any) => (
                                    <option key={h.name} value={h.name}>{h.number}. {h.name}</option>
                                  ))}
                                </select>
                              </div>
                            ))}
                          </div>
                          <button onClick={() => handleSaveResult(race.id)} disabled={!results[race.id]?.result_1st || savingResult[race.id]}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50">
                            <Check className="w-3.5 h-3.5" />
                            {savingResult[race.id] ? "Saving..." : race.result_entered ? "Update Result" : "Save Result & Recalc"}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {nonRunnerPanel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.85)" }}>
           <div className="w-full max-w-md rounded-2xl shadow-2xl bg-white max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-orange-500" />
                <div>
                  <p className="text-xs font-medium text-orange-500 uppercase tracking-wider">Non-Runner</p>
                  <h3 className="font-bold text-base text-slate-900">{nonRunnerPanel.horseName}</h3>
                </div>
              </div>
              <button onClick={() => setNonRunnerPanel(null)} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-slate-100">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              {nonRunnerEntries.length === 0 ? (
                <p className="text-sm text-center text-slate-600">No entries selected this horse.</p>
              ) : (
                <>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider mb-2 text-slate-500">Affected ({nonRunnerEntries.length})</p>
                    <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                      {nonRunnerEntries.map((e: any) => (
                        <div key={e.id} className="text-sm px-3 py-2 bg-slate-50 text-slate-700">{e.participant_name}</div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider mb-2 text-slate-500">Replace With</p>
                    <select value={nonRunnerReplacement} onChange={e => setNonRunnerReplacement(e.target.value)}
                      className="w-full h-12 rounded-xl border border-slate-200 px-3 text-sm bg-white">
                      <option value="">— Select replacement —</option>
                      {(races.find(r => r.id === nonRunnerPanel.raceId)?.horses || [])
                     .filter((h: any) => h.name !== nonRunnerPanel.horseName && !h.non_runner)
                        .map((h: any) => <option key={h.name} value={h.name}>{h.number}. {h.name}</option>)}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={handleApplyNonRunner} disabled={!nonRunnerReplacement || applyingNonRunner}
                      className="flex-1 py-3.5 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold disabled:opacity-50">
                      {applyingNonRunner ? "Applying..." : "Apply Replacement"}
                    </button>
                    <button onClick={() => setNonRunnerPanel(null)} className="px-4 py-3.5 rounded-2xl border border-slate-200 text-sm text-slate-600">Cancel</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
