import { z } from 'zod';
import { EXTENSION_ID_RE, FEED_SCHEMA_VERSION } from './constants';

const isoDate = z.string().datetime({ offset: false });

const extensionId = z.string().regex(EXTENSION_ID_RE, 'expected a Chrome Web Store extension id');

export const PublisherInfoSchema = z.object({
  name: z.string(),
  website: z.string().nullable(),
  email: z.string().nullable(),
  verified: z.boolean(),
});

export const StoreSnapshotSchema = z.object({
  capturedAt: isoDate,
  version: z.string().nullable(),
  publisher: PublisherInfoSchema,
  users: z.number().nullable(),
  rating: z.number().nullable(),
  ratingCount: z.number().nullable(),
  featured: z.boolean(),
  permissions: z.array(z.string()),
  hostPermissions: z.array(z.string()),
  listed: z.boolean(),
});

export const FeedSignalSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('owner_changed'),
    detectedAt: isoDate,
    from: PublisherInfoSchema,
    to: PublisherInfoSchema,
  }),
  z.object({
    kind: z.literal('permissions_added'),
    detectedAt: isoDate,
    version: z.string(),
    added: z.array(z.string()),
  }),
  z.object({
    kind: z.literal('rating_drop'),
    detectedAt: isoDate,
    recentRating: z.number(),
    listedRating: z.number(),
    recentCount: z.number(),
  }),
  z.object({
    kind: z.literal('removed_from_store'),
    detectedAt: isoDate,
  }),
]);

export const FeedEntrySchema = z.object({
  id: extensionId,
  name: z.string(),
  latest: StoreSnapshotSchema,
  signals: z.array(FeedSignalSchema),
});

export const IncidentSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  summary: z.string(),
  publishedAt: isoDate,
  extensionIds: z.array(extensionId).min(1),
  sourceUrls: z.array(z.string().url()).min(1),
  severity: z.enum(['critical', 'high']),
});

export const FeedSchema = z.object({
  schemaVersion: z.literal(FEED_SCHEMA_VERSION),
  generatedAt: isoDate,
  entries: z.array(FeedEntrySchema),
  incidents: z.array(IncidentSchema),
});

export const HistoryFileSchema = z.object({
  id: extensionId,
  snapshots: z.array(StoreSnapshotSchema),
});

export type PublisherInfo = z.infer<typeof PublisherInfoSchema>;
export type StoreSnapshot = z.infer<typeof StoreSnapshotSchema>;
export type FeedSignal = z.infer<typeof FeedSignalSchema>;
export type FeedEntry = z.infer<typeof FeedEntrySchema>;
export type Incident = z.infer<typeof IncidentSchema>;
export type Feed = z.infer<typeof FeedSchema>;
export type HistoryFile = z.infer<typeof HistoryFileSchema>;

export class FeedParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FeedParseError';
  }
}

export function parseFeed(json: unknown): Feed {
  const version = (json as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (version !== FEED_SCHEMA_VERSION) {
    throw new FeedParseError(`Unsupported feed schemaVersion ${String(version)}`);
  }
  const result = FeedSchema.safeParse(json);
  if (!result.success) {
    throw new FeedParseError(
      result.error.issues.map((i) => i.path.join('.') + ': ' + i.message).join('; '),
    );
  }
  return result.data;
}
