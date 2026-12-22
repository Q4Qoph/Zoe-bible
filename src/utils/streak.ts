import AsyncStorage from "@react-native-async-storage/async-storage";

const STREAK_KEY = "reading_streak";

type SavedStreak = { date: string; count: number };

export type ReadingStreak = { count: number; completedToday: boolean };

let pendingWrite: Promise<unknown> = Promise.resolve();

function localDate(date: Date, offset = 0): string {
  // Use UTC only to format the local calendar date and apply calendar-day offsets.
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate() + offset))
    .toISOString()
    .slice(0, 10);
}

function isValidStreak(value: SavedStreak | null): value is SavedStreak {
  if (!value || !Number.isSafeInteger(value.count) || value.count < 1) return false;
  if (typeof value.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.date)) return false;
  const date = new Date(value.date);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value.date;
}

async function readStreak(): Promise<SavedStreak | null> {
  const raw = await AsyncStorage.getItem(STREAK_KEY);
  if (raw) {
    try {
      const saved = JSON.parse(raw) as SavedStreak | null;
      if (isValidStreak(saved)) return saved;
    } catch {
      // Fall back to any usable legacy data.
    }
  }

  const entries = await AsyncStorage.multiGet(["streak_last_date", "streak_count"]);
  const legacy = { date: entries[0][1] ?? "", count: Number(entries[1][1]) };
  // Legacy dates have no time of day. Keep their recorded calendar date.
  if (!isValidStreak(legacy)) return null;
  await AsyncStorage.setItem(STREAK_KEY, JSON.stringify(legacy));
  return legacy;
}

function queueStreakOperation<T>(operation: () => Promise<T>): Promise<T> {
  const result = pendingWrite.then(operation);
  pendingWrite = result.catch(() => {});
  return result;
}

export function updateStreak(now = new Date()): Promise<number> {
  return queueStreakOperation(async () => {
    const previous = await readStreak();
    const today = localDate(now);
    if (previous?.date === today) return previous.count;

    const count = previous?.date === localDate(now, -1) ? previous.count + 1 : 1;
    await AsyncStorage.setItem(STREAK_KEY, JSON.stringify({ date: today, count }));
    return count;
  });
}

export function getStreak(now = new Date()): Promise<ReadingStreak> {
  return queueStreakOperation(async () => {
    const saved = await readStreak();
    if (!saved) return { count: 0, completedToday: false };

    const completedToday = saved.date === localDate(now);
    const isCurrent = completedToday || saved.date === localDate(now, -1);
    return { count: isCurrent ? saved.count : 0, completedToday };
  });
}
