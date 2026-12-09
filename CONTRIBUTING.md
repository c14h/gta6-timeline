# Contributing

Thanks for helping map GTA 6! Most of the tree is still **assumed**: the
data says "this mission follows the one before it in the story list". The best way to help is to
replace those guesses with **confirmed** links backed by a source.

## The quickest way (no coding)

1. On the site, tap a mission and press **✎ Suggest an edit**.
2. GitHub opens that mission's file in its editor. If you're not a maintainer it forks the repo for you.
3. Make your change, then press **Propose changes** → **Create pull request**.
4. An automatic check runs on your PR. If it finds a problem it tells you the file and line.

If you'd rather not touch the files, press **Report a mistake** instead. That opens an issue with a short form.

## How the data works

```
data/story.yml            the story: chapters and their story missions, in play order
data/missions/<id>.yml    one file per mission, side mission, stranger, task, activity or encounter
data/unlocks/<id>.yml     one file per unlock (tool, app, vehicle, outfit, trophy...)
```

Every entry has its own file, named after its id, so a correction touches one file. Chapters aren't
folders: a story mission's chapter comes from `data/story.yml`, and a side entry's chapter comes from
its `requires`. Moving something to another chapter means editing a field, not moving a file.

```yaml
# data/missions/kirk-search-for-the-skunk-ape.yml
id: kirk-search-for-the-skunk-ape   # lowercase-with-dashes, same as the file name, never changes
title: Search for the Skunk Ape     # in-game title
aka: [Skunkapeology 101]            # optional: other names people search for
type: stranger                      # story | side | stranger | task | activity | encounter
giver: Kirk                         # optional
objectives: [...]                   # optional: the first map/diary objective (story missions)

requires:                           # gates: what has to be true before it exists
  - chapter: 1                      # available once Chapter 1 begins
    source: https://...
  - mission: some-mission-id        # another mission has to be done first
    source: https://...
    note: optional extra detail
  - event: See the Skunk Ape once in the Grassrivers   # something that isn't a mission
    status: disputed                # confirmed (default) | assumed | disputed
    source: https://...
    note: Only one guide says this.

start:                              # how you actually begin it: "go here, do that"
  - do: Read Kirk's flyer, then call him
    where: [Skeeter's bar, Hamlet]  # one place or a list
    source: https://...             # optional, but helps

conditions:                         # optional restrictions while playing it
  time: Night
  characters: [Lucia]

unlocks: [mister-mangrove-laird-350]   # ids of files in data/unlocks/
cutoff:                             # side content only: when it stops being available
  mission: tourist-trap             # or `chapter: 4` (= when Chapter 4 begins)
  at: start                         # start | finish (mission cutoffs only)
  source: https://...
missable: "Only before ..."         # optional free text (story missions)
notes: optional free text
sources: [https://...]              # at least one
```

**Requirements (`requires`)**

- Each one is exactly one of `mission:`, `chapter:` or `event:`, and needs a `source:` URL.
- `status:` says how sure we are:
  - `confirmed` is the default: a source backs it. Drawn as a solid line.
  - `assumed` means a reasonable guess with no source yet. Drawn dashed, so it's easy to find and confirm.
  - `disputed` means guides disagree. Drawn dotted. Put the disagreement in `note:`.
- **Story missions** usually leave `requires` out and are assumed to follow the previous mission in
  `data/story.yml` (drawn dashed). Fill it in only when you have a source for what actually opens it.
- **Side content** needs at least one `mission:` or `chapter:` requirement. Use `- chapter: N` when it's
  available as soon as a chapter begins and no specific mission is known. That's drawn from the end of
  the previous chapter, not from the chapter's first mission.
- `event:` requirements (a sighting, a phone call, a stat level) are shown on the mission's page but
  aren't part of the tree.
- When guides disagree, keep the earliest claim as the requirement and add the other as `disputed`,
  or describe it in `note:`.

**Quoting text.** In YAML, a space followed by `#` starts a comment, so `note: mission #45 of 109` loses
everything after `#`. Put such text in quotes: `note: "mission #45 of 109"`. The check flags it if you forget.

**Starting it (`start`)** is for directions, not prerequisites: where the flyer is, who to call, which
road the encounter happens on. Several entries are fine. Put the most reliable route first.

**Cutoffs.** Use `cutoff` when side content disappears as the story moves on. Those entries appear on
the site's **⏳ Before it's gone** page. A cutoff names a story mission (`mission:` + `at: start|finish`)
or a chapter (`chapter: N`, meaning when that chapter begins), plus `source:`. Like requirements, it
can have `status: assumed` or `status: disputed`.

When guides disagree about the deadline, list each claim:

```yaml
cutoff:
  - mission: tyrone
    at: start
    status: assumed          # e.g. our estimate from a guide's "46% story progress"
    source: https://...
    note: How the estimate was made.
  - chapter: 4
    source: https://...
    note: Two guides say "before Chapter 4".
```

The site shows the earliest undisputed claim as the deadline (the safe one), marks it "guides differ",
and lists every claim on the mission's page.

When a guide says something **stays available** for the rest of the game, record that as a claim too, so
the site can show "not missable" instead of "no known deadline":

```yaml
cutoff:
  never: true
  source: https://...
  note: What the guide says.
```

A `never: true` claim can sit in a list next to deadline claims. Any undisputed deadline still wins,
because it's the safer advice. If nobody has said either way, leave `cutoff` out: the site then shows
"no known deadline". That includes an encounter that's only *seen* in one chapter and might still
happen later; say so in `notes`.

**Story order.** To add or reorder story missions, edit `data/story.yml` and add a file for each new
mission with `type: story`.

**Unlocks** each get a file in `data/unlocks/` (`id`, `name`, `kind`, optional `notes` and `missable`,
`sources`). At least one mission has to list the unlock under `unlocks:`.

## Spoilers

Mission titles are spoilers, and so are some of the unlocks. Keep spoilers out of PR titles and issue titles where you can. The site blurs
anything past the chapter a visitor says they're up to.

## Running it locally

```bash
npm install
npm run check   # validate the data (same check as on pull requests)
npm run dev     # build and serve the site at http://localhost:3000
```

## What's wanted most

- Confirmed `requires` links, especially where missions open in parallel (e.g. *Credit Check* and
  *Clonin' Keys, Makin' GS* both open after *Crosstown Traffic*)
- **Chapter 5**, which isn't in the data yet
- Side content for Chapters 2–4 (Chapter 1 is done, and the first Chapter 2 entry is Kirk's finale)
- Side missions, stranger missions and activities, with the mission that unlocks them
- Unlocks: shops, properties, phone apps, vehicles and abilities
- Missable content and choice points
