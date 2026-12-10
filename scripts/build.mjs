// Validates data/ and compiles it to site/graph.json.
//   node scripts/build.mjs          -> validate + write site/graph.json
//   node scripts/build.mjs --check  -> validate only (used on pull requests)
//
// Layout:
//   data/story.yml            the story spine: chapters and their story missions, in order
//   data/missions/<id>.yml    one file per mission, side mission, encounter... (any type)
//   data/unlocks/<id>.yml     one file per unlock (tool, app, vehicle, trophy...)
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHECK_ONLY = process.argv.includes("--check");
const GH = !!process.env.GITHUB_ACTIONS;

const TYPES = ["story", "side", "stranger", "task", "activity", "encounter"];
const KINDS = ["tool", "app", "feature", "vehicle", "weapon", "property", "activity", "outfit", "trophy", "other"];
const STATUSES = ["confirmed", "assumed", "disputed"];
const MISSION_KEYS = ["id", "title", "aka", "type", "giver", "objectives", "requires", "start", "conditions", "unlocks", "cutoff", "missable", "notes", "sources"];
const REQUIRE_KEYS = ["mission", "chapter", "event", "status", "source", "note"];
const START_KEYS = ["do", "where", "source", "note"];
const CONDITION_KEYS = ["time", "characters"];
const CHARACTERS = ["Jason", "Lucia"];
const CUTOFF_KEYS = ["mission", "chapter", "never", "at", "status", "source", "note"];
const UNLOCK_KEYS = ["id", "name", "kind", "notes", "missable", "sources"];
const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const errors = [];
const err = (file, msg) => {
  errors.push(`${file}: ${msg}`);
  if (GH) console.log(`::error file=${file}::${msg}`);
};
// a real http(s) URL: the site opens each one with new URL(), which throws on things like "https://x.com:bad"
const isUrl = (s) => {
  if (typeof s !== "string" || !/^https?:\/\/\S+$/.test(s)) return false;
  try { return ["http:", "https:"].includes(new URL(s).protocol); } catch { return false; }
};
// fields the site reads as lists: a single value without "- " in front would break it
const needList = (f, obj, keys) => { for (const k of keys) if (obj[k] !== undefined && !Array.isArray(obj[k])) err(f, `\`${k}\` must be a list (start each entry with "- ")`); };
const asList = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const unknownKeys = (obj, allowed) => Object.keys(obj).filter((k) => !allowed.includes(k));

function loadDir(rel) {
  const dir = join(ROOT, rel);
  const docs = [];
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".yml")).sort()) {
    const file = `${rel}/${f}`;
    try {
      const parsed = YAML.parseDocument(readFileSync(join(dir, f), "utf8"));
      if (parsed.errors.length) throw parsed.errors[0];
      // " #" inside unquoted text starts a YAML comment and silently cuts the text off
      YAML.visit(parsed, { Scalar(_, node) { if (node.comment) err(file, `text after " #" was dropped as a comment ("#${node.comment.trim()}"): put the whole value in "quotes"`); } });
      const doc = parsed.toJS();
      if (!isObj(doc)) { err(file, "file must contain one entry (id, title, ...)"); continue; }
      if (doc.id !== f.slice(0, -4)) err(file, `file name must match the id (expected ${doc.id}.yml)`);
      docs.push({ ...doc, file });
    } catch (e) { err(file, `YAML syntax error: ${e.message}`); }
  }
  return docs;
}

// ---------- load ----------
const storyFile = "data/story.yml";
let spine = [];
try { spine = asList(YAML.parse(readFileSync(join(ROOT, storyFile), "utf8"))?.chapters); }
catch (e) { err(storyFile, `YAML syntax error: ${e.message}`); }
const missions = loadDir("data/missions");
const items = loadDir("data/unlocks");

