export const MEMBER_COLORS = [
  { id: 'sage', label: 'Eukalyptus', hex: '#2D8A68' },
  { id: 'ocean', label: 'Himmelblau', hex: '#1D8CC4' },
  { id: 'honey', label: 'Sonnengelb', hex: '#E59B1B' },
  { id: 'berry', label: 'Beere', hex: '#E05263' },
  { id: 'olive', label: 'Blattgrün', hex: '#5E9B47' },
  { id: 'terracotta', label: 'Aprikose', hex: '#E07A5F' },
  { id: 'slate', label: 'Fjord', hex: '#526D7A' },
  { id: 'coral', label: 'Koralle', hex: '#EC6A5E' },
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
  { id: 'warm', label: 'Reinweiß', lightBg: '#FFFFFF', darkBg: '#192420' },
  { id: 'sage', label: 'Eukalyptus', lightBg: '#EAF6F0', darkBg: '#172922' },
  { id: 'sky', label: 'Himmel', lightBg: '#EBF5FC', darkBg: '#17242D' },
  { id: 'honey', label: 'Sonne', lightBg: '#FEF8E7', darkBg: '#272419' },
  { id: 'peach', label: 'Pfirsich', lightBg: '#FFF3EC', darkBg: '#28201C' },
] as const;

export const EXPENSE_CATEGORIES = [
  { id: 'groceries', label: 'Lebensmittel', color: '#2D8A68', emoji: '🛒' },
  { id: 'housing', label: 'Wohnen & Nebenkosten', color: '#5E9B47', emoji: '🏠' },
  { id: 'mobility', label: 'Mobilität & Auto', color: '#1D8CC4', emoji: '🚗' },
  { id: 'kids', label: 'Kinder & Schule', color: '#E05263', emoji: '🎒' },
  { id: 'leisure', label: 'Freizeit & Ausflüge', color: '#E59B1B', emoji: '🎡' },
  { id: 'health', label: 'Gesundheit & Apotheke', color: '#16A394', emoji: '🩺' },
  { id: 'subscriptions', label: 'Abos & Medien', color: '#5B6EE1', emoji: '📺' },
  { id: 'other_expense', label: 'Sonstiges', color: '#647972', emoji: '🧾' },
] as const;

export const INCOME_CATEGORIES = [
  { id: 'salary', label: 'Gehalt', color: '#2D8A68', emoji: '💼' },
  { id: 'child_benefit', label: 'Kindergeld', color: '#1D8CC4', emoji: '👨‍👩‍👧‍👦' },
  { id: 'refund', label: 'Erstattung / Bonus', color: '#E59B1B', emoji: '✨' },
  { id: 'other_income', label: 'Sonstige Einnahmen', color: '#5E9B47', emoji: '💶' },
] as const;

export const GOAL_EMOJIS = ['🚲', '🎮', '🧱', '📚', '🎧', '⚽', '🎨', '🧸', '🎢', '🎸'] as const;

export function getMemberHex(colorId: string): string {
  return MEMBER_COLORS.find((c) => c.id === colorId)?.hex ?? colorId ?? '#2D8A68';
}

export function getCategoryMeta(categoryId: string) {
  const all = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];
  return (
    all.find((c) => c.id === categoryId) ?? {
      id: categoryId,
      label: categoryId,
      color: '#647972',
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
