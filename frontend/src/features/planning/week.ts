const dayLabels = new Intl.DateTimeFormat("de-DE", { weekday: "long" });
const shortDayLabels = new Intl.DateTimeFormat("de-DE", { weekday: "short" });
const shortDateLabels = new Intl.DateTimeFormat("de-DE", {
  day: "numeric",
  month: "short",
});

export function formatDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateInput(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function mondayOf(date: Date): Date {
  const monday = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    12,
  );
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

export function weekDates(weekStart: string): Date[] {
  const monday = parseDateInput(weekStart);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setDate(day.getDate() + index);
    return day;
  });
}

export function shiftWeek(weekStart: string, weeks: number): string {
  const next = parseDateInput(weekStart);
  next.setDate(next.getDate() + weeks * 7);
  return formatDateInput(next);
}

export function formatDayName(date: Date): string {
  return dayLabels.format(date);
}

export function formatShortDayName(date: Date): string {
  return shortDayLabels.format(date);
}

export function formatShortDate(date: Date): string {
  return shortDateLabels.format(date);
}

export function formatWeekRange(weekStart: string): string {
  const [start, , , , , , end] = weekDates(weekStart);
  return `${shortDateLabels.format(start)} – ${shortDateLabels.format(end)} ${end.getFullYear()}`;
}