// ---------- validate entries ----------
const byId = new Map();
for (const m of missions) {
  const f = m.file;
  if (!m.id || !ID_RE.test(m.id)) err(f, "id must be lowercase-with-dashes");
  else if (byId.has(m.id)) err(f, `duplicate id (also in ${byId.get(m.id).file})`);
  else byId.set(m.id, m);
  if (!m.title) err(f, "missing title");
  if (!TYPES.includes(m.type)) err(f, `type must be one of ${TYPES.join(", ")}`);
  const moved = { where: "start: [{ where: ... }]", when: "conditions: { time: ... }", characters: "conditions: { characters: [...] }", chapter: "requires: [{ chapter: N }] (or data/story.yml for story missions)" };
  for (const k of unknownKeys(m, [...MISSION_KEYS, "file"])) err(f, `unknown field \`${k}\`${moved[k] ? ` (now ${moved[k]})` : ""}`);
  needList(f, m, ["sources", "aka", "objectives", "start", "unlocks"]);
  for (const k of ["aka", "objectives"]) if (Array.isArray(m[k]) && m[k].some((x) => typeof x !== "string")) err(f, `\`${k}\` entries must be text`);
  if (!asList(m.sources).length) err(f, "add at least one source URL");
  for (const s of asList(m.sources)) if (!isUrl(s)) err(f, `source is not a URL: ${s}`);

  for (const s of asList(m.start)) {
    if (!isObj(s)) { err(f, "each `start` entry needs `do:` and/or `where:`"); continue; }
    for (const k of unknownKeys(s, START_KEYS)) err(f, `start: unknown field \`${k}\``);
    if (!s.do && !s.where) err(f, "each `start` entry needs `do:` and/or `where:`");
    if (s.source !== undefined && !isUrl(s.source)) err(f, `start: source is not a URL: ${s.source}`);
  }
  if (m.conditions !== undefined) {
    if (!isObj(m.conditions)) err(f, "`conditions` must be a map (time, characters)");
    else {
      for (const k of unknownKeys(m.conditions, CONDITION_KEYS)) err(f, `conditions: unknown field \`${k}\` (use ${CONDITION_KEYS.join(", ")})`);
      // the site filters and labels by these, so a bare name instead of a list would break it
      const ch = m.conditions.characters;
      if (ch !== undefined && (!Array.isArray(ch) || !ch.length || ch.some(c => !CHARACTERS.includes(c)) || new Set(ch).size !== ch.length))
        err(f, `conditions: characters must be a list of ${CHARACTERS.join(" and/or ")}, e.g. [Lucia]`);
      if (m.conditions.time !== undefined && typeof m.conditions.time !== "string") err(f, "conditions: time must be text");
    }
  }
}
const itemById = new Map();
for (const it of items) {
  const f = it.file;
  if (!it.id || !ID_RE.test(it.id)) { err(f, "id must be lowercase-with-dashes"); continue; }
  if (byId.has(it.id)) err(f, `id is also used by ${byId.get(it.id).file}`);
  itemById.set(it.id, it);
  if (!it.name) err(f, "missing name");
  if (!KINDS.includes(it.kind)) err(f, `kind must be one of ${KINDS.join(", ")}`);
  for (const k of unknownKeys(it, [...UNLOCK_KEYS, "file"])) err(f, `unknown field \`${k}\``);
  needList(f, it, ["sources"]);
  if (!asList(it.sources).length) err(f, "add at least one source URL");
  for (const s of asList(it.sources)) if (!isUrl(s)) err(f, `source is not a URL: ${s}`);
}

// ---------- story spine ----------
const chapterNums = [];
const storyOrder = []; // story mission ids in play order
const chapterOf = new Map();
for (const c of spine) {
  if (!Number.isInteger(c?.chapter)) { err(storyFile, "every chapter needs a whole-number `chapter:`"); continue; }
  if (chapterNums.length && c.chapter <= chapterNums.at(-1)) err(storyFile, `chapter ${c.chapter} is out of order`);
  if (!asList(c.missions).length) err(storyFile, `chapter ${c.chapter} has no missions`);
  chapterNums.push(c.chapter);
  for (const id of asList(c.missions)) {
    const m = byId.get(id);
    if (!m) { err(storyFile, `chapter ${c.chapter}: no mission file for \`${id}\` (add data/missions/${id}.yml)`); continue; }
    if (m.type !== "story") err(storyFile, `\`${id}\` is listed in the story but has type ${m.type}`);
    if (chapterOf.has(id)) { err(storyFile, `\`${id}\` is listed twice`); continue; }
    chapterOf.set(id, c.chapter);
    storyOrder.push(id);
  }
}
for (const m of missions) if (m.type === "story" && !chapterOf.has(m.id)) err(m.file, `story mission isn't listed in ${storyFile}`);
const lastStoryOf = new Map(); // chapter -> its last story mission
for (const id of storyOrder) lastStoryOf.set(chapterOf.get(id), id);

