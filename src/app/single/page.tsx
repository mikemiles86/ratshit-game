"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { applyBank, applyKeepDice, applyRoll, canBank, createMatch, getCurrentPlayer, getScoreTally } from "@/lib/game/engine";
import { getScoringDieIndices, scoreSelectedIndices } from "@/lib/game/scoring";
import { runSingleNpcAction } from "@/lib/game/npc";
import { MatchState, NpcProfile } from "@/lib/game/types";
import { playUiSound } from "@/lib/ui/sound";

const npcProfiles: NpcProfile[] = ["conservative", "balanced", "aggressive"];

export default function SinglePlayerPage() {
  const [name, setName] = useState("You");
  const [npcCount, setNpcCount] = useState(3);
  const [profile, setProfile] = useState<NpcProfile>("balanced");
  const [match, setMatch] = useState<MatchState | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showTally, setShowTally] = useState(false);
  const [muted, setMuted] = useState(false);

  const meId = useMemo(() => (match ? match.players.find((p) => p.kind === "human")?.id ?? "" : ""), [match]);

  const current = match ? getCurrentPlayer(match) : null;
  const isMyTurn = !!(match && current?.id === meId && match.phase === "active");
  const lastRoll = match?.turn.lastRoll ?? null;
  const rollSignature = lastRoll ? `${lastRoll.join("-")}-${match?.turn.turnScore}-${match?.turn.diceToRoll}` : "no-roll";

  useEffect(() => {
    if (!match || match.phase !== "active") {
      return;
    }

    const player = getCurrentPlayer(match);
    if (player.kind !== "npc") {
      return;
    }

    const timer = setTimeout(() => {
      setMatch((prev) => (prev ? runSingleNpcAction(prev) : prev));
      playUiSound("turn", muted);
    }, 1100);

    return () => clearTimeout(timer);
  }, [match, muted]);

  const start = () => {
    const players = [
      { id: "human_1", name: name.trim() || "You", kind: "human" as const },
      ...Array.from({ length: npcCount }).map((_, index) => ({
        id: `npc_${index + 1}`,
        name: `NPC ${index + 1}`,
        kind: "npc" as const,
        npcProfile: npcProfiles[(index + npcProfiles.indexOf(profile)) % npcProfiles.length],
      })),
    ];

    setMatch(createMatch(`single_${Date.now()}`, "single", players));
    setSelected([]);
    setError(null);
  };

  const applyResult = (next: MatchState, maybeError?: string) => {
    setMatch(next);
    setSelected([]);
    setError(maybeError ?? null);
  };

  const onRoll = () => {
    if (!match || !meId) return;
    const res = applyRoll(match, meId);
    playUiSound(res.ok ? "roll" : "error", muted);
    applyResult(res.state, res.error);
  };

  const onKeep = () => {
    if (!match || !meId) return;
    const res = applyKeepDice(match, meId, selected);
    playUiSound(res.ok ? "keep" : "error", muted);
    applyResult(res.state, res.error);
  };

  const onBank = () => {
    if (!match || !meId) return;
    const res = applyBank(match, meId);
    playUiSound(res.ok ? "bank" : "error", muted);
    applyResult(res.state, res.error);
  };

  const previewScore = lastRoll ? scoreSelectedIndices(lastRoll, selected) ?? 0 : 0;
  const bankMeta = match && meId ? canBank(match, meId) : { allowed: false, reason: "" };
  const liveStatus = error ?? match?.turn.statusMessage ?? "";
  const scoringIndices = lastRoll ? getScoringDieIndices(lastRoll) : new Set<number>();

  if (!match) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 py-8 text-zinc-100">
        <Link href="/" className="text-sm text-cyan-300 hover:text-cyan-200">
          ← Back
        </Link>
        <h1 className="text-3xl font-extrabold">Single Player</h1>
        <p className="text-sm text-zinc-300">Play locally against 1–4 NPCs with strategy profiles.</p>

        <div className="grid gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <label className="grid gap-1 text-sm">
            Name
            <input
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <label className="grid gap-1 text-sm">
            NPC Opponents
            <select
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2"
              value={npcCount}
              onChange={(e) => setNpcCount(Number(e.target.value))}
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1 text-sm">
            NPC Baseline Profile
            <select
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2"
              value={profile}
              onChange={(e) => setProfile(e.target.value as NpcProfile)}
            >
              {npcProfiles.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={start}
            className="rounded-xl bg-cyan-500 px-4 py-2 font-semibold text-black hover:bg-cyan-400"
          >
            Start Match
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-4 px-4 py-6 text-zinc-100">
      <p className="sr-only" aria-live="polite">{liveStatus}</p>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Single Player Table</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMuted((prev) => !prev)}
            className="rounded-lg border border-zinc-700 px-3 py-2 text-sm hover:bg-zinc-800"
            aria-pressed={muted}
            title={muted ? "Unmute game sounds" : "Mute game sounds"}
          >
            {muted ? "🔇 Sound Off" : "🔊 Sound On"}
          </button>
          <button
            type="button"
            onClick={() => setShowTally(true)}
            className="rounded-lg border border-zinc-700 px-3 py-2 text-sm hover:bg-zinc-800"
            aria-haspopup="dialog"
          >
            Score Tally
          </button>
          <Link href="/" className="rounded-lg border border-zinc-700 px-3 py-2 text-sm hover:bg-zinc-800">
            Leave Game
          </Link>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <div className="mb-4 grid gap-2 sm:grid-cols-3" key={`turn-${current?.id ?? "none"}`}>
            <div className="stat-card">
              <p className="text-[11px] uppercase tracking-wide text-zinc-400">Current Player</p>
              <p className="turn-shift font-semibold text-zinc-100">{current?.name}</p>
            </div>
            <div className="stat-card">
              <p className="text-[11px] uppercase tracking-wide text-zinc-400">Turn Subtotal</p>
              <p className="font-semibold text-emerald-300">{match.turn.turnScore}</p>
            </div>
            <div className="stat-card">
              <p className="text-[11px] uppercase tracking-wide text-zinc-400">Dice Remaining</p>
              <p className="font-semibold text-zinc-100">{match.turn.diceToRoll}</p>
            </div>
          </div>

          {match.finalRound.active ? (
            <p className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200" role="status">
              Final round is active.
            </p>
          ) : null}

          {match.turn.statusMessage ? (
            <p className="status-banner mb-3 text-sm">{match.turn.statusMessage}</p>
          ) : null}
          {error ? <p className="mb-3 text-sm text-rose-300" role="alert">{error}</p> : null}
          {current?.kind === "npc" ? (
            <p className="mb-3 text-sm text-cyan-200" role="status">{current.name} is thinking…</p>
          ) : null}

          {lastRoll ? (
            <p className="mb-2 text-xs text-zinc-300">⭐ Highlighted dice are scoring dice in this roll.</p>
          ) : null}

          <div className="mb-3 flex flex-wrap gap-2">
            {(lastRoll ?? []).map((die, idx) => {
              const chosen = selected.includes(idx);
              return (
                <button
                  key={`${rollSignature}-${idx}-${die}`}
                  type="button"
                  onClick={() => {
                    if (!isMyTurn) return;
                    setSelected((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]));
                  }}
                  aria-pressed={chosen}
                  aria-label={`Die ${die}. ${chosen ? "Selected" : "Not selected"}. ${scoringIndices.has(idx) ? "Scoring die" : "Non-scoring die"}.`}
                  className={`dice-tile dice-roll-in h-12 w-12 rounded-lg border text-lg font-bold ${
                    chosen
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                      : scoringIndices.has(idx)
                        ? "border-amber-400/80 bg-amber-400/10 text-amber-100 hover:bg-amber-400/20"
                        : "border-zinc-700 bg-zinc-950 hover:bg-zinc-800"
                  }`}
                >
                  {die}
                </button>
              );
            })}
          </div>

          <p className="mb-4 text-sm text-zinc-300">Selected score: {previewScore}</p>

          <div className="flex flex-wrap gap-2 rounded-xl border border-zinc-800 bg-zinc-950/40 p-2">
            <button
              type="button"
              onClick={onRoll}
              disabled={!isMyTurn || !!lastRoll || match.phase !== "active"}
              className="rounded-xl bg-indigo-500 px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Roll
            </button>
            <button
              type="button"
              onClick={onKeep}
              disabled={!isMyTurn || !lastRoll || selected.length === 0 || match.phase !== "active"}
              className="rounded-xl bg-emerald-500 px-4 py-2 font-semibold text-black disabled:cursor-not-allowed disabled:opacity-50"
            >
              Keep Selected
            </button>
            <button
              type="button"
              onClick={() => setSelected([])}
              disabled={!isMyTurn || selected.length === 0}
              className="rounded-xl border border-zinc-700 px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              Clear Selection
            </button>
            <button
              type="button"
              onClick={onBank}
              disabled={!isMyTurn || !bankMeta.allowed || match.phase !== "active"}
              className="rounded-xl bg-amber-500 px-4 py-2 font-semibold text-black disabled:cursor-not-allowed disabled:opacity-50"
              title={bankMeta.reason}
              aria-describedby="single-bank-reason"
            >
              Bank
            </button>
          </div>
          {!bankMeta.allowed && isMyTurn ? (
            <p id="single-bank-reason" className="mt-2 text-xs text-zinc-400">{bankMeta.reason}</p>
          ) : null}
        </section>

        <aside className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <h2 className="mb-3 text-lg font-semibold">Scoreboard</h2>
          <ul className="space-y-2 text-sm">
            {match.players.map((p) => (
              <li
                key={p.id}
                className={`rounded-lg border p-2 ${p.id === current?.id ? "border-cyan-500/60 bg-cyan-500/10" : "border-zinc-700"}`}
                aria-current={p.id === current?.id ? "true" : undefined}
              >
                <div className="flex items-center justify-between">
                  <span>
                    {p.name}
                    {p.id === current?.id ? " • active" : ""}
                  </span>
                  <span>{p.totalScore}</span>
                </div>
                <div className="text-xs text-zinc-400">
                  {p.onBoard ? "On board" : "Need 750 opening turn"} · {p.kind === "npc" ? p.npcProfile : "human"}
                </div>
              </li>
            ))}
          </ul>

          <h3 className="mt-4 mb-2 text-sm font-semibold text-zinc-300">Activity</h3>
          <ul className="max-h-64 space-y-1 overflow-auto text-xs text-zinc-400">
            {match.log.map((entry) => (
              <li key={entry.id}>• {entry.message}</li>
            ))}
          </ul>
        </aside>
      </div>

      {match.phase === "completed" ? (
        <section className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4">
          <h2 className="text-xl font-bold">Game Over</h2>
          <p className="text-sm text-zinc-200">
            Winner{match.winnerIds.length > 1 ? "s" : ""}: {match.players
              .filter((p) => match.winnerIds.includes(p.id))
              .map((p) => p.name)
              .join(", ")}
          </p>
        </section>
      ) : null}

      {showTally ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="single-tally-title" className="w-full max-w-lg rounded-2xl border border-zinc-700 bg-zinc-950 p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="single-tally-title" className="text-lg font-bold">Score Tally</h2>
              <button type="button" onClick={() => setShowTally(false)} className="rounded-lg border border-zinc-600 px-3 py-1 text-sm hover:bg-zinc-800">Close</button>
            </div>
            <p className="text-sm text-zinc-200">{getScoreTally(match)}</p>
          </div>
        </div>
      ) : null}
    </main>
  );
}
