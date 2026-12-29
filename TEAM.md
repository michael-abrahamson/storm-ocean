# Agent team

The main session is the **lead**. It is the only one that speaks to Michael, asks questions, and marks a phase as finished. It gives work to agents, checks the results itself, and joins them together.

## Roles

| Agent | Does | Owns these files | Used in |
|---|---|---|---|
| Lead and art director | Choices, design board, `design-lock.md`, joining the work | `BRIEF.md`, `TEAM.md`, `design/`, `src/main.ts`, `src/settings/` | Always |
| Researcher | Photos, video stills, facts, licences, free assets | `research/`, `credits.md` | Phase 1, then when needed |
| Storyboard artist | Maps, storyboards, mood and loading screen pictures | `design/boards/` | Phase 1 |
| Ocean | Waves, water surface, foam | `src/ocean/` | Phases 1, 3, 4, 7 |
| Weather and light | Clouds, moon, rain, mist, beams, final image | `src/sky/`, `src/light/` | Phases 1, 8, 9, 11 |
| Boat and physics | Floating, engine, steering, slams, water on deck | `src/boat/`, `src/physics/` | Phases 6, 7 |
| Model maker | Blender work: trawler, cliff, lighthouse, birds, detail levels, textures | `blender/`, `public/models/`, `public/textures/` | Phases 1, 5, 8, 9 |
| Sound | Recordings, live-made sound, mix | `src/sound/`, `public/sound/` | Phases 1, 10 |
| Tools | Loading screen, performance view, tuning panel | `src/tools/`, `src/loading/` | Phases 1, 2, 12 |
| Critic | Compares pictures and sound with the references. Never sees the code or the maker's reasons | `reviews/` | End of every phase |
| Speed | Measures and optimises | Works in the owner's files, one at a time, when that owner is idle | Phases 1, 12 |

## Rules

- **Use only who is needed.** Run two to four agents at once, never the whole team. A small job is done by the lead.
- **One owner per file.** Two agents never edit the same file. If an agent needs a change elsewhere, it asks the lead.
- **Agree the joins first.** Before agents build at the same time, the lead writes down what they share: units, axes, weather state, wave height lookup, settings names and events such as "bow slam".
- **One at a time on the graphics card.** Only one agent measures speed or renders in Blender at any moment, or the numbers are wrong and the 6 GB of memory runs out.
- **One at a time in the browser** for the same reason.
- **Every brief to an agent says:** the goal, the files it owns, the choices already made, the reference pictures, the test it must pass, and what not to touch.
- **Agents report facts:** what was made, what was tested, what failed, what is a guess. The lead opens the pictures and checks before telling Michael that something works.
- **The critic lists the three worst differences** from the references. Three rounds at most, then the lead shows Michael the options.
- **No agent downloads, publishes, signs in or installs anything** unless Michael has agreed to that item.
- **Keep notes.** `design-lock.md` holds decisions and `STATUS.md` holds what is done, what is next and known faults, so any new session can carry on.