// ---------- requirements -> edges ----------
const edges = [];
const gates = new Map(); // mission id -> event requirements (not part of the graph)
const reqsOf = new Map(); // mission id -> parsed requirements
for (const m of missions) {
  const f = m.file, list = [];
  if (m.requires !== undefined && !Array.isArray(m.requires)) { err(f, "`requires` must be a list"); continue; }
  for (const r of asList(m.requires)) {
    if (!isObj(r)) { err(f, "each requirement needs one of `mission:`, `chapter:` or `event:`"); continue; }
    for (const k of unknownKeys(r, REQUIRE_KEYS)) err(f, `requires: unknown field \`${k}\``);
    const kinds = ["mission", "chapter", "event"].filter((k) => r[k] !== undefined);
    if (kinds.length !== 1) { err(f, "each requirement needs exactly one of `mission:`, `chapter:` or `event:`"); continue; }
    const status = r.status ?? "confirmed";
    if (!STATUSES.includes(status)) err(f, `requires: status must be one of ${STATUSES.join(", ")}`);
    if (status !== "assumed" && !isUrl(r.source)) err(f, `requirement ${JSON.stringify(r[kinds[0]])} needs a \`source:\` URL (or \`status: assumed\` if it's a guess)`);
    if (r.mission !== undefined && !byId.has(r.mission)) { err(f, `requires unknown mission \`${r.mission}\``); continue; }
    if (r.chapter !== undefined && !chapterNums.includes(r.chapter)) { err(f, `requires unknown chapter ${r.chapter}`); continue; }
    // "once chapter N begins" = after the previous chapter's last story mission, so the first chapter can't be used
    if (r.chapter !== undefined && !lastStoryOf.has(chapterNums[chapterNums.indexOf(r.chapter) - 1])) { err(f, `\`chapter: ${r.chapter}\` is the start of the game: require the first story mission instead`); continue; }
    if (r.event !== undefined && (typeof r.event !== "string" || !r.event.trim())) { err(f, "`event:` must describe what has to happen"); continue; }
    list.push({ ...r, status });
  }
  reqsOf.set(m.id, list);
  if (m.type !== "story" && !list.some((r) => r.status !== "disputed" && (r.mission || r.chapter !== undefined)))
    err(f, "side content needs at least one `mission:` or `chapter:` requirement (use `- chapter: N` if it's available from the start of a chapter)");
}

const edgeOf = (r, to) => ({ to, status: r.status, inferred: r.status === "assumed", source: r.source, note: r.note });
for (const m of missions) {
  const list = reqsOf.get(m.id) ?? [];
  // a story mission with no firm mission/chapter requirement (none, or only events and disputed ones) follows the previous one
  if (m.type === "story" && !list.some((r) => r.status !== "disputed" && (r.mission || r.chapter !== undefined))) {
    const i = storyOrder.indexOf(m.id);
    if (i > 0) edges.push({ from: storyOrder[i - 1], to: m.id, status: "assumed", inferred: true, story: true });
  }
  for (const r of list) {
    if (r.mission) edges.push({ from: r.mission, ...edgeOf(r, m.id) });
    else if (r.chapter !== undefined) {
      // "available once chapter N begins" = after the previous chapter's last story mission
      const prev = chapterNums[chapterNums.indexOf(r.chapter) - 1];
      if (prev !== undefined && lastStoryOf.has(prev)) edges.push({ from: lastStoryOf.get(prev), ...edgeOf(r, m.id), chapterStart: r.chapter });
    } else (gates.get(m.id) ?? gates.set(m.id, []).get(m.id)).push({ event: r.event, status: r.status, source: r.source, note: r.note });
  }
}

