import { queryKeys } from "@melodix/shared/api-client";
import { ROOM_CONTROL_EVENT, roomChannelName, type RoomControlMessage } from "@melodix/shared/types";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { isMock } from "@/lib/config";
import { mockBackend } from "@/lib/mock";
import { getSupabase } from "@/lib/supabase";

type ControlHandler = (message: RoomControlMessage) => void;
type SendControl = (message: RoomControlMessage) => void;

export function useRoomState(code: string) {
  return useQuery({
    queryKey: queryKeys.room(code),
    queryFn: ({ signal }) => api.rooms.state(code, signal).then((r) => r.data),
    enabled: Boolean(code),
    retry: false,
    refetchInterval: 15_000
  });
}

/**
 * The rooms the signed-in person has joined. Tab screens stay mounted, so the list is
 * refreshed each time its screen comes back into view, for example after leaving a room.
 */
export function useMyRooms() {
  const query = useQuery({
    queryKey: queryKeys.myRooms,
    queryFn: ({ signal }) => api.rooms.mine(signal).then((r) => r.data),
    staleTime: 0
  });
  const { refetch } = query;
  const firstFocus = useRef(true);
  useFocusEffect(useCallback(() => {
    // The query already loads on mount; refresh on later visits only.
    if (firstFocus.current) {
      firstFocus.current = false;
      return;
    }
    void refetch();
  }, [refetch]));
  return query;
}

/** Same private channel as the web: DB changes refresh state, broadcasts carry control. */
function useSupabaseRoomChannel(roomId: string | undefined, code: string, onControl?: ControlHandler): SendControl {
  const client = useQueryClient();
  const channelRef = useRef<RealtimeChannel | null>(null);
  const handler = useRef(onControl);
  handler.current = onControl;

  useEffect(() => {
    if (!roomId) return;
    const supabase = getSupabase();
    const refresh = () => void client.invalidateQueries({ queryKey: queryKeys.room(code) });
    const channel = supabase.channel(roomChannelName(roomId), { config: { private: true, broadcast: { self: false } } })
      .on("postgres_changes", { event: "*", schema: "public", table: "queue_items", filter: `room_id=eq.${roomId}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `id=eq.${roomId}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "room_members", filter: `room_id=eq.${roomId}` }, refresh)
      .on("broadcast", { event: ROOM_CONTROL_EVENT }, ({ payload }) => handler.current?.(payload as RoomControlMessage));
    void supabase.realtime.setAuth().then(() => channel.subscribe());
    channelRef.current = channel;
    return () => { channelRef.current = null; void supabase.removeChannel(channel); };
  }, [client, code, roomId]);

  return useCallback((message: RoomControlMessage) => {
    void channelRef.current?.send({ type: "broadcast", event: ROOM_CONTROL_EVENT, payload: message });
  }, []);
}

/** Mock mode: the room lives on this device, so updates come from the in-app demo backend. */
function useMockRoomChannel(roomId: string | undefined, code: string, onControl?: ControlHandler): SendControl {
  const client = useQueryClient();
  const handler = useRef(onControl);
  handler.current = onControl;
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
