import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { ShoppingItem } from '../types/models';

export async function createShoppingList(
  familyId: string,
  params: { name: string; icon: string; sortOrder: number; createdBy: string }
): Promise<string> {
  const ref = await addDoc(collection(db, 'families', familyId, 'shoppingLists'), {
    name: params.name.trim(),
    icon: params.icon || '🛒',
    sortOrder: params.sortOrder,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function deleteShoppingList(
  familyId: string,
  listId: string,
  items: ShoppingItem[]
): Promise<void> {
  const batch = writeBatch(db);
  for (const item of items) {
    batch.delete(doc(db, 'families', familyId, 'shoppingLists', listId, 'items', item.id));
  }
  batch.delete(doc(db, 'families', familyId, 'shoppingLists', listId));
  await batch.commit();
}

export async function addShoppingItem(
  familyId: string,
  listId: string,
  params: {
    name: string;
    quantity: number;
    unit?: string;
    category?: string;
    addedBy: string;
  }
): Promise<void> {
  const cleanName = params.name.trim();
  if (!cleanName) return;

  const cleanUnit = (params.unit ?? '').trim();
  const cleanCategory = params.category || 'other';

  await addDoc(collection(db, 'families', familyId, 'shoppingLists', listId, 'items'), {
    name: cleanName,
    quantity: Math.max(0.1, Number(params.quantity) || 1),
    unit: cleanUnit,
    category: cleanCategory,
    checked: false,
    checkedBy: null,
    addedBy: params.addedBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Update frequent items history for 1-click re-add
  const normalizedName = cleanName.toLowerCase();
  const freqId = normalizedName.replace(/[^a-z0-9äöüß]+/gi, '_').slice(0, 60) || 'item';
  const freqRef = doc(db, 'families', familyId, 'frequentItems', freqId);
  try {
    const existing = await getDoc(freqRef);
    if (existing.exists()) {
      await updateDoc(freqRef, {
        name: cleanName,
        defaultCategory: cleanCategory,
        defaultUnit: cleanUnit,
        useCount: increment(1),
        lastUsedAt: serverTimestamp(),
      });
    } else {
      await setDoc(freqRef, {
        name: cleanName,
        normalizedName,
        defaultCategory: cleanCategory,
        defaultUnit: cleanUnit,
        useCount: 1,
        lastUsedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal if offline cache skips frequent item increment
  }
}

export async function toggleShoppingItem(
  familyId: string,
  listId: string,
  item: ShoppingItem,
  uid: string
): Promise<void> {
  const nextChecked = !item.checked;
  await updateDoc(doc(db, 'families', familyId, 'shoppingLists', listId, 'items', item.id), {
    checked: nextChecked,
    checkedBy: nextChecked ? uid : null,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteShoppingItem(
  familyId: string,
  listId: string,
  itemId: string
): Promise<void> {
  await deleteDoc(doc(db, 'families', familyId, 'shoppingLists', listId, 'items', itemId));
}

export async function clearCheckedShoppingItems(
  familyId: string,
  listId: string,
  checkedItems: ShoppingItem[]
): Promise<void> {
  if (checkedItems.length === 0) return;
  const batch = writeBatch(db);
  for (const item of checkedItems) {
    batch.delete(doc(db, 'families', familyId, 'shoppingLists', listId, 'items', item.id));
  }
  await batch.commit();
}
