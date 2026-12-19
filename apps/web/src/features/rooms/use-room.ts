import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@melodix/shared/api-client";
import { ROOM_CONTROL_EVENT, roomChannelName, type RoomControlMessage } from "@melodix/shared/types";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import { appUrl, isMock } from "@/lib/config";
import { mockBackend } from "@/lib/mock-backend";
import { getSupabase } from "@/lib/supabase";

type ControlHandler = (message: RoomControlMessage) => void;
type SendControl = (message: RoomControlMessage) => void;

export function useRoomState(code: string) {
  return useQuery({
    queryKey: queryKeys.room(code),
    queryFn: ({ signal }) => api.rooms.state(code, signal).then((r) => r.data),
    enabled: Boolean(code),
    retry: false,
    // Realtime keeps this fresh; polling is a safety net for dropped connections.
    refetchInterval: 15_000
  });
}

/**
 * The rooms the signed-in person has joined. Refetched on every visit and every 30 seconds
 * so what is playing stays roughly current; in mock mode other tabs' changes refresh it at once.
 */
export function useMyRooms() {
  const client = useQueryClient();
  useEffect(() => {
    if (!isMock) return;
    return mockBackend().events.subscribe((event) => {
      if (event.type === "room" || event.type === "data") void client.invalidateQueries({ queryKey: queryKeys.myRooms });
    });
  }, [client]);
  return useQuery({
    queryKey: queryKeys.myRooms,
    queryFn: ({ signal }) => api.rooms.mine(signal).then((r) => r.data),
    staleTime: 0,
    refetchInterval: 30_000
  });
}

/**
 * Subscribes to the room's private realtime channel: database changes refresh the room
 * state, and broadcast messages carry playback control between the remote and the screen.
 */
function useSupabaseRoomChannel(roomId: string | undefined, code: string, onControl?: ControlHandler): SendControl {
  const client = useQueryClient();
  const channelRef = useRef<RealtimeChannel | null>(null);
  const handler = useRef(onControl);
  handler.current = onControl;

  useEffect(() => {
    if (!roomId) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    const refresh = () => void client.invalidateQueries({ queryKey: queryKeys.room(code) });
    void getSupabase().then(async (supabase) => {
      if (!active) return;
      const channel = supabase.channel(roomChannelName(roomId), { config: { private: true, broadcast: { self: false } } })
        .on("postgres_changes", { event: "*", schema: "public", table: "queue_items", filter: `room_id=eq.${roomId}` }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `id=eq.${roomId}` }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "room_members", filter: `room_id=eq.${roomId}` }, refresh)
        .on("broadcast", { event: ROOM_CONTROL_EVENT }, ({ payload }) => handler.current?.(payload as RoomControlMessage));
      channelRef.current = channel;
      cleanup = () => {
        channelRef.current = null;
        void supabase.removeChannel(channel);
      };
      await supabase.realtime.setAuth();
      if (active) channel.subscribe();
    });
    return () => {
      active = false;
      cleanup?.();
    };
  }, [client, code, roomId]);

  return useCallback((message: RoomControlMessage) => {
    void channelRef.current?.send({ type: "broadcast", event: ROOM_CONTROL_EVENT, payload: message });
  }, []);
}

/**
 * Mock mode: room changes and control messages travel between the tabs of this browser,
 * so the TV screen and the remote can run side by side.
 */
function useMockRoomChannel(roomId: string | undefined, code: string, onControl?: ControlHandler): SendControl {
  const client = useQueryClient();
  const handler = useRef(onControl);
  handler.current = onControl;
  // Like Supabase's broadcast { self: false }: a sender does not hear its own messages.
  const [origin] = useState(() => Math.random().toString(36).slice(2));

  useEffect(() => {
    if (!roomId) return;
    return mockBackend().events.subscribe((event) => {
      if ((event.type === "room" && event.roomId === roomId) || event.type === "data") {
        void client.invalidateQueries({ queryKey: queryKeys.room(code) });
      }
      if (event.type === "control" && event.roomId === roomId && event.origin !== origin) handler.current?.(event.message);
    });
  }, [client, code, origin, roomId]);

  return useCallback((message: RoomControlMessage) => {
    if (roomId) mockBackend().events.emit({ type: "control", roomId, origin, message });
  }, [origin, roomId]);
}

export const useRoomChannel = isMock ? useMockRoomChannel : useSupabaseRoomChannel;

export const joinUrl = (code: string) => appUrl(`/join/${code}`);
