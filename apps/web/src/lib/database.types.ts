// Maintained with the SQL migration. Regenerate against your project with `supabase gen types typescript`.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];
type Relation = {
  foreignKeyName: string;
  columns: string[];
  isOneToOne: boolean;
  referencedRelation: string;
  referencedColumns: string[];
};
type Table<R, U = Partial<R>, Relations extends Relation[] = []> = {
  Row: R;
  Insert: Partial<R>;
  Update: U;
  Relationships: Relations;
};
type ProfileRow = {
  id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
  discoverable: boolean;
  created_at: string;
  updated_at: string;
};
type ScheduleRow = {
  id: string;
  owner_id: string;
  title: string;
  semester: string;
  start_date: string;
  end_date: string;
  timezone: string;
  visibility: "private" | "friends";
  imported_at: string;
  updated_at: string;
};
type CourseRow = {
  id: string;
  schedule_id: string;
  code: string;
  title: string;
  section: string;
};
type MeetingRow = {
  id: string;
  course_id: string;
  meeting_type: string;
  weekdays: number[];
  start_time: string;
  end_time: string;
  start_date: string;
  end_date: string;
  location: string;
  instructor: string;
  exceptions: string[];
};
export type Database = {
  public: {
    Tables: {
      profiles: Table<
        ProfileRow,
        Partial<
          Pick<
            ProfileRow,
            "display_name" | "username" | "avatar_url" | "discoverable"
          >
        >
      >;
      schedules: Table<
        ScheduleRow,
        Partial<Pick<ScheduleRow, "title" | "visibility">>
      >;
      courses: Table<
        CourseRow,
        never,
        [
          {
            foreignKeyName: "courses_schedule_id_fkey";
            columns: ["schedule_id"];
            isOneToOne: false;
            referencedRelation: "schedules";
            referencedColumns: ["id"];
          },
        ]
      >;
      meetings: Table<
        MeetingRow,
        never,
        [
          {
            foreignKeyName: "meetings_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
        ]
      >;
      friend_requests: Table<
        {
          id: string;
          sender_id: string;
          recipient_id: string;
          user_low: string;
          user_high: string;
          created_at: string;
        },
        never
      >;
      friendships: Table<
        { user_low: string; user_high: string; created_at: string },
        never
      >;
    };
    Views: Record<string, never>;
    Functions: {
      search_profiles: {
        Args: { query: string };
        Returns: Pick<
          ProfileRow,
          "id" | "display_name" | "username" | "avatar_url"
        >[];
      };
      send_friend_request: { Args: { recipient: string }; Returns: string };
      respond_friend_request: {
        Args: { request_id: string; accept: boolean };
        Returns: undefined;
      };
      import_schedule: {
        Args: { payload: Json; replace_existing?: boolean };
        Returns: string;
      };
      are_friends: { Args: { other_id: string }; Returns: boolean };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
