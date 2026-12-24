import { z } from 'zod';

// Zod speeds itself up with generated code. The content security policy forbids that, so it should not try.
z.config({ jitless: true });

const id = z.string().min(1).max(64);
const timestamp = z.number().int().nonnegative();
const line = (max = 500) => z.string().trim().max(max);

export const KINDS = ['webpage', 'article', 'journal', 'book', 'report', 'video'] as const;
export const kindSchema = z.enum(KINDS);

/** `family` alone means the name is not split: an organisation, or a person known by one name. */
export const authorSchema = z.object({ family: line(200).min(1), given: line(200) });

/** Only the parts that are actually known. A year with no month stays that way. */
export const dateSchema = z
  .object({ year: z.number().int().min(1000).max(2999), month: z.number().int().min(1).max(12).nullable(), day: z.number().int().min(1).max(31).nullable() })
  .refine((d) => d.day === null || d.month !== null, 'A day needs a month');

export const sourceSchema = z.object({
  id,
  url: z.url({ protocol: /^https?$/ }).max(4000).or(z.literal('')),
  title: line(1000),
  kind: kindSchema,
  authors: z.array(authorSchema).max(200),
  published: dateSchema.nullable(),
  /** The website, newspaper or journal it appeared in. */
  container: line(),
  publisher: line(),
  volume: line(50),
  issue: line(50),
  pages: line(50),
  doi: line(300),
  description: line(2000),
  notes: z.string().max(100_000),
  tags: z.array(line(60).min(1)).max(50),
  collectionId: id.nullable(),
  starred: z.boolean(),
  accessedAt: timestamp,
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const highlightSchema = z.object({ id, sourceId: id, text: z.string().trim().min(1).max(20_000), note: z.string().max(5000), createdAt: timestamp });
export const projectSchema = z.object({ id, name: line(80).min(1, 'Give it a name'), createdAt: timestamp });
export const collectionSchema = projectSchema.extend({ projectId: id.nullable() });

export const librarySchema = z.object({
  sources: z.array(sourceSchema).max(50_000),
  highlights: z.array(highlightSchema).max(200_000),
  collections: z.array(collectionSchema).max(2000),
  projects: z.array(projectSchema).max(500),
});

export type Library = z.infer<typeof librarySchema>;
export type Source = z.infer<typeof sourceSchema>;
export type Highlight = z.infer<typeof highlightSchema>;
export type Collection = z.infer<typeof collectionSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Author = z.infer<typeof authorSchema>;
export type PartialDate = z.infer<typeof dateSchema>;
export type Kind = z.infer<typeof kindSchema>;

export class UserError extends Error {}

export const KIND_NAMES: Record<Kind, string> = { webpage: 'Web page', article: 'News or blog article', journal: 'Journal article', book: 'Book', report: 'Report', video: 'Video' };
