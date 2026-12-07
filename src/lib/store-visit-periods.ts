const SAO_PAULO_TIME_ZONE = "America/Sao_Paulo";

const saoPauloFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: SAO_PAULO_TIME_ZONE,
  calendar: "iso8601",
  numberingSystem: "latn",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

type CalendarDate = { year: number; month: number; day: number };
type ZonedDateTime = CalendarDate & { hour: number; minute: number; second: number };

function getZonedParts(instant: Date): ZonedDateTime {
  const values: Record<string, number> = Object.fromEntries(
    saoPauloFormatter
      .formatToParts(instant)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)]),
  );

  return {
    year: values["year"] ?? 0,
    month: values["month"] ?? 0,
    day: values["day"] ?? 0,
    hour: values["hour"] ?? 0,
    minute: values["minute"] ?? 0,
    second: values["second"] ?? 0,
  };
}

function addCalendarDays(date: CalendarDate, days: number): CalendarDate {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function startOfZonedDayUtc(date: CalendarDate): string {
  const targetAsUtc = Date.UTC(date.year, date.month - 1, date.day);
  let estimate = targetAsUtc;

  // Convert the São Paulo wall-clock midnight to a UTC instant without relying
  // on the device's local timezone. The correction loop also handles offset changes.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const local = getZonedParts(new Date(estimate));
    const observedAsUtc = Date.UTC(
      local.year,
      local.month - 1,
      local.day,
      local.hour,
      local.minute,
      local.second,
    );
    const correction = targetAsUtc - observedAsUtc;
    estimate += correction;
    if (correction === 0) break;
  }

  return new Date(estimate).toISOString();
}

/** Period boundaries use calendar dates in Brazil and a Monday week start. */
export function getStoreVisitPeriodStarts(now = new Date()) {
  const localDate = getZonedParts(now);
  const weekday = new Date(
    Date.UTC(localDate.year, localDate.month - 1, localDate.day),
  ).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;

  return {
    today: startOfZonedDayUtc(localDate),
    week: startOfZonedDayUtc(addCalendarDays(localDate, -daysSinceMonday)),
    month: startOfZonedDayUtc({ year: localDate.year, month: localDate.month, day: 1 }),
    year: startOfZonedDayUtc({ year: localDate.year, month: 1, day: 1 }),
  };
}
