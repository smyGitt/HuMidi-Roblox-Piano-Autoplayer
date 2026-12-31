const MORNING_START_HOUR = 5;
const AFTERNOON_START_HOUR = 12;
const EVENING_START_HOUR = 18;

export function greetingFor(hour: number): string {
  if (hour >= EVENING_START_HOUR) return "Good evening";
  if (hour >= AFTERNOON_START_HOUR) return "Good afternoon";
  if (hour >= MORNING_START_HOUR) return "Good morning";
  return "Good evening";
}
