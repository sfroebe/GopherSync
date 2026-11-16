import { z } from "zod";
import {
  normalizeSchedule,
  type FriendRequest,
  type Friendship,
  type Profile,
  type ScheduleImport,
  type StoredSchedule,
} from "@gophersync/shared";
import { requireSupabase } from "../lib/supabase";
import type { Json } from "../lib/database.types";
export type Snapshot = {
  profiles: Profile[];
  requests: FriendRequest[];
  friendships: Friendship[];
  schedules: StoredSchedule[];
  discoverable: boolean;
};
export const emptySnapshot: Snapshot = {
  profiles: [],
  requests: [],
  friendships: [],
  schedules: [],
  discoverable: true,
};
const rowSchema = z.object({
  id: z.string(),
  owner_id: z.string(),
  title: z.string(),
  semester: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  timezone: z.string(),
  visibility: z.enum(["private", "friends"]),
  imported_at: z.string(),
  courses: z.array(
    z.object({
      code: z.string(),
      title: z.string(),
      section: z.string(),
      meetings: z.array(
        z.object({
          meeting_type: z.string(),
          weekdays: z.array(z.number()),
          start_time: z.string(),
          end_time: z.string(),
          start_date: z.string(),
          end_date: z.string(),
          location: z.string(),
          instructor: z.string(),
          exceptions: z.array(z.string()),
        }),
      ),
    }),
  ),
});
export function scheduleFromRow(raw: unknown): StoredSchedule {
  const r = rowSchema.parse(raw);
  return {
    ...normalizeSchedule({
      version: 1,
      title: r.title,
      semester: r.semester,
      startDate: r.start_date,
      endDate: r.end_date,
      timezone: r.timezone,
      courses: r.courses.map((c) => ({
        ...c,
        meetings: c.meetings.map((m) => ({
          type: m.meeting_type,
          weekdays: m.weekdays,
          startTime: m.start_time.slice(0, 5),
          endTime: m.end_time.slice(0, 5),
          startDate: m.start_date,
          endDate: m.end_date,
          location: m.location,
          instructor: m.instructor,
          exceptions: m.exceptions,
        })),
      })),
    }),
    id: r.id,
    ownerId: r.owner_id,
    visibility: r.visibility,
    importedAt: r.imported_at,
  };
}
export async function fetchSnapshot(userId: string): Promise<Snapshot> {
  const client = requireSupabase();
  const [profiles, requests, friendships] = await Promise.all([
    client
      .from("profiles")
      .select("id,display_name,username,avatar_url,discoverable"),
    client.from("friend_requests").select("*"),
    client.from("friendships").select("*"),
  ]);
  for (const r of [profiles, requests, friendships]) if (r.error) throw r.error;
  const schedules: StoredSchedule[] = [];
  for (let from = 0; ; from += 100) {
    const { data, error } = await client
      .from("schedules")
      .select("*, courses(*, meetings(*))")
      .order("id")
      .range(from, from + 99);
    if (error) throw error;
    schedules.push(...(data ?? []).map(scheduleFromRow));
    if ((data?.length ?? 0) < 100) break;
  }
  return {
    profiles: profiles.data ?? [],
    requests: requests.data ?? [],
    friendships: friendships.data ?? [],
    schedules,
    discoverable:
      profiles.data?.find((p) => p.id === userId)?.discoverable ?? true,
  };
}
export async function saveImport(input: ScheduleImport, replace: boolean) {
  const payload = normalizeSchedule(input);
  const { data, error } = await requireSupabase().rpc("import_schedule", {
    payload: payload as Json,
    replace_existing: replace,
  });
  if (error) throw error;
  return data;
}
export async function searchProfiles(query: string) {
  const { data, error } = await requireSupabase().rpc("search_profiles", {
    query,
  });
  if (error) throw error;
  return data ?? [];
}
export async function sendRequest(recipient: string) {
  const { error } = await requireSupabase().rpc("send_friend_request", {
    recipient,
  });
  if (error) throw error;
}
export async function respondRequest(id: string, accept: boolean) {
  const { error } = await requireSupabase().rpc("respond_friend_request", {
    request_id: id,
    accept,
  });
  if (error) throw error;
}
export async function cancelRequest(id: string) {
  const { error } = await requireSupabase()
    .from("friend_requests")
    .delete()
    .eq("id", id);
  if (error) throw error;
}
export async function removeFriend(userId: string, otherId: string) {
  const [low, high] = [userId, otherId].sort();
  const { error } = await requireSupabase()
    .from("friendships")
    .delete()
    .eq("user_low", low)
    .eq("user_high", high);
  if (error) throw error;
}
export async function updateProfile(
  id: string,
  profile: { display_name: string; username: string; discoverable: boolean },
) {
  const { error } = await requireSupabase()
    .from("profiles")
    .update(profile)
    .eq("id", id);
  if (error) throw error;
}
export async function updateSharing(
  id: string,
  visibility: "private" | "friends",
) {
  const { error } = await requireSupabase()
    .from("schedules")
    .update({ visibility })
    .eq("id", id);
  if (error) throw error;
}
export async function deleteSchedule(id: string) {
  const { error } = await requireSupabase()
    .from("schedules")
    .delete()
    .eq("id", id);
  if (error) throw error;
}
