"use client";

import { useEffect, useState } from "react";

export function HowToPlay() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20"
      >
        How to Play
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="how-to-play-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl border border-zinc-700 bg-zinc-950 p-6 text-zinc-100 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 id="how-to-play-title" className="text-xl font-bold">Rat Shit / 10k Rules</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-zinc-600 px-3 py-1 text-sm hover:bg-zinc-800"
                aria-label="Close rules dialog"
              >
                Close
              </button>
            </div>

            <div className="space-y-4 text-sm leading-6 text-zinc-200">
              <p>
                Goal: highest score over 10,000 after the final round. Start each turn by rolling 6 dice, keep at
                least one scoring die, then decide to roll again or bank.
              </p>
              <ul className="list-disc space-y-1 pl-6">
                <li>Single 1 = 100</li>
                <li>Single 5 = 50</li>
                <li>Straight 1,2,3,4,5,6 = 1000</li>
                <li>Three 1s = 1000</li>
                <li>Three 2s = 200</li>
                <li>Three 3s = 300</li>
                <li>Three 4s = 400</li>
                <li>Three 5s = 500</li>
                <li>Three 6s = 600</li>
              </ul>
              <p>
                More than three-of-a-kind: every extra die adds the same value as the base three-of-a-kind (example:
                4x2 = 400, 5x2 = 600, 6x2 = 800; 4x1 = 2000).
              </p>
              <p>
                You must get 750 points in one turn to get on the board. If you bust (no scoring dice), your turn
                subtotal is lost.
              </p>
              <p>
                Final round starts when someone reaches 10,000+, then each other player gets one final turn.
              </p>
              <p className="rounded-lg border border-zinc-700 bg-zinc-900 p-3">
                Ambiguity choices implemented: tied opening roll-offs reroll between tied players; manual scoring dice
                selection is enabled with server validation.
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