// side content's chapter = the latest chapter among its (undisputed) requirements
const derived = new Map(), busy = new Set();
const chapterFor = (id) => {
  if (chapterOf.has(id)) return chapterOf.get(id);
  if (derived.has(id)) return derived.get(id);
  if (busy.has(id)) return chapterNums[0] ?? 0;
  busy.add(id);
  let c = chapterNums[0] ?? 0;
  for (const r of reqsOf.get(id) ?? []) {
    if (r.status === "disputed") continue;
    if (r.chapter !== undefined) c = Math.max(c, r.chapter);
    else if (r.mission) c = Math.max(c, chapterFor(r.mission));
  }
  busy.delete(id); derived.set(id, c); return c;
};

// unlocks
const itemEdges = [];
for (const m of missions) for (const u of asList(m.unlocks)) {
  if (!itemById.has(u)) err(m.file, `unlocks unknown item \`${u}\` (add data/unlocks/${u}.yml)`);
  else itemEdges.push({ from: m.id, to: u });
}
for (const it of items) if (!itemEdges.some((e) => e.to === it.id)) err(it.file, "no mission unlocks this item");

// cutoffs: when side content stops being available. One claim, or a list of competing claims;
// the earliest undisputed one is the deadline the site shows.
const cutoffs = [];
const firstStoryOf = new Map(); // chapter -> its first story mission
for (const id of [...storyOrder].reverse()) firstStoryOf.set(chapterOf.get(id), id);
const storyIdx = new Map(storyOrder.map((id, i) => [id, i]));
for (const m of missions) {
  if (m.cutoff === undefined) continue;
  const f = m.file;
  if (m.type === "story") { err(f, "story missions can't have a cutoff (use `missable:` instead)"); continue; }
  const claims = [], nevers = [];
  for (const c of asList(m.cutoff)) {
    if (!isObj(c)) { err(f, "each cutoff needs `mission:`, `chapter:` or `never: true`, plus `source:`"); continue; }
    for (const k of unknownKeys(c, CUTOFF_KEYS)) err(f, `cutoff: unknown field \`${k}\`${k === "id" ? " (now `mission:`)" : ""}`);
    const kinds = ["mission", "chapter", "never"].filter((k) => c[k] !== undefined);
    if (kinds.length !== 1) { err(f, "each cutoff needs exactly one of `mission:`, `chapter:` or `never: true`"); continue; }
    const status = c.status ?? "confirmed";
    if (!STATUSES.includes(status)) err(f, `cutoff: status must be one of ${STATUSES.join(", ")}`);
    if (status !== "assumed" && !isUrl(c.source)) err(f, "cutoff needs a `source:` URL (or `status: assumed` if it's a guess)");
    // `never: true` = a claim that it stays available for the rest of the game (not missable)
    if (c.never !== undefined) {
      if (c.never !== true) err(f, "cutoff `never:` can only be `true` (leave the cutoff out when nobody knows)");
      if (c.at !== undefined) err(f, "`at:` doesn't apply to `never: true`");
      nevers.push({ never: true, status, source: c.source, note: c.note });
      continue;
    }
    const at = c.at ?? "start";
    if (!["start", "finish"].includes(at)) err(f, "cutoff `at` must be start or finish");
    let until;
    if (c.chapter !== undefined) {
      if (!firstStoryOf.has(c.chapter)) { err(f, `cutoff points at unknown chapter ${c.chapter}`); continue; }
      if (c.at !== undefined) err(f, "`at:` doesn't apply to a chapter cutoff (it means: when the chapter begins)");
      until = firstStoryOf.get(c.chapter);
    } else {
      const t = byId.get(c.mission);
      if (!t) { err(f, `cutoff points at unknown mission \`${c.mission}\``); continue; }
      if (t.type !== "story") { err(f, "cutoff must be a story mission"); continue; }
      until = c.mission;
    }
    claims.push({ until, at: c.chapter !== undefined ? "start" : at, ...(c.chapter !== undefined && { chapter: c.chapter }), status, source: c.source, note: c.note });
  }
  const rank = (c) => storyIdx.get(c.until) * 2 + (c.at === "finish" ? 1 : 0);
  const pool = claims.filter((c) => c.status !== "disputed");
  if (!pool.length) {
    // no deadline anyone stands behind: if a "never" claim is undisputed, it's recorded as not missable
    const open = nevers.filter((c) => c.status !== "disputed");
    if (!open.length) { err(f, "at least one cutoff claim must be undisputed"); continue; }
    m.open = { ...open[0], ...(claims.length + nevers.length > 1 && { claims: [...nevers, ...claims.sort((a, b) => rank(a) - rank(b))] }) };
    continue;
  }
  const deadline = pool.reduce((a, b) => (rank(b) < rank(a) ? b : a));
  const all = [...claims].sort((a, b) => rank(a) - rank(b)).concat(nevers); // the safest deadline wins over "never"
  cutoffs.push({ id: m.id, ...deadline, ...(all.length > 1 && { claims: all }) });
}

