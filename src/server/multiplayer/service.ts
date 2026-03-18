import { customAlphabet } from "nanoid";
import fs from "node:fs";
import path from "node:path";

import { applyBank, applyKeepDice, applyRoll, createMatch, getCurrentPlayer } from "@/lib/game/engine";
import { runSingleNpcAction } from "@/lib/game/npc";
import { MatchState, NpcProfile } from "@/lib/game/types";

const roomCodeGen = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6);
const tokenGen = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 24);

export interface RoomPlayer {
  id: string;
  sessionToken: string;
  nickname: string;
  socketId: string | null;
  connected: boolean;
  host: boolean;
  ready: boolean;
}

interface Room {
  code: string;
  players: RoomPlayer[];
  match: MatchState | null;
  lastSeqByPlayerId: Record<string, number>;
  createdAt: number;
}

const NPC_ACTION_DELAY_MS = 1100;

export type ClientRoomSnapshot = {
  code: string;
  phase: "lobby" | "active" | "completed";
  players: Array<{
    id: string;
    nickname: string;
    connected: boolean;
    host: boolean;
    ready: boolean;
  }>;
  match: MatchState | null;
};

export class MultiplayerService {
  private rooms = new Map<string, Room>();
  private persistenceFilePath: string;
  private onRoomUpdated?: (roomCode: string, snapshot: ClientRoomSnapshot) => void;
  private npcTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    persistenceFilePath?: string,
    onRoomUpdated?: (roomCode: string, snapshot: ClientRoomSnapshot) => void,
  ) {
    this.persistenceFilePath =
      persistenceFilePath ?? path.join(process.cwd(), ".data", "rooms-state.json");
    this.onRoomUpdated = onRoomUpdated;
    this.loadFromDisk();
  }

  private notifyRoomUpdated(room: Room) {
    this.onRoomUpdated?.(room.code, this.snapshot(room));
  }

  private clearNpcTimer(roomCode: string) {
    const timer = this.npcTimers.get(roomCode);
    if (!timer) {
      return;
    }

    clearTimeout(timer);
    this.npcTimers.delete(roomCode);
  }

  private scheduleNpcTurn(room: Room) {
    this.clearNpcTimer(room.code);

    if (!room.match || room.match.phase !== "active") {
      return;
    }

    const current = getCurrentPlayer(room.match);
    if (current.kind !== "npc") {
      return;
    }

    const timer = setTimeout(() => {
      this.npcTimers.delete(room.code);

      const activeRoom = this.getRoom(room.code);
      if (!activeRoom?.match || activeRoom.match.phase !== "active") {
        return;
      }

      const npcCurrent = getCurrentPlayer(activeRoom.match);
      if (npcCurrent.kind !== "npc") {
        return;
      }

      activeRoom.match = runSingleNpcAction(activeRoom.match);
      this.saveToDisk();
      this.notifyRoomUpdated(activeRoom);
      this.scheduleNpcTurn(activeRoom);
    }, NPC_ACTION_DELAY_MS);

    this.npcTimers.set(room.code, timer);
  }

  private saveToDisk() {
    const payload = JSON.stringify(
      {
        rooms: Array.from(this.rooms.values()),
      },
      null,
      2,
    );

    fs.mkdirSync(path.dirname(this.persistenceFilePath), { recursive: true });
    fs.writeFileSync(this.persistenceFilePath, payload, "utf8");
  }

  private loadFromDisk() {
    try {
      if (!fs.existsSync(this.persistenceFilePath)) {
        return;
      }

      const raw = fs.readFileSync(this.persistenceFilePath, "utf8");
      const parsed = JSON.parse(raw) as { rooms?: Room[] };
      for (const room of parsed.rooms ?? []) {
        this.rooms.set(room.code, room);
      }
    } catch {
      // Safe fallback: if persistence data is corrupt, start fresh in-memory.
      this.rooms = new Map();
    }
  }

  createRoom(nickname: string, socketId: string) {
    const code = roomCodeGen();
    const player: RoomPlayer = {
      id: `p_${tokenGen()}`,
      sessionToken: tokenGen(),
      nickname,
      socketId,
      connected: true,
      host: true,
      ready: true,
    };

    const room: Room = {
      code,
      players: [player],
      match: null,
      lastSeqByPlayerId: {},
      createdAt: Date.now(),
    };

    this.rooms.set(code, room);
    this.saveToDisk();
    return { room, player };
  }

  getRoom(code: string): Room | null {
    return this.rooms.get(code.toUpperCase()) ?? null;
  }

  joinRoomByToken(code: string, playerId: string, token: string, socketId: string) {
    const room = this.getRoom(code);
    if (!room) {
      return { error: "Room not found." as const };
    }

    const player = room.players.find((p) => p.id === playerId && p.sessionToken === token);
    if (!player) {
      return { error: "Session token invalid." as const };
    }

    player.socketId = socketId;
    player.connected = true;
    this.saveToDisk();
    return { room, player };
  }

  joinRoom(code: string, nickname: string, socketId: string) {
    const room = this.getRoom(code);
    if (!room) {
      return { error: "Room not found." as const };
    }

    if (room.match) {
      return { error: "Game already started in this room." as const };
    }

    if (room.players.length >= 5) {
      return { error: "Room is full." as const };
    }

    const player: RoomPlayer = {
      id: `p_${tokenGen()}`,
      sessionToken: tokenGen(),
      nickname,
      socketId,
      connected: true,
      host: false,
      ready: false,
    };

    room.players.push(player);
    this.saveToDisk();
    return { room, player };
  }

  leaveBySocket(socketId: string) {
    for (const room of this.rooms.values()) {
      const player = room.players.find((p) => p.socketId === socketId);
      if (!player) {
        continue;
      }

      player.connected = false;
      player.socketId = null;
      player.ready = false;

      if (player.host) {
        const nextHost = room.players.find((p) => p.id !== player.id && p.connected);
        if (nextHost) {
          nextHost.host = true;
          player.host = false;
        }
      }

      if (!room.match) {
        const anyConnected = room.players.some((p) => p.connected);
        if (!anyConnected) {
          this.rooms.delete(room.code);
          this.clearNpcTimer(room.code);
          this.saveToDisk();
        }
      }

      if (room.match) {
        const mp = room.match.players.find((p) => p.id === player.id);
        if (mp) {
          mp.connected = false;
          room.match.log.unshift({
            id: tokenGen(),
            at: Date.now(),
            message: `${player.nickname} disconnected.`,
          });
        }
      }

      this.saveToDisk();
      return room;
    }

    return null;
  }

  toggleReady(code: string, playerId: string) {
    const room = this.getRoom(code);
    if (!room || room.match) {
      return { error: "Cannot toggle ready right now." as const };
    }

    const player = room.players.find((p) => p.id === playerId);
    if (!player) {
      return { error: "Player not found." as const };
    }

    player.ready = !player.ready;
    this.saveToDisk();
    return { room };
  }

  startGame(code: string, hostId: string, npcCount = 0, npcProfile: NpcProfile = "balanced") {
    const room = this.getRoom(code);
    if (!room) {
      return { error: "Room not found." as const };
    }

    const host = room.players.find((p) => p.id === hostId);
    if (!host?.host) {
      return { error: "Only the host can start the game." as const };
    }

    if (room.match) {
      return { error: "Game already in progress." as const };
    }

    if (room.players.length < 2 && npcCount === 0) {
      return { error: "Need at least 2 players or bots." as const };
    }

    const notReady = room.players.filter((p) => !p.ready && p.connected);
    if (notReady.length > 0) {
      return { error: "All connected players must be ready." as const };
    }

    const botsToAdd = Math.max(0, Math.min(npcCount, 5 - room.players.length));
    for (let i = 0; i < botsToAdd; i += 1) {
      room.players.push({
        id: `npc_${tokenGen()}`,
        sessionToken: tokenGen(),
        nickname: `NPC ${i + 1}`,
        socketId: null,
        connected: true,
        host: false,
        ready: true,
      });
    }

    room.match = createMatch(
      `m_${tokenGen()}`,
      "multiplayer",
      room.players.map((p) => ({
        id: p.id,
        name: p.nickname,
        kind: p.id.startsWith("npc_") ? "npc" : "human",
        npcProfile: p.id.startsWith("npc_") ? npcProfile : undefined,
        connected: p.connected,
      })),
    );

    this.autoRunNpcs(room);
    this.saveToDisk();
    return { room };
  }

  private assertSeq(room: Room, playerId: string, seq: number) {
    const last = room.lastSeqByPlayerId[playerId] ?? -1;
    if (seq <= last) {
      return false;
    }

    room.lastSeqByPlayerId[playerId] = seq;
    return true;
  }

  performAction(
    code: string,
    playerId: string,
    seq: number,
    action: { type: "roll" } | { type: "bank" } | { type: "keep"; selectedIndices: number[] },
  ) {
    const room = this.getRoom(code);
    if (!room || !room.match) {
      return { error: "Game not found." as const };
    }

    if (!this.assertSeq(room, playerId, seq)) {
      return { error: "Stale action ignored." as const };
    }

    let result;
    if (action.type === "roll") {
      result = applyRoll(room.match, playerId);
    } else if (action.type === "bank") {
      result = applyBank(room.match, playerId);
    } else {
      result = applyKeepDice(room.match, playerId, action.selectedIndices);
    }

    if (!result.ok) {
      return { error: result.error ?? "Action failed." as const, room };
    }

    room.match = result.state;
    this.autoRunNpcs(room);
    this.saveToDisk();
    return { room };
  }

  private autoRunNpcs(room: Room) {
    this.scheduleNpcTurn(room);
  }

  snapshot(room: Room): ClientRoomSnapshot {
    return {
      code: room.code,
      phase: room.match ? (room.match.phase === "active" ? "active" : "completed") : "lobby",
      players: room.players.map((player) => ({
        id: player.id,
        nickname: player.nickname,
        connected: player.connected,
        host: player.host,
        ready: player.ready,
      })),
      match: room.match,
    };
  }
}
