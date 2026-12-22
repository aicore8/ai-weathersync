# ai-weathersync

Time and weather, the same for every player, set in the admin panel (speed, start hour, freeze, weather list and change interval, blackout). Stands in for `qb-weathersync`. Depends on ai-core (admin panel).

## Decisions

- The server publishes only changes as GlobalState: `ai:clock` (`{ base, at, scale, frozen }`, game minutes at a server time) and `ai:weather` (`{ type, blackout }`). Clients run the clock themselves with a server time offset taken once (`ai-weathersync:now`); no per-minute broadcasts. The game clock runs at the server's speed (`NetworkOverrideClockMillisecondsPerGameMinute` = 60000 / scale) or stands still (`PauseClock`) while frozen, and a 2 s timer sets the exact time with seconds, so the clock never steps back and forth; a pause gives the game its default speed back.
- A panel change re-bases the clock at the current game time, so changing the speed does not jump the hour.
- Dynamic weather steps through the panel's list (one or two steps each change).
- Weather types are the shared contract's `WEATHERS` / `Weather` / `isWeather` (`@aicore8/shared`); never an own list.
- Regions (panel `regions`: centre, radius, own weather list and interval) step on their own server timers, published as GlobalState `ai:rweather:<id>` (lib `RecordObjects` on both sides: an edit restarts only that region's timer and replaces only its client zone); a client inside one (a tall cylinder) shows the smallest region's weather instead of the world's.
- Snow weather (XMAS, SNOW, SNOWLIGHT, BLIZZARD): the white ground pass and tracks (`ForceSnowPass`, panel switch) and the wheel grip lost in xmas snow (`SetVehicleXmasSnowFactor`, panel value, GTA default 0.2). Panel `rainLevel` / `snowLevel` (0-1, -1 = the game's own; kora_weathersync's weatherEffects): `SetRainLevel` in RAIN / THUNDER, `SetSnowLevel` in snow weather, -1 in every other weather so a set level never brings rain into clear weather.
- Panel `keepTime` (default off; WHIP's saved world row): the hour and weather are written to the resource KVP `aiweather:saved` every minute, on stop and at txAdmin shutdown, and read at a server start (a restart of this resource alone already keeps them through GlobalState).
- Blackout, a frozen clock and dynamic weather can be changed at runtime through the exports (admin commands through ai-core's world layer); once set they win over the panel setting until that same switch is edited in the panel or the resource restarts (an edit of another field keeps them).

## Contracts

- GlobalState `ai:clock`, `ai:weather`. Exports (own and `qb-weathersync`, its whole contract): `setWeather`, `setTime`, `setBlackout`, `setTimeFreeze`, `setDynamicWeather`, `nextWeatherStage`, `getWeatherState`, `getTime`, `getBlackoutState`, `getTimeFreezeState`, `getDynamicWeather`; scripts reach them through ai-core (lib `world`). The client pauses only on ai-core's `CORE.clientWorldSyncEvent` (plus `IsWorldSyncPaused` at start); ai-core turns the qb / cd_easytime / vSync pause events of other scripts into it.

## Entry points

- Server: clock and weather `resource/server/world.ts`, exports `server/exports.ts`, panel settings `server/content.ts`, panel schema `server/schema/`. Client: `resource/client/sync.ts`.
