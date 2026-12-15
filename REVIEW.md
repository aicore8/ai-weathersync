# Review instructions

ai-core is a FiveM server framework: `ai-*` resources in TypeScript on `@aicore8/lib`, React NUI, MySQL, run with strict security convars (`security.cfg`) for up to 2048 players. Each `ai-*` resource and `packages` is its own repository inside the `aicore-server` checkout; the full rules are in that server repository's `CLAUDE.md` and `.claude/rules/*.md`. The lines below are the ones a review must always apply.

## What Important means here

- Important: a player-visible break, a client gaining money, items, vehicles or permissions it should not, one player's data reaching other players, a resource error or crash, or a broken rule from "Always check".
- Everything else is a Nit at most. Report at most five Nits per review.
- A behaviour claim needs a `file:line` in the source, not an inference from a name.

## Always check

- Client input reaches the server only through the lib gate: `onClientEvent` / `onClientCallback` with an `args` parser (type, range, length) and guards. A bare `onNet` for client events, or a handler that reads unchecked client data, is Important. Ownership, job, item and distance (server-side `GetEntityCoords(GetPlayerPed(src))`) are checked on the server before money, items, vehicles or permissions change; an awaiting handler that moves money or items has `lock`.
- Money, item transfers, purchases and ownership change with one conditional SQL statement (`... WHERE balance >= ?`, then `affectedRows === 1`), not read-modify-write. SQL uses `?` parameters, never string building with player input.
- Server to client sync is one snapshot, then only changed fields, only to who needs them. Important when broken: a "changed, refetch" event, polling, per-player data sent to `-1`, a whole object resent for one field, constant data resent on a timer, an action response that carries the whole screen instead of `{ ok }`, a countdown driven by the server instead of the client clock.
- State bags only through the lib (`EntityState`, `PlayerState`, `GlobalKey`, `GlobalGroup`): a raw `Entity(e).state`, `Player(p).state`, `GlobalState`, `LocalPlayer.state` or `AddStateBagChangeHandler` in a script, or a client writing any state bag.
- Entities that other players see are created on the server; `NetworkRequestControlOfEntity` is not used. Never loosen a convar in `security.cfg`.
- Ticks: a `setTick` or interval that runs while idle; allocations (`.map`, `.filter`, object literals, closures) inside per-frame code.
- Cleanup: Maps or Sets keyed by player with no removal at `playerDropped`; entities or intervals with no removal at `onResourceStop`.
- Player-facing text is a lang key (`Locale("KEY", ...)` with `{0}` placeholders), never a literal in code, and the key exists in `locales/en.json`.
- Logs go through `aiLog`; a resource never posts to a Discord webhook or log service itself.
- NUI runs on Chromium 144: `alert`, `confirm`, mutation events and `document.execCommand('copy')` are broken there. Player text rendered as HTML (`dangerouslySetInnerHTML`) is a security finding.
- Fixes go into the code path that owns the behaviour. Report as Important a fix that only hides the symptom: a new tick, timer, retry loop or delay sized to win a race, a one-shot flag or second handler that undoes the first, a guard or `try` that hides why a value is wrong. Name the function that owns the real fix.

## Do not report

- Missing anti-cheat features (explosion, particle or weapon damage guards, ban heuristics): ai-core does not build them. Server-side validation inside normal script logic is still checked.
- `sv_entityLockdown relaxed`: an owner decision for ambient peds and traffic.
- In `packages/lib` and the `ai-core` resource, the raw `onNet`, state bag and webhook calls that implement the lib gate, the state classes and `aiLog`. Report them only where that implementation itself lets unchecked data through.
- Timing windows no player flow or client can trigger, and missing retry loops or second validation layers for them.
- Wording in `locales/*.json` files. Only a missing key or a changed placeholder is a finding.
- Build output and lockfiles: `dist/`, `node_modules/`, `bun.lock`.
- Style, naming and comments.
