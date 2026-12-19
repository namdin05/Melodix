import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@melodix/shared/api-client";
import { ROOM_CONTROL_EVENT, roomChannelName, type RoomControlMessage } from "@melodix/shared/types";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef } from "react";
import { api } from "@/lib/api-client";
import { supabase } from "@/lib/supabase";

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
 * Subscribes to the room's private realtime channel: database changes refresh the room
 * state, and broadcast messages carry playback control between the remote and the screen.
 */
export function useRoomChannel(roomId: string | undefined, code: string, onControl?: (message: RoomControlMessage) => void) {
  const client = useQueryClient();
  const channelRef = useRef<RealtimeChannel | null>(null);
  const handler = useRef(onControl);
  handler.current = onControl;

  useEffect(() => {
    if (!roomId) return;
    const refresh = () => void client.invalidateQueries({ queryKey: queryKeys.room(code) });
    const channel = supabase.channel(roomChannelName(roomId), { config: { private: true, broadcast: { self: false } } })
      .on("postgres_changes", { event: "*", schema: "public", table: "queue_items", filter: `room_id=eq.${roomId}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `id=eq.${roomId}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "room_members", filter: `room_id=eq.${roomId}` }, refresh)
      .on("broadcast", { event: ROOM_CONTROL_EVENT }, ({ payload }) => handler.current?.(payload as RoomControlMessage));
    void supabase.realtime.setAuth().then(() => channel.subscribe());
    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [client, code, roomId]);

  return useCallback((message: RoomControlMessage) => {
    void channelRef.current?.send({ type: "broadcast", event: ROOM_CONTROL_EVENT, payload: message });
  }, []);
}

export const joinUrl = (code: string) => `${window.location.origin}/join/${code}`;
