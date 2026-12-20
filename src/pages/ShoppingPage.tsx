import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import {
  addShoppingItem,
  clearCheckedShoppingItems,
  createShoppingList,
  deleteShoppingItem,
  deleteShoppingList,
  toggleShoppingItem,
} from '../services/shoppingService';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import type { FrequentItem, ShoppingItem, ShoppingList } from '../types/models';

const LIST_ICONS = ['🛒', '🧴', '🛠️', '🥖', '🌿', '🎁', '🏕️', '🐾'];

export function ShoppingPage() {
  const { user } = useAuth();
  const { familyId, isParent } = useFamily();

  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [frequentItems, setFrequentItems] = useState<FrequentItem[]>([]);

  // Quick-add form
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [adding, setAdding] = useState(false);
  const qtyInputRef = useRef<HTMLInputElement>(null);

  // New list modal
  const [newListOpen, setNewListOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListIcon, setNewListIcon] = useState('🛒');

  useEffect(() => {
    if (!familyId) return;

    const unsubLists = onSnapshot(
      query(collection(db, 'families', familyId, 'shoppingLists'), orderBy('sortOrder', 'asc')),
      (snap) => {
        const next = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ShoppingList, 'id'>),
        }));
        setLists(next);
        setSelectedListId((prev) => {
          if (prev && next.some((l) => l.id === prev)) return prev;
          return next[0]?.id ?? null;
        });
      }
    );

    const unsubFreq = onSnapshot(
      query(
        collection(db, 'families', familyId, 'frequentItems'),
        orderBy('useCount', 'desc'),
        limit(10)
      ),
      (snap) => {
        setFrequentItems(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FrequentItem, 'id'>) }))
        );
      }
    );

    return () => {
      unsubLists();
      unsubFreq();
    };
  }, [familyId]);

  useEffect(() => {
    if (!familyId || !selectedListId) {
      setItems([]);
      return;
    }

    const unsub = onSnapshot(
      query(
        collection(db, 'families', familyId, 'shoppingLists', selectedListId, 'items'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShoppingItem, 'id'>) })));
      }
    );

    return unsub;
  }, [familyId, selectedListId]);

  const activeList = lists.find((l) => l.id === selectedListId) ?? null;

  const openItems = useMemo(() => items.filter((i) => !i.checked), [items]);
  const checkedItems = useMemo(() => items.filter((i) => i.checked), [items]);

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !selectedListId || !user || !itemName.trim()) return;
    setAdding(true);
    try {
      const parsedQty = Math.max(1, Number.parseInt(quantity, 10) || 1);
      await addShoppingItem(familyId, selectedListId, {
        name: itemName,
        quantity: parsedQty,
        addedBy: user.uid,
      });
      setItemName('');
      setQuantity('1');
    } finally {
      setAdding(false);
    }
  };

  const handleSelectFrequent = (freq: FrequentItem) => {
    setItemName(freq.name);
    const currentQty = Number.parseInt(quantity, 10);
    if (!currentQty || currentQty < 1) {
      setQuantity('1');
    }
    requestAnimationFrame(() => {
      qtyInputRef.current?.focus();
      qtyInputRef.current?.select();
    });
  };

  const handleCreateList = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !user || !newListName.trim()) return;
    const id = await createShoppingList(familyId, {
      name: newListName,
      icon: newListIcon,
      sortOrder: lists.length,
      createdBy: user.uid,
    });
    setSelectedListId(id);
    setNewListName('');
    setNewListOpen(false);
  };

  const handleDeleteCurrentList = async () => {
    if (!familyId || !activeList || !isParent) return;
    if (!window.confirm(`Liste „${activeList.name}“ inklusive aller Artikel löschen?`)) return;
    await deleteShoppingList(familyId, activeList.id, items);
  };

  return (
    <div className="animate-in space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Einkaufsliste
          </h1>
          <p className="mt-1 text-sm text-muted">
            Echtzeit-Sync für alle Familienmitglieder — funktioniert auch offline im Laden.
          </p>
        </div>

        <button
          type="button"
          id="shopping-new-list-btn"
          onClick={() => setNewListOpen(true)}
          className="btn-secondary self-end sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Neue Liste
        </button>
      </div>

      {/* List Switcher Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {lists.map((list) => {
          const active = list.id === selectedListId;
          return (
            <button
              key={list.id}
              type="button"
              onClick={() => setSelectedListId(list.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'bg-accent text-white shadow-xs'
                  : 'bg-surface border border-line text-muted hover:text-ink'
              }`}
            >
              <span>{list.icon}</span>
              <span>{list.name}</span>
            </button>
          );
        })}

        {isParent && activeList && lists.length > 1 && (
          <button
            type="button"
            onClick={handleDeleteCurrentList}
            className="btn-ghost ml-auto shrink-0 text-xs text-berry"
            title="Aktuelle Liste löschen"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Liste löschen
          </button>
        )}
      </div>

      {/* Quick Add Form */}
      {selectedListId && (
        <form onSubmit={handleAddItem} className="surface-card p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="relative w-20 shrink-0">
                <label htmlFor="shopping-item-qty" className="sr-only">
                  Anzahl
                </label>
                <input
                  ref={qtyInputRef}
                  id="shopping-item-qty"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  enterKeyHint="done"
                  autoComplete="off"
                  aria-label="Anzahl"
                  title="Anzahl"
                  className="input-field pr-6 text-center tabular-nums"
                  value={quantity}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setQuantity(e.target.value.replace(/\D/g, '').slice(0, 3))}
                  onBlur={() => {
                    const n = Number.parseInt(quantity, 10);
                    if (!n || n < 1) setQuantity('1');
                  }}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted"
                >
                  ×
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <label htmlFor="shopping-item-name" className="sr-only">
                  Artikelname
                </label>
                <input
                  id="shopping-item-name"
                  type="text"
                  required
                  placeholder="Was wird gebraucht? (z. B. Hafermilch)"
                  className="input-field"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                />
              </div>
            </div>

            <button
              type="submit"
              id="shopping-add-btn"
              disabled={adding}
              className="btn-primary shrink-0 self-end sm:self-auto"
            >
              <Plus className="h-4 w-4" />
              Hinzufügen
            </button>
          </div>

          {/* Frequent Items Chips */}
          {frequentItems.length > 0 && (
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-muted">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                Häufig:
              </span>
              {frequentItems
                .filter(
                  (freq) =>
                    !openItems.some(
                      (open) => open.name.toLowerCase() === freq.name.toLowerCase()
                    )
                )
                .slice(0, 7)
                .map((freq) => {
                  const isSelected =
                    itemName.trim().toLowerCase() === freq.name.toLowerCase();
                  return (
                    <button
                      key={freq.id}
                      type="button"
                      onClick={() => handleSelectFrequent(freq)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                        isSelected
                          ? 'bg-accent-soft text-accent ring-1 ring-accent/30'
                          : 'bg-subtle text-ink hover:bg-accent-soft hover:text-accent'
                      }`}
                    >
                      <Plus className="h-3 w-3" />
                      {freq.name}
                    </button>
                  );
                })}
            </div>
          )}
        </form>
      )}

      {/* Open & Checked Items */}
      {openItems.length === 0 && checkedItems.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="Diese Einkaufsliste ist leer"
          description="Füge oben deinen ersten Artikel hinzu oder tippe auf einen häufigen Vorschlag."
        />
      ) : (
        (() => {
          const hasQuantityColumn = items.some((i) => i.quantity !== 1);
          return (
            <div className="space-y-4">
              {openItems.length > 0 && (
                <section className="surface-card overflow-hidden">
                  <div className="flex items-center justify-between border-b border-line bg-subtle/50 px-4 py-2.5">
                    <h2 className="text-sm font-bold text-ink">Offen</h2>
                    <span className="tabular-nums text-xs font-semibold text-muted">
                      {openItems.length}
                    </span>
                  </div>
                  <ul className="divide-y divide-line">
                    {openItems.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-subtle/35"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            familyId && selectedListId && user
                              ? toggleShoppingItem(familyId, selectedListId, item, user.uid)
                              : undefined
                          }
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 border-muted/40 transition-colors hover:border-accent" />
                          {hasQuantityColumn && (
                            <span className="inline-flex w-10 shrink-0 items-center justify-center">
                              {item.quantity !== 1 && (
                                <span className="tabular-nums rounded-md bg-subtle px-1.5 py-0.5 text-xs font-semibold text-muted">
                                  {item.quantity}×
                                </span>
                              )}
                            </span>
                          )}
                          <span className="truncate text-sm font-medium text-ink">
                            {item.name}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            familyId && selectedListId
                              ? deleteShoppingItem(familyId, selectedListId, item.id)
                              : undefined
                          }
                          className="btn-ghost p-1.5 text-muted hover:text-berry"
                          aria-label={`${item.name} entfernen`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Checked Items Section */}
              {checkedItems.length > 0 && (
                <section className="surface-card overflow-hidden opacity-85">
                  <div className="flex items-center justify-between border-b border-line bg-subtle/50 px-4 py-2.5">
                    <h2 className="text-sm font-semibold text-muted">
                      Erledigt ({checkedItems.length})
                    </h2>
                    <button
                      type="button"
                      id="shopping-clear-checked-btn"
                      onClick={() =>
                        familyId && selectedListId
                          ? clearCheckedShoppingItems(familyId, selectedListId, checkedItems)
                          : undefined
                      }
                      className="text-xs font-semibold text-berry hover:underline"
                    >
                      Erledigte aufräumen
                    </button>
                  </div>
                  <ul className="divide-y divide-line">
                    {checkedItems.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            familyId && selectedListId && user
                              ? toggleShoppingItem(familyId, selectedListId, item, user.uid)
                              : undefined
                          }
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-sage text-white">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                          {hasQuantityColumn && (
                            <span className="inline-flex w-10 shrink-0 items-center justify-center">
                              {item.quantity !== 1 && (
                                <span className="tabular-nums rounded-md bg-subtle px-1.5 py-0.5 text-xs font-medium text-muted">
                                  {item.quantity}×
                                </span>
                              )}
                            </span>
                          )}
                          <span className="truncate text-sm text-muted line-through">
                            {item.name}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            familyId && selectedListId
                              ? deleteShoppingItem(familyId, selectedListId, item.id)
                              : undefined
                          }
                          className="btn-ghost p-1 text-muted hover:text-berry"
                          aria-label={`${item.name} löschen`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          );
        })()
      )}

      {/* Create Shopping List Modal */}
      <Modal
        open={newListOpen}
        onClose={() => setNewListOpen(false)}
        title="Neue Einkaufsliste"
        subtitle="Zum Beispiel Wochenmarkt, Apotheke oder Urlaub."
        maxWidth="sm"
      >
        <form onSubmit={handleCreateList} className="space-y-4">
          <div>
            <label htmlFor="new-list-name" className="mb-1.5 block text-sm font-medium">
              Listenname
            </label>
            <input
              id="new-list-name"
              type="text"
              required
              placeholder="z. B. Wochenmarkt"
              className="input-field"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
            />
          </div>

          <div>
            <span className="mb-2 block text-sm font-medium">Symbol</span>
            <div className="flex flex-wrap gap-2">
              {LIST_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setNewListIcon(ic)}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl text-lg ${
                    newListIcon === ic ? 'bg-accent-soft ring-2 ring-accent' : 'bg-subtle'
                  }`}
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setNewListOpen(false)} className="btn-ghost">
              Abbrechen
            </button>
            <button type="submit" className="btn-primary">
              Liste anlegen
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
