/**
 * Safe Historical Solve Reconciliation Script (LeetCode & GeeksforGeeks).
 *
 * Fetches available successful submission records (including successful resubmissions),
 * compares against existing `public.solved_problems` rows, reports recovered records,
 * earlier timestamps found, resubmissions collapsed, unmatched submissions, and
 * ambiguous matches per user & platform.
 *
 * NEVER deletes historical rows, NEVER resets points, NEVER guesses missing timestamps,
 * and NEVER prints DATABASE_URL or credentials.
 *
 * Usage:
 *   node --env-file=.env.production.local scripts/reconcile-missed-solves.mjs          # dry-run (read-only)
 *   node --env-file=.env.production.local scripts/reconcile-missed-solves.mjs --apply  # apply idempotently
 */
import { neon } from "@neondatabase/serverless";

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function normalizeTitle(value) {
  return safeDecode(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function extractSlug(input, platform) {
  if (!input) return "";
  let raw = safeDecode(String(input).trim()).toLowerCase().split(/[?#]/)[0] ?? "";
  const match = raw.match(/\/problems?\/([^/]+)(?:\/|$)/i);
  if (match?.[1]) {
    raw = match[1];
  } else {
    raw = raw.replace(/\/+$/, "");
    if (platform === "GeeksforGeeks") raw = raw.replace(/\/[0-9]+$/, "").replace(/\/+$/, "");
    const parts = raw.split("/").filter(Boolean);
    raw = parts.at(-1) ?? raw;
  }
  const cleaned = raw.trim().replace(/[^a-z0-9-]/g, "");
  return platform === "LeetCode" ? cleaned.replace(/^\d+-/, "") : cleaned;
}

function parseTimestamp(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === "") return null;
  const str = String(raw).trim();
  const num = Number(str);
  const d =
    typeof raw === "number" || /^\d+$/.test(str)
      ? new Date(num * (num < 10_000_000_000 ? 1000 : 1))
      : new Date(str);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function pickEarliest(a, b) {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(a) <= Date.parse(b) ? a : b;
}

function collectGfgRecords(node, out, depth = 0) {
  if (!node || depth > 5) return;
  if (Array.isArray(node)) {
    for (const item of node) collectGfgRecords(item, out, depth + 1);
    return;
  }
  if (typeof node !== "object") return;
  if (node.slug || node.pname || node.question || node.title || node.questionUrl || node.url) {
    out.push(node);
    return;
  }
  for (const [key, val] of Object.entries(node)) {
    if (["count", "total", "status", "message", "code", "page", "limit"].includes(key.toLowerCase())) continue;
    if (val && typeof val === "object") collectGfgRecords(val, out, depth + 1);
  }
}

async function fetchLeetCode(username) {
  const query =
    "query recentAcSubmissionList($username: String!, $limit: Int!) { recentAcSubmissionList(username: $username, limit: $limit) { title titleSlug timestamp } }";
  for (const limit of [100, 20]) {
    const res = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: { "content-type": "application/json", referer: "https://leetcode.com/" },
      body: JSON.stringify({ query, variables: { username, limit } }),
    });
    if (!res.ok) continue;
    const json = await res.json();
    const list = json?.data?.recentAcSubmissionList;
    if (Array.isArray(list)) {
      return list.map((item) => ({
        title: item.title ?? "",
        slug: extractSlug(item.titleSlug ?? "", "LeetCode"),
        solved_at: parseTimestamp(item.timestamp),
      }));
    }
  }
  throw new Error("Could not fetch LeetCode submissions.");
}

async function fetchGfg(username) {
  const res = await fetch("https://practiceapi.geeksforgeeks.org/api/v1/user/problems/submissions/", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/plain, */*",
      origin: "https://www.geeksforgeeks.org",
      referer: "https://www.geeksforgeeks.org/",
      "user-agent": "Mozilla/5.0",
    },
    body: JSON.stringify({ handle: username, requestType: "", year: "", month: "" }),
  });
  if (!res.ok) throw new Error(`GFG returned ${res.status}.`);
  const json = await res.json();
  const container = json?.result ?? json?.data?.result ?? json?.solvedStats;
  if (!container) throw new Error("Unrecognized GFG response schema.");
  const records = [];
  collectGfgRecords(container, records);
  return records.map((item) => ({
    title: item.pname ?? item.question ?? item.title ?? item.slug ?? "",
    slug: extractSlug(item.slug || item.questionUrl || item.url || "", "GeeksforGeeks"),
    solved_at: parseTimestamp(item.solvedAt ?? item.user_subtime ?? item.created_date ?? item.timestamp),
  }));
}

function dateKeyIST(iso) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function ptsFor(difficulty) {
  if (difficulty === "Easy") return 1;
  if (difficulty === "Medium") return 3;
  if (difficulty === "Hard") return 5;
  return 0;
}

async function main() {
  const apply = process.argv.includes("--apply");
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is required.");
    process.exit(1);
  }

  const sql = neon(url);
  console.log(`Mode: ${apply ? "APPLY (idempotent recovery)" : "DRY RUN (read-only)"}`);

  const users = await sql`
    select id, display_name, leetcode_username, gfg_username
    from public.app_users
    where leetcode_username <> '' or gfg_username <> ''
    order by display_name asc
  `;

  const problems = await sql`
    select problem_key, platform, title, url, difficulty
    from public.problems
  `;

  const totals = {
    LeetCode: { recovered: 0, earlierTs: 0, alreadySolved: 0, resubmissionsCollapsed: 0, unmatched: 0, ambiguous: 0, failed: 0 },
    GeeksforGeeks: { recovered: 0, earlierTs: 0, alreadySolved: 0, resubmissionsCollapsed: 0, unmatched: 0, ambiguous: 0, failed: 0 },
  };

  for (const user of users) {
    const existingRows = await sql`
      select problem_key, solved_at
      from public.solved_problems
      where user_id = ${user.id}
    `;
    const existingMap = new Map(existingRows.map((r) => [r.problem_key, r.solved_at ? new Date(r.solved_at).toISOString() : null]));

    for (const [platform, handle] of [
      ["LeetCode", user.leetcode_username],
      ["GeeksforGeeks", user.gfg_username],
    ]) {
      if (!handle?.trim()) continue;
      const stats = totals[platform];
      try {
        const subs = platform === "LeetCode" ? await fetchLeetCode(handle.trim()) : await fetchGfg(handle.trim());
        const platformProblems = problems.filter((p) => p.platform === platform);

        const bySlug = new Map();
        const byTitle = new Map();
        for (const sub of subs) {
          if (sub.slug) {
            const prev = bySlug.get(sub.slug);
            if (!prev) bySlug.set(sub.slug, { ...sub });
            else {
              stats.resubmissionsCollapsed += 1;
              prev.solved_at = pickEarliest(prev.solved_at, sub.solved_at);
            }
          }
          const tKey = normalizeTitle(sub.title);
          if (tKey) {
            const arr = byTitle.get(tKey) ?? [];
            arr.push(sub);
            byTitle.set(tKey, arr);
          }
        }

        const dbTitleCounts = new Map();
        for (const p of platformProblems) {
          const tKey = normalizeTitle(p.title);
          if (tKey) dbTitleCounts.set(tKey, (dbTitleCounts.get(tKey) ?? 0) + 1);
        }

        const usedSlugs = new Set();
        const source = platform === "LeetCode" ? "leetcode" : "geeksforgeeks";

        for (const p of platformProblems) {
          const slug = extractSlug(p.url, platform);
          let hit = slug ? bySlug.get(slug) : null;
          if (!hit) {
            const tKey = normalizeTitle(p.title);
            const tHits = tKey ? byTitle.get(tKey) : null;
            if (tHits?.length) {
              const distinctSlugs = new Set(tHits.map((h) => h.slug).filter(Boolean));
              if (distinctSlugs.size > 1 || (dbTitleCounts.get(tKey) ?? 0) > 1) {
                stats.ambiguous += 1;
                continue;
              }
              hit = tHits.reduce((acc, item) => ({ ...acc, solved_at: pickEarliest(acc.solved_at, item.solved_at) }), { ...tHits[0] });
            }
          }
          if (!hit) continue;
          if (hit.slug) usedSlugs.add(hit.slug);

          const prevTs = existingMap.get(p.problem_key);
          if (existingMap.has(p.problem_key)) {
            stats.alreadySolved += 1;
            const betterTs = pickEarliest(prevTs, hit.solved_at);
            if (betterTs && betterTs !== prevTs) {
              stats.earlierTs += 1;
              if (apply) {
                await sql`
                  update public.solved_problems
                  set solved_at = ${betterTs},
                      first_solved_date = ${dateKeyIST(betterTs)}
                  where user_id = ${user.id} and problem_key = ${p.problem_key}
                `.catch(() => {});
              }
            }
          } else {
            stats.recovered += 1;
            if (apply) {
              const pts = ptsFor(p.difficulty);
              await sql`
                insert into public.solved_problems (
                  user_id, problem_key, solved_at, source, first_solved_date,
                  difficulty_snapshot, overall_points_awarded, workload_points, difficulty_missing
                )
                values (
                  ${user.id}, ${p.problem_key}, ${hit.solved_at}, ${source},
                  ${hit.solved_at ? dateKeyIST(hit.solved_at) : null},
                  ${pts > 0 ? p.difficulty : null}, ${pts}, ${pts}, ${pts === 0}
                )
                on conflict (user_id, problem_key) do nothing
              `.catch(async () => {
                await sql`
                  insert into public.solved_problems (user_id, problem_key, solved_at, source)
                  values (${user.id}, ${p.problem_key}, ${hit.solved_at}, ${source})
                  on conflict (user_id, problem_key) do nothing
                `;
              });
            }
          }
        }

        const uniqueSubSlugs = new Set(subs.map((s) => s.slug).filter(Boolean));
        stats.unmatched += [...uniqueSubSlugs].filter((s) => !usedSlugs.has(s)).length;
      } catch (err) {
        stats.failed += 1;
        console.error(`  [${user.display_name} / ${platform}] failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  console.log("\nReconciliation Summary:");
  console.log(JSON.stringify(totals, null, 2));
}

main().catch((err) => {
  console.error("Reconciliation failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