// cycle check
const out = new Map(); for (const e of edges) (out.get(e.from) ?? out.set(e.from, []).get(e.from)).push(e.to);
const state = new Map();
const visit = (id, path) => {
  if (state.get(id) === 2) return;
  if (state.get(id) === 1) { err("data/missions", `circular requirement: ${[...path, id].join(" -> ")}`); return; }
  state.set(id, 1); for (const n of out.get(id) ?? []) visit(n, [...path, id]); state.set(id, 2);
};
for (const id of byId.keys()) visit(id, []);

// ---------- result ----------
if (errors.length) {
  console.error(`\n✗ ${errors.length} problem(s):\n` + errors.map((e) => "  - " + e).join("\n"));
  process.exit(1);
}
const count = (s) => edges.filter((e) => e.status === s).length;
const side = missions.filter((m) => m.type !== "story").length;
console.log(`✓ ${storyOrder.length} story missions, ${side} side entries, ${items.length} unlocks, ${edges.length} links ` +
  `(${count("confirmed")} confirmed, ${count("assumed")} assumed, ${count("disputed")} disputed)`);

// Short id of the commit being built: GITHUB_SHA on Actions, else git. Null if neither is available.
function commitId() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try { return execFileSync("git", ["rev-parse", "--short=7", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim(); }
  catch { return null; }
}

if (!CHECK_ONLY) {
  const pos = new Map(storyOrder.map((id, i) => [id, i]));
  // per chapter: story missions in play order, then side content by title
  const sorted = [...missions].sort((a, b) => chapterFor(a.id) - chapterFor(b.id)
    || (pos.has(a.id) ? pos.get(a.id) : Infinity) - (pos.has(b.id) ? pos.get(b.id) : Infinity)
    || a.title.localeCompare(b.title));
  const strip = ({ requires, cutoff, ...rest }) => rest;
  const graph = {
    generated: new Date().toISOString(),
    version: JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version,
    commit: commitId(), // the commit this was built from, shown in the footer
    repo: process.env.GITHUB_REPOSITORY || "c14h/gta6-timeline", // set automatically on GitHub Actions
    chapters: spine.filter((c) => Number.isInteger(c?.chapter)).map((c) => ({ chapter: c.chapter, name: c.name ?? "" })),
    missions: sorted.map((m) => ({
      ...strip(m),
      chapter: chapterFor(m.id),
      order: pos.has(m.id) ? pos.get(m.id) + 1 : null,
      ...(gates.has(m.id) && { gates: gates.get(m.id) }),
    })),
    items, edges, itemEdges, cutoffs,
  };
  writeFileSync(join(ROOT, "site/graph.json"), JSON.stringify(graph));
  console.log("→ site/graph.json");
}
