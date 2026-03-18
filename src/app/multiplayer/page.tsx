"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { canBank, getCurrentPlayer, getScoreTally } from "@/lib/game/engine";
import { getScoringDieIndices, scoreSelectedIndices } from "@/lib/game/scoring";
import { MatchState, NpcProfile } from "@/lib/game/types";
import { getSocket } from "@/lib/net/socket";
import { playUiSound } from "@/lib/ui/sound";

type RoomSnapshot = {
  code: string;
  phase: "lobby" | "active" | "completed";
  players: Array<{ id: string; nickname: string; connected: boolean; host: boolean; ready: boolean }>;
  match: MatchState | null;
};

type AckResponse<TData = unknown> = {
  ok: boolean;
  error?: string;
  data?: TData;
};

type SessionPayload = { code: string; playerId: string; token: string };

type RoomBootstrapPayload = {
  room: RoomSnapshot;
  me: { playerId: string; token: string };
};

const ackEmit = <T,>(event: string, payload: unknown): Promise<T> => {
  const socket = getSocket();
  return new Promise((resolve) => {
    socket.emit(event, payload, (resp: T) => resolve(resp));
  });
};

export default function MultiplayerPage() {
  const [nickname, setNickname] = useState("Player");
  const [joinCode, setJoinCode] = useState("");
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [me, setMe] = useState<{ playerId: string; token: string } | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [seq, setSeq] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [npcCount, setNpcCount] = useState(0);
  const [npcProfile, setNpcProfile] = useState<NpcProfile>("balanced");
  const [showTally, setShowTally] = useState(false);
  const [muted, setMuted] = useState(false);
  const seqRef = useRef(0);

  useEffect(() => {
    const socket = getSocket();

    const onUpdate = (snapshot: RoomSnapshot) => {
      setRoom(snapshot);
    };

    socket.on("room:update", onUpdate);

    const saved = localStorage.getItem("ratshit.session");
    if (saved) {
      const parsed = JSON.parse(saved) as SessionPayload;
      void ackEmit<AckResponse<{ room: RoomSnapshot }>>("room:reconnect", parsed).then((resp) => {
        if (resp.ok && resp.data?.room) {
          setRoom(resp.data.room);
          setMe({ playerId: parsed.playerId, token: parsed.token });
        }
      });
    }

    return () => {
      socket.off("room:update", onUpdate);
    };
  }, []);

  const persistSession = (code: string, playerId: string, token: string) => {
    localStorage.setItem("ratshit.session", JSON.stringify({ code, playerId, token }));
  };

  const createRoom = async () => {
    const resp = await ackEmit<AckResponse<RoomBootstrapPayload>>("room:create", { nickname });
    if (!resp.ok) {
      setError(resp.error ?? "Failed to create room.");
      return;
    }

    const nextRoom = resp.data!.room;
    const nextMe = resp.data!.me;
    setRoom(nextRoom);
    setMe(nextMe);
    persistSession(nextRoom.code, nextMe.playerId, nextMe.token);
    setError(null);
  };

  const joinRoom = async () => {
    const resp = await ackEmit<AckResponse<RoomBootstrapPayload>>("room:join", {
      code: joinCode,
      nickname,
    });

    if (!resp.ok) {
      setError(resp.error ?? "Failed to join room.");
      return;
    }

    const nextRoom = resp.data!.room;
    const nextMe = resp.data!.me;
    setRoom(nextRoom);
    setMe(nextMe);
    persistSession(nextRoom.code, nextMe.playerId, nextMe.token);
    setError(null);
  };

  const toggleReady = async () => {
    if (!room || !me) return;
    const resp = await ackEmit<{ ok: boolean; error?: string }>("room:toggleReady", {
      code: room.code,
      playerId: me.playerId,
    });

    if (!resp.ok) setError(resp.error ?? "Could not toggle ready.");
  };

  const startGame = async () => {
    if (!room || !me) return;
    const resp = await ackEmit<{ ok: boolean; error?: string }>("room:start", {
      code: room.code,
      hostId: me.playerId,
      npcCount,
      npcProfile,
    });

    if (!resp.ok) setError(resp.error ?? "Could not start game.");
  };

  const sendAction = async (action: { type: "roll" } | { type: "bank" } | { type: "keep"; selectedIndices: number[] }) => {
    if (!room || !me) return;
    seqRef.current += 1;
    setSeq(seqRef.current);

    const resp = await ackEmit<{ ok: boolean; error?: string }>("game:action", {
      code: room.code,
      playerId: me.playerId,
      seq: seqRef.current,
      ...action,
    });

    if (!resp.ok) {
      setError(resp.error ?? "Action rejected.");
      playUiSound("error", muted);
    } else {
      setSelected([]);
      setError(null);
      if (action.type === "roll") {
        playUiSound("roll", muted);
      } else if (action.type === "keep") {
        playUiSound("keep", muted);
      } else {
        playUiSound("bank", muted);
      }
    }
  };

  const myRoomPlayer = useMemo(() => room?.players.find((p) => p.id === me?.playerId), [room, me]);
  const match = room?.match;
  const current = match ? getCurrentPlayer(match) : null;
  const isMyTurn = !!(match && me && current?.id === me.playerId && match.phase === "active");
  const lastRoll = match?.turn?.lastRoll ?? null;
  const previewScore = lastRoll ? scoreSelectedIndices(lastRoll, selected) ?? 0 : 0;
  const bankMeta = match && me ? canBank(match, me.playerId) : { allowed: false, reason: "" };
  const liveStatus = error ?? match?.turn?.statusMessage ?? "";
  const rollSignature = lastRoll ? `${lastRoll.join("-")}-${match?.turn.turnScore}-${match?.turn.diceToRoll}` : "no-roll";
  const scoringIndices = lastRoll ? getScoringDieIndices(lastRoll) : new Set<number>();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-4 px-4 py-6 text-zinc-100">
      <p className="sr-only" aria-live="polite">{liveStatus}</p>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Multiplayer</h1>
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
          <Link href="/" className="rounded-lg border border-zinc-700 px-3 py-2 text-sm hover:bg-zinc-800">
            Leave Game
          </Link>
        </div>
      </div>

      {!room ? (
        <section className="grid gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 md:grid-cols-2">
          <label className="grid gap-1 text-sm md:col-span-2">
            Nickname
            <input
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
            />
          </label>

          <button type="button" onClick={createRoom} className="rounded-xl bg-cyan-500 px-4 py-2 font-semibold text-black">
            Create Room
          </button>
          <div className="flex gap-2">
            <input
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2"
              placeholder="Room code"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            />
            <button type="button" onClick={joinRoom} className="rounded-xl bg-indigo-500 px-4 py-2 font-semibold">
              Join
            </button>
          </div>
          <p className="text-xs text-zinc-400 md:col-span-2">Share room code with friends to join from other devices.</p>
        </section>
      ) : (
        <>
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>
                Room: <span className="font-mono text-cyan-300">{room.code}</span>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="rounded-lg border border-zinc-700 px-3 py-2 text-sm hover:bg-zinc-800"
                  onClick={() => navigator.clipboard.writeText(room.code)}
                >
                  Copy Code
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-zinc-700 px-3 py-2 text-sm hover:bg-zinc-800"
                  onClick={() => setShowTally(true)}
                  aria-haspopup="dialog"
                >
                  Score Tally
                </button>
              </div>
            </div>

            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {room.players.map((player) => (
                <li key={player.id} className="rounded-lg border border-zinc-700 p-2 text-sm">
                  {player.nickname} {player.host ? "(host)" : ""} · {player.connected ? "online" : "offline"} · {player.ready ? "ready" : "not ready"}
                </li>
              ))}
            </ul>

            {room.phase === "lobby" ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleReady}
                  className="rounded-xl border border-zinc-700 px-4 py-2 text-sm hover:bg-zinc-800"
                >
                  {myRoomPlayer?.ready ? "Unready" : "Ready"}
                </button>

                {myRoomPlayer?.host ? (
                  <>
                    <select
                      value={npcCount}
                      onChange={(e) => setNpcCount(Number(e.target.value))}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm"
                    >
                      {[0, 1, 2, 3].map((n) => (
                        <option key={n} value={n}>
                          Add {n} NPC
                        </option>
                      ))}
                    </select>
                    <select
                      value={npcProfile}
                      onChange={(e) => setNpcProfile(e.target.value as NpcProfile)}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm"
                    >
                      {(["conservative", "balanced", "aggressive"] as const).map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <button type="button" onClick={startGame} className="rounded-xl bg-emerald-500 px-4 py-2 font-semibold text-black">
                      Start Match
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
          </section>

          {match ? (
            <section className="grid gap-4 lg:grid-cols-[2fr_1fr]">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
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

                {match.turn.statusMessage ? (
                  <p className="status-banner mb-3 text-sm">{match.turn.statusMessage}</p>
                ) : null}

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
                    onClick={() => void sendAction({ type: "roll" })}
                    disabled={!isMyTurn || !!lastRoll || match.phase !== "active"}
                    className="rounded-xl bg-indigo-500 px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Roll
                  </button>
                  <button
                    type="button"
                    onClick={() => void sendAction({ type: "keep", selectedIndices: selected })}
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
                    onClick={() => void sendAction({ type: "bank" })}
                    disabled={!isMyTurn || !bankMeta.allowed || match.phase !== "active"}
                    className="rounded-xl bg-amber-500 px-4 py-2 font-semibold text-black disabled:cursor-not-allowed disabled:opacity-50"
                    title={bankMeta.reason}
                    aria-describedby="multi-bank-reason"
                  >
                    Bank
                  </button>
                </div>
                {!bankMeta.allowed && isMyTurn ? <p id="multi-bank-reason" className="mt-2 text-xs text-zinc-400">{bankMeta.reason}</p> : null}
              </div>

              <aside className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
                <h2 className="mb-2 text-lg font-semibold">Scores</h2>
                <ul className="space-y-2 text-sm">
                  {match.players.map((p) => (
                    <li
                      key={p.id}
                      className={`rounded-lg border p-2 ${p.id === current?.id ? "border-cyan-500/60 bg-cyan-500/10" : "border-zinc-700"}`}
                      aria-current={p.id === current?.id ? "true" : undefined}
                    >
                      <div className="flex items-center justify-between">
                        <span>{p.name}{p.id === current?.id ? " • active" : ""}</span>
                        <span>{p.totalScore}</span>
                      </div>
                      <div className="text-xs text-zinc-400">{p.onBoard ? "On board" : "Need 750 opening turn"}</div>
                    </li>
                  ))}
                </ul>

                <h3 className="mt-4 mb-2 text-sm font-semibold text-zinc-300">Activity</h3>
                <ul className="max-h-64 space-y-1 overflow-auto text-xs text-zinc-400">
                  {match.log.map((entry) => (
                    <li key={entry.id}>• {entry.message}</li>
                  ))}
                </ul>

                {match.phase === "completed" ? (
                  <div className="mt-4 rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-3 text-sm">
                    Winner{match.winnerIds.length > 1 ? "s" : ""}: {match.players
                      .filter((p) => match.winnerIds.includes(p.id))
                      .map((p) => p.name)
                      .join(", ")}
                  </div>
                ) : null}
              </aside>
            </section>
          ) : null}
        </>
      )}

      <p className="text-xs text-zinc-500">Client sequence: {seq}</p>
      {error ? <p className="text-sm text-rose-300" role="alert">{error}</p> : null}

      {showTally ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="multi-tally-title" className="w-full max-w-lg rounded-2xl border border-zinc-700 bg-zinc-950 p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="multi-tally-title" className="text-lg font-bold">Score Tally</h2>
              <button type="button" onClick={() => setShowTally(false)} className="rounded-lg border border-zinc-600 px-3 py-1 text-sm hover:bg-zinc-800">Close</button>
            </div>
            <p className="text-sm text-zinc-200">{match ? getScoreTally(match) : "No game yet"}</p>
          </div>
        </div>
      ) : null}
    </main>
  );
}
