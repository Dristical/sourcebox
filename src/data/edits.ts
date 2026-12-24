import { z } from 'zod';
import { sourceSchema, UserError } from '../core/schema';
import { saveHighlightNote, updateSource } from './db';

/**
 * Text edits are written by the service worker, not by the page. A popup closes the moment someone
 * clicks elsewhere, and the browser then cancels any database write the popup had started.
 * A message that has been sent still arrives.
 */
const { id, ...fields } = sourceSchema.shape;
const editSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('source'), id, patch: z.object(fields).omit({ createdAt: true, updatedAt: true }).partial() }),
  z.object({ type: z.literal('highlight-note'), id, note: z.string().max(5000) }),
]);
type Edit = z.input<typeof editSchema>;
type Reply = { ok: true } | { ok: false; error: string };

async function send(edit: Edit): Promise<void> {
  const reply = await chrome.runtime.sendMessage<Edit, Reply | undefined>(edit);
  if (!reply?.ok) throw new UserError(reply?.error ?? 'That could not be saved. Try again.');
}
export type SourcePatch = Extract<Edit, { type: 'source' }>['patch'];
export const editSource = (sourceId: string, patch: SourcePatch) => send({ type: 'source', id: sourceId, patch });
export const editHighlightNote = (highlightId: string, note: string) => send({ type: 'highlight-note', id: highlightId, note });

async function perform(message: unknown): Promise<Reply> {
  const edit = editSchema.safeParse(message);
  if (!edit.success) return { ok: false, error: edit.error.issues[0]?.path.includes('url') ? 'Use a full web address that starts with https://' : (edit.error.issues[0]?.message ?? 'That is not valid') };
  try {
    if (edit.data.type === 'source') await updateSource(edit.data.id, edit.data.patch);
    else await saveHighlightNote(edit.data.id, edit.data.note);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof UserError ? e.message : 'That could not be saved. Try again.' };
  }
}

/** Service worker side. Edits run in the order they were typed. */
export function listenForEdits(): void {
  let queue: Promise<unknown> = Promise.resolve();
  chrome.runtime.onMessage.addListener((message: unknown, sender, reply: (r: Reply) => void) => {
    if (sender.id !== chrome.runtime.id) return false;
    queue = queue.then(() => perform(message)).then(reply);
    return true;
  });
}
