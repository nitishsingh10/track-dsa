export type Platform = "LeetCode" | "GeeksforGeeks";
export type Difficulty = "Easy" | "Medium" | "Hard";

export type Question = {
  problem_key: string;
  title: string;
  platform: Platform;
  difficulty: Difficulty;
  topic: string;
  url: string;
  solved: boolean;
  solved_at?: string | null;
};

export type UserProfile = {
  id?: string;
  email?: string;
  profile_complete?: boolean;
  display_name: string;
  leetcode_username: string;
  gfg_username: string;
  github_username: string;
  daily_goal: number;
  bio?: string;
};

export const emptyProfile: UserProfile = {
  display_name: "",
  leetcode_username: "",
  gfg_username: "",
  github_username: "",
  daily_goal: 5,
  bio: "",
};

export function slugFromUrl(url: string) {
  const normalized = url.toLowerCase();
  const problemPath = normalized.split("/problems/")[1]?.split(/[?#]/)[0];
  const slug = problemPath?.split("/").filter(Boolean)[0] ?? normalized.split("/").filter(Boolean).at(-1);
  return slug?.replace(/[^a-z0-9-]/g, "") ?? "";
}

export function todayKey() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}
