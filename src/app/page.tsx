import Link from "next/link";

import { HowToPlay } from "@/components/how-to-play";

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-zinc-950 via-zinc-900 to-black text-zinc-100">
      <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col items-center justify-center gap-8 px-4 py-12 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-4 py-1 text-xs font-semibold uppercase tracking-wider text-cyan-300">
          🎲 Rat Shit / 10k / Farkle
        </div>
        <h1 className="text-4xl font-black tracking-tight sm:text-6xl">Roll Smart. Bank Big. Don’t Bust.</h1>
        <p className="max-w-2xl text-sm leading-7 text-zinc-300 sm:text-base">
          A polished web version of Rat Shit with server-authoritative multiplayer, tactical manual dice selection,
          and NPC opponents with distinct personalities.
        </p>

        <div className="flex w-full max-w-md flex-col gap-3">
          <Link
            href="/single"
            className="rounded-xl bg-cyan-500 px-5 py-3 text-center font-bold text-black transition hover:bg-cyan-400"
          >
            Single Player
          </Link>
          <Link
            href="/multiplayer"
            className="rounded-xl bg-indigo-500 px-5 py-3 text-center font-bold text-white transition hover:bg-indigo-400"
          >
            Multiplayer
          </Link>
          <div className="flex justify-center">
            <HowToPlay />
          </div>
        </div>

        <p className="text-xs text-zinc-500">Family-friendly UX. Competitive spirit preserved. Trash talk optional. 😄</p>
      </main>
    </div>
  );
}
