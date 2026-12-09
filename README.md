# GTA 6 Timeline

A community-maintained **dependency tree** of Grand Theft Auto VI missions, side jobs and unlocks.
Guide sites list missions in order. This project records *what leads to what*, so you can ask
"how do I get the Key Cloner?" and see the exact chain of missions.

**→ Live site:** https://c14h.github.io/gta6-timeline/

## What's in it

| | |
|---|---|
| Missions | Prologue to Chapter 4 story missions (Chapter 5 still to do) |
| Side content | Chapter 1: Strangers & Freaks, side jobs, time-limited tasks and activities, random encounters, with their cutoffs |
| Links | A few confirmed with sources. The rest are assumed from story order and need confirming |
| Unlocks | Key Cloner, Dye Pack Jammer, Scooter Bros app and other apps and tools, plus missable outfits, weapons, trophies and vehicles |

The seed data comes from launch-week guide lists (Bloxodes, GTABase, PowerPyx, PC Gamer), and each
entry links its sources. Guide sites don't agree on the total mission count (91 to 122 depending on
whether short story tasks are counted), so expect corrections.

## How it works

```
data/story.yml           the story spine: chapters and story missions in play order
data/missions/<id>.yml   one file per mission, side job or encounter: requirements, how to start it, cutoffs
data/unlocks/<id>.yml    one file per tool, app, feature, vehicle or trophy that missions unlock
scripts/build.mjs        validates the data and builds site/graph.json
site/index.html       static site: search, path finder, full tree, spoiler limit
.github/workflows/    validate.yml checks every PR; pages.yml publishes main to GitHub Pages
```

Anyone can contribute through a pull request. Each entry is its own small file, and the site's
**✎ Suggest an edit** button opens it in GitHub's web editor, so contributors don't need git. See
[CONTRIBUTING.md](CONTRIBUTING.md).

## Setting up the repo (maintainer)

1. Push this folder to a new GitHub repository.
2. **Settings → Pages → Source: GitHub Actions.**
3. **Settings → Branches:** protect `main` and require the *Validate data* check plus one review.
   This gives you the pull-request flow.
4. Optional: turn on Discussions for questions and spoiler-tagged chat.

The repo name is detected automatically during the build, so the edit and report links on the site
point at your repository.

---

Fan project, not affiliated with or endorsed by Rockstar Games or Take-Two Interactive.
Mission names are used for identification. No game assets are included.
