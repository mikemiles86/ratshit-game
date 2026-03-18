"use client";

import { io, Socket } from "socket.io-client";

let socketSingleton: Socket | null = null;

export const getSocket = (): Socket => {
  if (!socketSingleton) {
    socketSingleton = io({
      autoConnect: true,
      transports: ["websocket", "polling"],
    });
  }

  return socketSingleton;
};
