export interface DateGroup<T> {
  key: string;
  label: string;
  items: T[];
}

const isoToday = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const addDays = (isoDate: string, days: number) => {
  const date = new Date(`${isoDate}T00:00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};

export const friendlyDateLabel = (isoDate: string) => {
  const today = isoToday();
  if (isoDate === today) return "Aujourd'hui";
  if (isoDate === addDays(today, -1)) return 'Hier';
  if (isoDate === addDays(today, 1)) return 'Demain';
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

export const groupByDate = <T,>(items: T[], getDate: (item: T) => string): DateGroup<T>[] => {
  const grouped = items.reduce<Record<string, T[]>>((acc, item) => {
    const key = getDate(item);
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return Object.entries(grouped)
    .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
    .map(([key, groupItems]) => ({
      key,
      label: friendlyDateLabel(key),
      items: groupItems,
    }));
};
