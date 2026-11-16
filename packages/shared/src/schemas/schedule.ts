import { z } from "zod";

export const dateSchema = z.iso.date();
export const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:mm time");
export const meetingSchema = z
  .object({
    type: z.string().trim().min(1).max(50).default("Class"),
    weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    startTime: timeSchema,
    endTime: timeSchema,
    startDate: dateSchema,
    endDate: dateSchema,
    location: z.string().trim().max(200).default(""),
    instructor: z.string().trim().max(200).default(""),
    exceptions: z.array(dateSchema).max(366).default([]),
  })
  .superRefine((m, ctx) => {
    if (m.endTime <= m.startTime)
      ctx.addIssue({
        code: "custom",
        message:
          "Meeting end time must follow start time (split overnight meetings)",
        path: ["endTime"],
      });
    if (m.endDate < m.startDate)
      ctx.addIssue({
        code: "custom",
        message: "Meeting end date must follow start date",
        path: ["endDate"],
      });
  });
export const courseSchema = z.object({
  code: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(200),
  section: z.string().trim().max(40).default(""),
  meetings: z.array(meetingSchema).min(1).max(50),
});
export const importMetadataSchema = z
  .object({
    title: z.string().trim().min(1).max(100),
    semester: z.string().trim().min(1).max(60),
    startDate: dateSchema,
    endDate: dateSchema,
    timezone: z
      .string()
      .max(80)
      .refine((zone) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: zone });
          return true;
        } catch {
          return false;
        }
      }, "Unknown IANA timezone"),
  })
  .superRefine((s, ctx) => {
    if (
      s.endDate < s.startDate ||
      Date.parse(s.endDate) - Date.parse(s.startDate) > 366 * 86400000
    )
      ctx.addIssue({
        code: "custom",
        message: "Semester must span at most one year, with end after start",
        path: ["endDate"],
      });
  });
export const scheduleSchema = importMetadataSchema
  .safeExtend({
    version: z.literal(1).default(1),
    courses: z.array(courseSchema).min(1).max(80),
  })
  .superRefine((s, ctx) => {
    s.courses.forEach((c, i) =>
      c.meetings.forEach((m, j) => {
        if (m.startDate < s.startDate || m.endDate > s.endDate)
          ctx.addIssue({
            code: "custom",
            message: "Meeting dates must fall within the semester",
            path: ["courses", i, "meetings", j],
          });
      }),
    );
  });
export type Meeting = z.infer<typeof meetingSchema>;
export type Course = z.infer<typeof courseSchema>;
export type ScheduleImport = z.infer<typeof scheduleSchema>;
export type ImportMetadata = Omit<ScheduleImport, "courses" | "version">;
export type Profile = {
  id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
};
export type StoredSchedule = ScheduleImport & {
  id: string;
  ownerId: string;
  visibility: "private" | "friends";
  importedAt: string;
};
export type FriendRequest = {
  id: string;
  sender_id: string;
  recipient_id: string;
  created_at: string;
};
export type Friendship = {
  user_low: string;
  user_high: string;
  created_at: string;
};
export const profileSchema = z.object({
  display_name: z.string().trim().min(1).max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9_]{3,30}$/,
      "Use 3–30 lowercase letters, numbers, or underscores",
    ),
});
export function normalizeSchedule(input: unknown): ScheduleImport {
  const parsed = scheduleSchema.parse(input);
  const groups = new Map<string, Course>();
  for (const c of parsed.courses) {
    const normalized = {
      ...c,
      code: c.code.toUpperCase().replace(/\s+/g, " "),
    };
    const key = JSON.stringify([normalized.code, c.section, c.title]);
    const existing = groups.get(key);
    groups.set(key, {
      ...normalized,
      meetings: [...(existing?.meetings ?? []), ...c.meetings],
    });
  }
  const courses = [...groups.values()]
    .map((c) => ({
      ...c,
      meetings: [
        ...new Map(
          c.meetings.map((m) => {
            const meeting = {
              ...m,
              weekdays: [...new Set(m.weekdays)].sort(),
              exceptions: [...new Set(m.exceptions)].sort(),
            };
            return [JSON.stringify(meeting), meeting];
          }),
        ).values(),
      ].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    }))
    .sort((a, b) =>
      `${a.code}|${a.section}|${a.title}`.localeCompare(
        `${b.code}|${b.section}|${b.title}`,
      ),
    );
  return scheduleSchema.parse({ ...parsed, courses });
}
