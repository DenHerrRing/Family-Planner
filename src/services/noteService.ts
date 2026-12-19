import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { NoteType } from '../types/models';

export interface SaveNoteInput {
  type: NoteType;
  title: string;
  content: string;
  phone: string | null;
  address: string | null;
  reminderDate: string | null;
  color: string;
  pinned: boolean;
  scope: 'family' | 'parents';
  createdBy: string;
}

function noteCollectionName(scope: 'family' | 'parents') {
  return scope === 'parents' ? 'parentNotes' : 'notes';
}

export async function createNote(familyId: string, input: SaveNoteInput): Promise<string> {
  const ref = await addDoc(
    collection(db, 'families', familyId, noteCollectionName(input.scope)),
    {
      type: input.type,
      title: input.title.trim(),
      content: input.content.trim(),
      phone: input.phone?.trim() || null,
      address: input.address?.trim() || null,
      reminderDate: input.reminderDate || null,
      color: input.color || 'warm',
      pinned: Boolean(input.pinned),
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }
  );
  return ref.id;
}

export async function updateNote(
  familyId: string,
  scope: 'family' | 'parents',
  noteId: string,
  updates: Partial<Omit<SaveNoteInput, 'scope' | 'createdBy'>>
): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, noteCollectionName(scope), noteId), {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

export async function togglePinNote(
  familyId: string,
  scope: 'family' | 'parents',
  noteId: string,
  pinned: boolean
): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, noteCollectionName(scope), noteId), {
    pinned: !pinned,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteNote(
  familyId: string,
  scope: 'family' | 'parents',
  noteId: string
): Promise<void> {
  await deleteDoc(doc(db, 'families', familyId, noteCollectionName(scope), noteId));
}
