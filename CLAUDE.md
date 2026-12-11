# GTA 6 Timeline

A community-maintained dependency graph of GTA 6 missions: what unlocks what and what disappears when.
It's a static site on GitHub Pages, and contributions come in as pull requests against YAML data files.

## Commands

```bash
npm install
npm run check   # validate data (what CI runs on PRs)
npm run build   # validate + write site/graph.json
npm run dev     # build + serve site/ locally
```

## Layout

- `data/story.yml`: the story spine. Chapters (number + name) and their story mission ids in play order.
  This is the only place story order lives.
- `data/missions/<id>.yml`: one file per entry of any type (story/side/stranger/task/activity/encounter).
  The file name must equal the id. There are no chapter folders or chapter fields: story chapters come from
  `story.yml`, and a side entry's chapter is derived from its requirements (the latest undisputed one).
- `data/unlocks/<id>.yml`: one file per tool, app, feature, outfit, weapon, vehicle or trophy.
- `scripts/build.mjs`: the validator and compiler. It's the source of truth for the schema
  (`MISSION_KEYS`, `REQUIRE_KEYS`, `START_KEYS`, `CONDITION_KEYS`, `TYPES`, `KINDS`, `STATUSES`).
- `site/index.html`: a single-file vanilla JS app with no build step. It loads `graph.json`, or `window.GRAPH` when inlined.
- `.github/workflows/`: `validate.yml` runs on PRs and `pages.yml` deploys `site/` on pushes to main.

## Data rules

- `requires` = gates, a list where each item is exactly one of `mission: <id>`, `chapter: N` or `event: <text>`,
  plus `status` (confirmed by default, or assumed/disputed), `source` (a URL, needed unless assumed) and `note`.
- A story mission without an undisputed `mission:` or `chapter:` requirement (none, or only `event:` and disputed ones)
  is assumed to follow the previous one in `story.yml` (dashed "assumed" link).
- Side content needs at least one undisputed `mission:` or `chapter:` requirement. `chapter: N` means
  "once Chapter N begins". It compiles to an edge from the previous chapter's last story mission
  (`chapterStart: N`), and the tree shows the entry at the top of chapter N.
- `event:` requirements aren't graph edges. They compile to `gates` on the mission and show in the detail panel.
- `start: [{do, where, source, note}]` = how to begin it ("go here, do that"). It's directions, not dependencies.
  `conditions: {time, characters}` = restrictions while playing.
- `cutoff` on side content = when it stops being available. Either one claim or a list of competing claims,
  each `{mission, at: start|finish}` or `{chapter: N}` (= when chapter N begins), plus `status`, `source` and `note`.
  The build picks the earliest undisputed claim as the deadline (`graph.cutoffs[].until/at`) and keeps all of them in `claims`.
  A claim can also be `{never: true}` (stays available, i.e. not missable). With no undisputed deadline, it compiles to
  `mission.open` and the detail panel says "not missable". Side content with no cutoff shows "no known deadline".
- Quote any YAML text containing " #", or it's cut off as a comment. The validator rejects inline comments on values.
- Ids are lowercase-with-dashes and must stay stable, because the site's URLs use them (`#mission/<id>`, `#unlock/<id>`).
- Every entry needs `sources`. Where guides disagree, keep the earliest/safest claim and add the other as
  `status: disputed` or in `note`.
- Mission names are spoilers, so keep them out of commit and PR titles where practical.

## Site notes

- Views are hash-routed: `#mission/<id>`, `#unlock/<id>`, `#all`, `#missables`. No hash = the landing page
  (`showHome`, `body.is-home`): straight into the Prologue + Chapter 1 tree, with a button to Chapter 2 and later
  (or a hidden-content note when "Your progress" is Chapter 1 or earlier).
- Tree layout: story missions form a spine on the left, layered by longest path. Runs of three or more plain
  assumed story missions are folded. Story missions in the same layer (none needs the others) sit in one dashed
  "Any order" block, and lines between rows go to and from the block, one per pair. A side line leaving a card in the block
  gets a dot on that card's edge (`.outdot`, an element: the block is opaque and covers the svg). Each side entry is placed in a branch lane next to the requirement
  that comes latest in the story (see `anchorOf`; between two side requirements at the same point, the deeper one). In tree views each chapter's side column opens with an "Optional missions" header (`.opthead`); its Hide button
  hides all side content in every chapter (`hideOpt`, `hideOptional` in localStorage), leaving one `.optpill` with the
  count per chapter. Path views keep the plain "Available once Chapter N begins" label and never hide.
  Chapter-start entries sit beside the chapter's first story row (a `.starts` group at the top of its right-hand
  column), with lines forking off the timeline just below the chapter heading; that row's own entries branch off below its
  story mission. A view without that row (a path view) gives them a row of their own.
  An entry whose requirements are all cards of the same list gets a merge block (`.br.merge`): those cards in a column,
  the entry in a column to their right, with a line from each. On narrow screens only that block scrolls sideways
  (the next column peeks in, with a fade); lines inside it live in its own `svg.medges`.
  A line of two or more linked side entries straight off the timeline (a card with nested entries, or a merge block)
  shows folded as one `.gcell` named after their shared giver (else the entries that open it; `data-members` lists them), with "+" to open and
  a "−" on its first card to fold it again (`openGroups`, until reload). Path views never fold lines. Story cards have a
  more solid fill than side cards (`.node.story`), and side-entry lines are drawn fainter than the story spine.
  Chapter headings are buttons that fold the chapter to one card with its counts (`foldedChapters` in localStorage;
  not in path views). Path views fold on their own (`pathOpen`, reset per target): each earlier chapter with two or
  more missions in view is one card, and the chapter of the story mission the target is or hangs off folds the rows
  before the mission just ahead of it (a side target keeps only the mission it hangs off; for a chapter-start entry
  that's the previous chapter's last mission) when that's two or more missions; a tap or the heading opens them.
