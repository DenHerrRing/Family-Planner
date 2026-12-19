export const MEMBER_COLORS = [
  { id: 'terracotta', label: 'Terrakotta', hex: '#D96B43' },
  { id: 'sage', label: 'Salbei', hex: '#2F7D5B' },
  { id: 'ocean', label: 'Ozean', hex: '#2E6F8E' },
  { id: 'honey', label: 'Honig', hex: '#C88A1E' },
  { id: 'berry', label: 'Beere', hex: '#B94A5A' },
  { id: 'olive', label: 'Olive', hex: '#687A3C' },
  { id: 'slate', label: 'Schiefer', hex: '#52606D' },
  { id: 'coral', label: 'Koralle', hex: '#D95D5D' },
] as const;

export const AVATAR_EMOJIS = [
  '🦊', '🐻', '🦉', '🐝', '🐢', '🦁', '🐼', '🐨',
  '🌻', '🌿', '⭐', '🚀', '🎨', '⚽', '🎵', '🚲',
] as const;

export const SHOPPING_CATEGORIES = [
  { id: 'produce', label: 'Obst & Gemüse', emoji: '🥕' },
  { id: 'dairy', label: 'Kühlregal & Milch', emoji: '🧀' },
  { id: 'bakery', label: 'Bäckerei', emoji: '🥖' },
  { id: 'pantry', label: 'Vorrat & Trocken', emoji: '🍝' },
  { id: 'drinks', label: 'Getränke', emoji: '🧃' },
  { id: 'frozen', label: 'Tiefkühl', emoji: '❄️' },
  { id: 'drugstore', label: 'Drogerie & Pflege', emoji: '🧴' },
  { id: 'household', label: 'Haushalt', emoji: '🧹' },
  { id: 'other', label: 'Sonstiges', emoji: '📦' },
] as const;

export const SHOPPING_UNITS = [
  'Stk.',
  'Packung',
  'g',
  'kg',
  'ml',
  'l',
  'Bund',
  'Dose',
  'Flasche',
] as const;

export const DEFAULT_SHOPPING_LISTS = [
  { name: 'Supermarkt', icon: '🛒', sortOrder: 0 },
  { name: 'Drogerie', icon: '🧴', sortOrder: 1 },
  { name: 'Baumarkt', icon: '🛠️', sortOrder: 2 },
] as const;

export const TASK_RECURRENCE_LABELS = {
  none: 'Einmalig',
  daily: 'Täglich',
  weekly: 'Wöchentlich',
  monthly: 'Monatlich',
} as const;

export const NOTE_COLORS = [
  { id: 'warm', label: 'Sand', lightBg: '#FFFDF8', darkBg: '#23201B' },
  { id: 'peach', label: 'Aprikose', lightBg: '#FDF1EA', darkBg: '#2C211C' },
  { id: 'sage', label: 'Salbei', lightBg: '#EEF6F1', darkBg: '#1D2722' },
  { id: 'honey', label: 'Honig', lightBg: '#FBF5E4', darkBg: '#2A251A' },
  { id: 'sky', label: 'Himmel', lightBg: '#EDF4F8', darkBg: '#1C252B' },
] as const;

export const EXPENSE_CATEGORIES = [
  { id: 'groceries', label: 'Lebensmittel', color: '#2F7D5B', emoji: '🛒' },
  { id: 'housing', label: 'Wohnen & Nebenkosten', color: '#D96B43', emoji: '🏠' },
  { id: 'mobility', label: 'Mobilität & Auto', color: '#2E6F8E', emoji: '🚗' },
  { id: 'kids', label: 'Kinder & Schule', color: '#C88A1E', emoji: '🎒' },
  { id: 'leisure', label: 'Freizeit & Ausflüge', color: '#B94A5A', emoji: '🎡' },
  { id: 'health', label: 'Gesundheit & Apotheke', color: '#687A3C', emoji: '🩺' },
  { id: 'subscriptions', label: 'Abos & Medien', color: '#52606D', emoji: '📺' },
  { id: 'other_expense', label: 'Sonstiges', color: '#8C7A6B', emoji: '🧾' },
] as const;

export const INCOME_CATEGORIES = [
  { id: 'salary', label: 'Gehalt', color: '#2F7D5B', emoji: '💼' },
  { id: 'child_benefit', label: 'Kindergeld', color: '#2E6F8E', emoji: '👨‍👩‍👧‍👦' },
  { id: 'refund', label: 'Erstattung / Bonus', color: '#C88A1E', emoji: '✨' },
  { id: 'other_income', label: 'Sonstige Einnahmen', color: '#687A3C', emoji: '💶' },
] as const;

export const GOAL_EMOJIS = ['🚲', '🎮', '🧱', '📚', '🎧', '⚽', '🎨', '🧸', '🎢', '🎸'] as const;

export function getMemberHex(colorId: string): string {
  return MEMBER_COLORS.find((c) => c.id === colorId)?.hex ?? colorId ?? '#D96B43';
}

export function getCategoryMeta(categoryId: string) {
  const all = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];
  return (
    all.find((c) => c.id === categoryId) ?? {
      id: categoryId,
      label: categoryId,
      color: '#8C7A6B',
      emoji: '🧾',
    }
  );
}

export function getShoppingCategoryMeta(categoryId: string) {
  return (
    SHOPPING_CATEGORIES.find((c) => c.id === categoryId) ?? {
      id: 'other',
      label: 'Sonstiges',
      emoji: '📦',
    }
  );
}
