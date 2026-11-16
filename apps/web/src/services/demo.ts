import {
  normalizeSchedule,
  type Profile,
  type StoredSchedule,
} from "@gophersync/shared";
import { DEMO_USER_ID } from "../contexts/AuthContext";
import type { Snapshot } from "./data";
import { readStorage, writeStorage } from "../lib/storage";
export const demoProfiles: Profile[] = [
  {
    id: DEMO_USER_ID,
    display_name: "Alex Morgan",
    username: "alexm",
    avatar_url: null,
  },
  {
    id: "demo-nick",
    display_name: "Nick Chen",
    username: "nickchen",
    avatar_url: null,
  },
  {
    id: "demo-will",
    display_name: "Will Johnson",
    username: "willj",
    avatar_url: null,
  },
  {
    id: "demo-maya",
    display_name: "Maya Patel",
    username: "mayap",
    avatar_url: null,
  },
];
const base = {
  title: "My fall classes",
  semester: "Fall 2026",
  startDate: "2026-09-08",
  endDate: "2026-12-22",
  timezone: "America/Chicago",
};
const course = (
  code: string,
  title: string,
  days: number[],
  start: string,
  end: string,
  location: string,
  type = "Lecture",
) => ({
  code,
  title,
  section: "001",
  meetings: [
    {
      weekdays: days,
      startTime: start,
      endTime: end,
      startDate: base.startDate,
      endDate: base.endDate,
      location,
      type,
      exceptions: ["2026-11-26", "2026-11-27"],
    },
  ],
});
const lists = [
  [
    course(
      "CSCI 2021",
      "Machine Architecture & Organization",
      [1, 3, 5],
      "09:05",
      "10:00",
      "Keller Hall 3-210",
    ),
    course(
      "MATH 2263",
      "Multivariable Calculus",
      [2, 4],
      "10:10",
      "12:00",
      "Vincent Hall 16",
    ),
    course(
      "CSCI 2041",
      "Advanced Programming Principles",
      [1, 3],
      "13:00",
      "14:15",
      "Keller Hall 3-180",
    ),
    course(
      "PHYS 1301W",
      "Introductory Physics",
      [4],
      "14:30",
      "16:20",
      "Tate Hall 120",
      "Laboratory",
    ),
  ],
  [
    course(
      "ECON 1101",
      "Principles of Microeconomics",
      [1, 3, 5],
      "09:30",
      "10:45",
      "Hanson Hall 1-108",
    ),
    course(
      "STAT 3021",
      "Introduction to Probability",
      [2, 4],
      "09:00",
      "10:15",
      "Ford Hall 130",
    ),
    course(
      "MGMT 3001",
      "Fundamentals of Management",
      [1, 3],
      "14:00",
      "15:15",
      "Carlson 1-123",
    ),
  ],
  [
    course(
      "CSCI 1933",
      "Introduction to Algorithms",
      [1, 3, 5],
      "10:00",
      "11:00",
      "Keller Hall 3-115",
    ),
    course(
      "WRIT 1301",
      "University Writing",
      [2, 4],
      "13:00",
      "14:15",
      "Lind Hall 26",
    ),
  ],
];
export function initialDemo(): Snapshot {
  return {
    profiles: demoProfiles,
    requests: [
      {
        id: "demo-request",
        sender_id: "demo-maya",
        recipient_id: DEMO_USER_ID,
        created_at: new Date().toISOString(),
      },
    ],
    friendships: [
      { user_low: DEMO_USER_ID, user_high: "demo-nick", created_at: "" },
      { user_low: DEMO_USER_ID, user_high: "demo-will", created_at: "" },
    ],
    schedules: lists.map(
      (courses, i) =>
        ({
          ...normalizeSchedule({ ...base, courses }),
          id: `demo-schedule-${i}`,
          ownerId: demoProfiles[i].id,
          visibility: i === 0 ? "private" : "friends",
          importedAt: new Date().toISOString(),
        }) as StoredSchedule,
    ),
    discoverable: true,
  };
}
export function loadDemo(): Snapshot {
  try {
    const saved = readStorage("gs-demo-data-v1");
    if (saved) {
      const parsed = JSON.parse(saved) as Snapshot;
      return {
        ...parsed,
        schedules: parsed.schedules.map((s) => ({
          ...s,
          ...normalizeSchedule(s),
        })),
      };
    }
  } catch {
    /* Reset corrupt local demo. */
  }
  return initialDemo();
}
export function persistDemo(snapshot: Snapshot) {
  writeStorage("gs-demo-data-v1", JSON.stringify(snapshot));
}