- Edge styles: confirmed = solid teal, assumed = dashed, disputed = dotted pink.
- Card clicks in every view go through one listener on `#tree` (`data-id`, `data-item`, `data-peek`); `render()` wires
  only the fold buttons. Settings go through `store` (it falls back to memory where localStorage throws).
- A sticky top bar on every page (on screens up to 720px it slides away while scrolling down and returns on scroll up): the logo (home link) and a small search that widens in use, then "Your progress"
  (chapter `#spoil` + optional last story mission played `#spoilm`), the "Time sensitive" switch (`#ts`), which toggles
  the `#missables` view, and the character dropdown (`#who`: Jason & Lucia, Jason or Lucia, stored as `who`): picking one hides
  side content only the other character can do (`offChar`) from the tree and Time sensitive, never story missions. The Full tree switch (`#fulltree`, toggles the `#all` view; changing "Your progress" by hand to Chapter 1 or
  earlier leaves it for the home tree, later chapters keep it on, and a script's change event (`isTrusted` false, e.g. the tracker) never leaves it; no element may have an id equal to a view name, or the browser scrolls to it) and the Legend popup sit at the top right of the content, below the bar.
  The "Your progress" choice lives only in the bar (no second copy on the landing page).
- "Your progress" (stored in localStorage; new visitors get Chapter 1, mission #4) is one global setting.
  `hidden()` = a later chapter: left out of every view, and `hiddenNote` says how much. `blurred()` = in the chosen
  chapter but past the chosen mission (a side entry counts from the story mission that last gates it, `anchorOf`):
  shown, with the name replaced and blurred. `masked()` = either, so its name is never shown (story missions keep
  their number). Tapping a blurred card asks first, then reveals it (`revealed`, until reload). Paths to targets
  in later chapters show a "further into the story" message with a button to raise the setting.
- With blurred missions, the tree ends with "Unblur the rest of Chapter N", a temporary peek (`peek`) that doesn't
  change the saved setting.
- Time sensitive follows the setting too: deadlines at or before your progress (`progressPos()`) fold into an
  "Already gone at your progress" section at the end.
- First visit (no `seenSpoilerNote` in localStorage): a spoiler notice over a blurred page explains "Your progress".
  "Set my progress" closes it and highlights the controls; "Start there" just closes it.
- Path views follow only undisputed links (`ancestors`), so a disputed link can't pull in later chapters. Notes under a
  masked requirement or deadline are left out, and unlocks from masked missions are masked too (`itemMasked`).
- Path views (`#mission/…`, `#unlock/…`) show "✕ Clear selection" at the top left of the content. It goes back to the
  view they were opened from (`backHash`: the tree, full tree or missables). Clearing the search box does the same.
- Contributing goes through one dialog (`openContribute`): "Report a mistake" (the correction issue form, pre-filled
  via `template=…&mission=…`) and "Edit it yourself" (GitHub's web editor for the entry's file). It always says a free
  GitHub account is needed and the username is public. The drawer's "Suggest edit" offers both; the sticky bar at the
  bottom opens one each.
- A mission drawer starts with where it sits (`whereHTML`): story missions show their number with ← → buttons, side
  entries in a strand (joined by undisputed side-to-side links, `strandOf`) also list its steps.
- Below that, each drawer section is a full-width band with a title bar (`sec()`), in four font sizes (24/15/13/12).
  A claim's status shows as one mark (`statusTag`: a book icon for confirmed, ? disputed, ~ assumed; not ✓, which reads as done) that links to its source; the Legend lists the three.
  "Leads to" lists the next story mission(s), "Opens up" the side content it opens. Empty sections are left out; short facts (giver, objective, missable) share one "Details" band.
  "Requires" also lists restrictions while playing: "<Character> only" when just one can do it (both is normal and
  isn't mentioned), and the time of day.
- The drawer is a dialog: `openDrawer()` moves focus to its ✕ and makes the bar, `main` and the bottom bar `inert`;
  `close()` undoes that and returns focus to the opener. Open it through `openDrawer()`, never by adding `.open`.
- The "Your progress" mission picker names missions only up to the chosen one plus 3; later ones read "Later mission".
- The detail drawer dims the page behind it slightly, and clicking the dimmed part closes it like ✕. The `.scrim`
  must stay directly after `#drawer`, because CSS shows it with `.drawer.open + .scrim`.
- Don't use `alert`/`confirm`, because the page is also published inside a sandboxed iframe.

## Working notes

Maintainers keep working docs in `Project/` (gitignored, local only). If it exists, read `Project/TASKS.md` for
status before changing content. If it doesn't, you're in a clone without it: stick to what README.md and
CONTRIBUTING.md cover, and track work in GitHub issues.
