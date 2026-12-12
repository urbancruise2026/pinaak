"use client";

import { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { X } from "lucide-react";
import type { EntryType } from "@/features/rules/components/Entryform";
import { RootState } from "@/store/store";
import { useAppDispatch } from "@/hooks/useRedux";
import { fetchRuleNotes, saveRuleNote } from "@/features/rules/rulesSlice";

export type RuleNotes = Partial<Record<EntryType, string>>;

export function useRuleNotes() {
  const dispatch = useAppDispatch();
  const notes: RuleNotes = useSelector((state: RootState) => state.rule.notes);

  const loadNotes = useCallback(async () => {
    await dispatch(fetchRuleNotes());
  }, [dispatch]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  async function saveNote(type: EntryType, remarks: string) {
    await dispatch(saveRuleNote({ type, remarks })).unwrap();
  }

  return { notes, loadNotes, saveNote };
}

export function NotesModal({
  notes,
  onSave,
  onClose,
}: {
  notes: RuleNotes;
  onSave: (type: EntryType, remarks: string) => Promise<void>;
  onClose: () => void;
}) {
  const [type, setType] = useState<EntryType>("T20");
  const [remarks, setRemarks] = useState(notes.T20 ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function changeType(next: EntryType) {
    setType(next);
    setRemarks(notes[next] ?? "");
    setError("");
  }

  async function handleSave() {
    setSaving(true);
    setError("");
    try {
      await onSave(type, remarks.trim());
      onClose();
    } catch {
      setError("Note save nahi hua. Dobara try karein.");
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm px-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 rounded-full p-1.5 hover:bg-slate-100"
        >
          <X className="h-5 w-5 text-slate-500" />
        </button>

        <h3 className="mb-4 text-lg font-bold text-slate-800">Add Notes</h3>

        <label className="mb-1 block text-sm font-semibold text-slate-600">
          Type
        </label>
        <select
          value={type}
          onChange={(e) => changeType(e.target.value as EntryType)}
          disabled={saving}
          className="mb-4 w-full rounded-lg border border-slate-300 p-2.5"
        >
          <option value="T20">T-20</option>
          <option value="T60">T-60</option>
        </select>

        <label className="mb-1 block text-sm font-semibold text-slate-600">
          Remarks
        </label>
        <textarea
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          rows={5}
          maxLength={1000}
          placeholder="Yahan note likhein"
          className="w-full rounded-lg border border-slate-300 p-2.5"
        />

        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

        <div className="mt-5 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="rounded-full bg-slate-100 px-5 py-2 text-sm font-semibold text-slate-600"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="rounded-full bg-orange-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Note"}
          </button>
        </div>
      </div>
    </div>
  );
}
