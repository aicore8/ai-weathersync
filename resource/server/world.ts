import { isRecord } from "@aicore8/lib/shared";
import {
  every,
  GlobalKey,
  type Job,
  onClientCallback,
} from "@aicore8/lib/server";
import { EVENTS, KEYS, minutesAt, toClock, type Clock } from "common/world";
import { isWeather, type Weather } from "@aicore8/shared";
import { content, panel } from "./content";
import { startRegionWeather } from "./regions";

const SAVE_KVP = "aiweather:saved";

const clockState = new GlobalKey(KEYS.clock, (v) => toClock(v) ?? undefined);
const weatherState = new GlobalKey(KEYS.weather, (v) =>
  isRecord(v) ? v : undefined,
);

/** The world's clock and weather: published as GlobalState only when they change (clients run the clock themselves). */
class World {
  clock: Clock = {
    base: content.settings.startHour * 60,
    at: Date.now(),
    scale: content.settings.timeScale,
    frozen: content.settings.freezeTime,
  };
  weather: Weather = content.settings.weathers[0] ?? "CLEAR";
  /** Runtime overrides from the exports (admin commands); null = the panel's setting, also after a panel edit of that switch. */
  blackout: boolean | null = null;
  frozen: boolean | null = null;
  dynamic: boolean | null = null;
  private timer: Job | null = null;

  publish(): void {
    clockState.set(this.clock);
    weatherState.set({
      type: this.weather,
      blackout: this.blackout ?? content.settings.blackout,
    });
  }

  /** Re-bases the clock at the current game time with new speed / freeze. */
  setClock(minutes: number | null): void {
    const now = Date.now();
    const base = minutes ?? minutesAt(this.clock, now);
    this.clock = {
      base,
      at: now,
      scale: content.settings.timeScale,
      frozen: this.frozen ?? content.settings.freezeTime,
    };
    this.publish();
  }

  setWeather(weather: Weather): void {
    this.weather = weather;
    this.publish();
  }

  /** Dynamic weather: the next one from the list, a step at a time (rain clears before sun). */
  schedule(): void {
    this.timer?.stop();
    this.timer = null;
    if (!(this.dynamic ?? content.settings.dynamic)) return;
    this.timer = every(
      content.settings.changeMinutes * 60_000,
      () => {
        const list = content.settings.weathers;
        const index = list.indexOf(this.weather);
        const next =
          list[(index + 1 + Math.floor(Math.random() * 2)) % list.length] ??
          this.weather;
        this.setWeather(next);
      },
      { name: "weather" },
    );
  }
}

export const world = new World();
const restored = clockState.get();
if (restored) {
  // A restart of this resource alone: the hour and the weather go on, what the commands had set ends.
  const weather = weatherState.get()?.type;
  if (isWeather(weather) && content.settings.weathers.includes(weather))
    world.weather = weather;
  world.clock = restored;
  world.setClock(null);
} else {
  if (content.settings.keepTime) restoreSaved();
  world.publish();
}
world.schedule();
startRegionWeather(panel);
let applied = content.settings;
panel.onChange("settings", () => {
  const next = content.settings;
  // The last one to set a switch wins: a panel edit of it ends the command's override, an edit elsewhere keeps it.
  if (next.blackout !== applied.blackout) world.blackout = null;
  if (next.freezeTime !== applied.freezeTime) world.frozen = null;
  if (next.dynamic !== applied.dynamic) world.dynamic = null;
  applied = next;
  world.setClock(null);
  if (!next.weathers.includes(world.weather))
    world.setWeather(next.weathers[0] ?? "CLEAR");
  world.schedule();
});

/**
 * The hour and weather kept across a server restart (panel `keepTime`): a resource KVP written every minute, on
 * stop and at txAdmin's shutdown; GlobalState already carries them across a restart of this resource alone. From
 * WHIP's `server/time.lua` world row (LGPL-3.0), in a KVP instead of a table.
 */
function restoreSaved(): void {
  try {
    const saved = JSON.parse(GetResourceKvpString(SAVE_KVP) || "null") as {
      minutes?: unknown;
      weather?: unknown;
    } | null;
    if (typeof saved?.minutes === "number" && Number.isFinite(saved.minutes))
      world.clock = { ...world.clock, base: saved.minutes, at: Date.now() };
    if (
      typeof saved?.weather === "string" &&
      isWeather(saved.weather) &&
      content.settings.weathers.includes(saved.weather)
    )
      world.weather = saved.weather;
  } catch {
    // Nothing readable: the panel's start hour.
  }
}

function save(): void {
  if (!content.settings.keepTime) return;
  SetResourceKvp(
    SAVE_KVP,
    JSON.stringify({
      minutes: minutesAt(world.clock, Date.now()) % 1440,
      weather: world.weather,
    }),
  );
}
every(60_000, save, { name: "save time" });
on("onResourceStop", (resource: string) => {
  if (resource === GetCurrentResourceName()) save();
});
on("txAdmin:events:serverShuttingDown", save);

onClientCallback(EVENTS.now, () => Date.now(), {
  rate: { count: 2, windowMs: 10_000 },
});
