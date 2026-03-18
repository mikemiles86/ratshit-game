import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { MultiplayerService } from "@/server/multiplayer/service";

describe("multiplayer service integration", () => {
  it("creates room, joins player, starts game, and enforces sequencing", () => {
    const tempFile = path.join(os.tmpdir(), `ratshit-test-${Date.now()}.json`);
    const service = new MultiplayerService(tempFile);

    const created = service.createRoom("Host", "socket-host");
    const code = created.room.code;

    const joined = service.joinRoom(code, "Guest", "socket-guest");
    expect("error" in joined).toBe(false);

    if ("error" in joined) return;

    const toggle = service.toggleReady(code, joined.player.id);
    expect("error" in toggle).toBe(false);

    const started = service.startGame(code, created.player.id, 0, "balanced");
    expect("error" in started).toBe(false);

    if ("error" in started) return;

    const room = started.room;
    expect(room.match).not.toBeNull();

    const currentId = room.match!.players[room.match!.currentPlayerIndex].id;
    const action1 = service.performAction(code, currentId, 1, { type: "roll" });
    expect("error" in action1).toBe(false);

    const stale = service.performAction(code, currentId, 1, { type: "roll" });
    expect("error" in stale).toBe(true);

    expect(fs.existsSync(tempFile)).toBe(true);
    fs.unlinkSync(tempFile);
  });

  it("reconnects player by token", () => {
    const tempFile = path.join(os.tmpdir(), `ratshit-test-${Date.now()}-reconnect.json`);
    const service = new MultiplayerService(tempFile);

    const created = service.createRoom("Host", "socket-host");
    const code = created.room.code;

    service.joinRoom(code, "Guest", "socket-guest");

    service.leaveBySocket("socket-host");

    const reconnected = service.joinRoomByToken(code, created.player.id, created.player.sessionToken, "socket-host-2");
    expect("error" in reconnected).toBe(false);

    if (!("error" in reconnected)) {
      expect(reconnected.player.connected).toBe(true);
      expect(reconnected.player.socketId).toBe("socket-host-2");
    }

    if (fs.existsSync(tempFile)) {
      fs.unlinkSync(tempFile);
    }
  });
});
