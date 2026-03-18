import { createServer } from "http";

import next from "next";
import { Server as SocketIOServer } from "socket.io";

import { MultiplayerService } from "./src/server/multiplayer/service";

const dev = process.env.NODE_ENV !== "production";
const hostname = "0.0.0.0";
const port = Number.parseInt(process.env.PORT ?? "3000", 10);

const app = next({ dev, hostname, port });
const handler = app.getRequestHandler();

void app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    void handler(req, res);
  });

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: "*",
    },
  });

  const multiplayer = new MultiplayerService(process.env.ROOM_STATE_FILE, (roomCode, snapshot) => {
    io.to(roomCode).emit("room:update", snapshot);
  });

  io.on("connection", (socket) => {
    socket.on(
      "room:create",
      (
        payload: { nickname: string },
        ack?: (response: { ok: boolean; error?: string; data?: unknown }) => void,
      ) => {
        const nickname = payload?.nickname?.trim();
        if (!nickname) {
          ack?.({ ok: false, error: "Nickname is required." });
          return;
        }

        const { room, player } = multiplayer.createRoom(nickname, socket.id);
        socket.join(room.code);

        const data = {
          room: multiplayer.snapshot(room),
          me: {
            playerId: player.id,
            token: player.sessionToken,
          },
        };

        io.to(room.code).emit("room:update", multiplayer.snapshot(room));
        ack?.({ ok: true, data });
      },
    );

    socket.on(
      "room:join",
      (
        payload: { code: string; nickname: string },
        ack?: (response: { ok: boolean; error?: string; data?: unknown }) => void,
      ) => {
        const code = payload?.code?.trim().toUpperCase();
        const nickname = payload?.nickname?.trim();
        if (!code || !nickname) {
          ack?.({ ok: false, error: "Room code and nickname are required." });
          return;
        }

        const result = multiplayer.joinRoom(code, nickname, socket.id);
        if ("error" in result) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        socket.join(result.room.code);
        const data = {
          room: multiplayer.snapshot(result.room),
          me: {
            playerId: result.player.id,
            token: result.player.sessionToken,
          },
        };

        io.to(result.room.code).emit("room:update", multiplayer.snapshot(result.room));
        ack?.({ ok: true, data });
      },
    );

    socket.on(
      "room:reconnect",
      (
        payload: { code: string; playerId: string; token: string },
        ack?: (response: { ok: boolean; error?: string; data?: unknown }) => void,
      ) => {
        const result = multiplayer.joinRoomByToken(
          payload?.code?.trim().toUpperCase(),
          payload?.playerId,
          payload?.token,
          socket.id,
        );

        if ("error" in result) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        socket.join(result.room.code);
        io.to(result.room.code).emit("room:update", multiplayer.snapshot(result.room));
        ack?.({ ok: true, data: { room: multiplayer.snapshot(result.room) } });
      },
    );

    socket.on(
      "room:toggleReady",
      (
        payload: { code: string; playerId: string },
        ack?: (response: { ok: boolean; error?: string }) => void,
      ) => {
        const result = multiplayer.toggleReady(payload?.code, payload?.playerId);
        if ("error" in result) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        io.to(result.room.code).emit("room:update", multiplayer.snapshot(result.room));
        ack?.({ ok: true });
      },
    );

    socket.on(
      "room:start",
      (
        payload: { code: string; hostId: string; npcCount: number; npcProfile: "conservative" | "balanced" | "aggressive" },
        ack?: (response: { ok: boolean; error?: string }) => void,
      ) => {
        const result = multiplayer.startGame(
          payload?.code,
          payload?.hostId,
          payload?.npcCount,
          payload?.npcProfile,
        );

        if ("error" in result) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        io.to(result.room.code).emit("room:update", multiplayer.snapshot(result.room));
        ack?.({ ok: true });
      },
    );

    socket.on(
      "game:action",
      (
        payload:
          | { code: string; playerId: string; seq: number; type: "roll" }
          | { code: string; playerId: string; seq: number; type: "bank" }
          | { code: string; playerId: string; seq: number; type: "keep"; selectedIndices: number[] },
        ack?: (response: { ok: boolean; error?: string }) => void,
      ) => {
        const result = multiplayer.performAction(payload.code, payload.playerId, payload.seq, payload as never);
        if ("error" in result) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        io.to(result.room.code).emit("room:update", multiplayer.snapshot(result.room));
        ack?.({ ok: true });
      },
    );

    socket.on("disconnect", () => {
      const room = multiplayer.leaveBySocket(socket.id);
      if (room) {
        io.to(room.code).emit("room:update", multiplayer.snapshot(room));
      }
    });
  });

  httpServer.listen(port, hostname, () => {
    console.log(`> Ready on http://${hostname}:${port}`);
  });
});
