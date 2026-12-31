"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Runs one change at a time, shows what it said, and reads the page again. */
export function useAct() {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState(""), [note, setNote] = useState("");
  const act = async (work: () => Promise<string | void>) => {
    if (busy) return false;
    setBusy(true); setError(""); setNote("");
    try { setNote((await work()) ?? ""); router.refresh(); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  };
  return { act, busy, error, note, setError };
}
