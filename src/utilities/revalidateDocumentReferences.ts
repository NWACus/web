import configPromise from '@payload-config'
import type { PayloadLogger } from 'payload'
import { getPayload } from 'payload'
import { findDocumentsWithReferences, ReferenceQuery } from './findDocumentsWithReferences'
import { revalidateSettingsReferencing } from './revalidateCenterSettings'
import {
  DocumentForRevalidation,
  DocumentReference,
  revalidateDocument,
  RevalidationReference,
  ROUTABLE_COLLECTIONS,
  RoutableCollection,
} from './revalidateDocument'

export interface RevalidationDeps {
  findRefs: (ref: ReferenceQuery) => Promise<DocumentReference[]>
  revalidateDoc: (doc: DocumentForRevalidation) => Promise<void>
}

function isRoutableCollection(collection: string): collection is RoutableCollection {
  return ROUTABLE_COLLECTIONS.has(collection)
}

const defaultDeps: RevalidationDeps = {
  findRefs: findDocumentsWithReferences,
  revalidateDoc: revalidateDocument,
}

// Shown inside other documents by the Single Blog Post, Blog List, Single Event, Event List and
// Event Table blocks and by related posts
const EMBEDDABLE_COLLECTIONS: ReadonlySet<string> = new Set(['posts', 'events'])

interface Walk {
  deps: RevalidationDeps
  logger: PayloadLogger
  /** Documents whose referencing documents have been looked up */
  searched: Set<string>
  /** Routable documents already revalidated, or attempted */
  revalidatedKeys: Set<string>
  /** Posts and events the walk revalidated, by collection, to look up what embeds them */
  embedded: Map<string, Set<number>>
}

const keyOf = (reference: RevalidationReference) => `${reference.collection}:${reference.id}`

async function revalidateOnce(doc: DocumentForRevalidation, walk: Walk): Promise<boolean> {
  const key = keyOf(doc)
  if (walk.revalidatedKeys.has(key)) return false
  walk.revalidatedKeys.add(key)
  try {
    await walk.deps.revalidateDoc(doc)
    return true
  } catch (error) {
    walk.logger.error(`Failed to revalidate ${doc.collection} ID ${doc.id}: ${error}`)
    return false
  }
}

function noteEmbedded(doc: DocumentForRevalidation, walk: Walk) {
  if (!EMBEDDABLE_COLLECTIONS.has(doc.collection)) return
  walk.embedded.set(doc.collection, (walk.embedded.get(doc.collection) ?? new Set()).add(doc.id))
}

async function revalidateFound(
  docs: DocumentReference[],
  walk: Walk,
  collectEmbedded: boolean,
): Promise<DocumentForRevalidation[]> {
  const revalidated: DocumentForRevalidation[] = []

  for (const doc of docs) {
    if (isRoutableCollection(doc.collection)) {
      const routableDoc: DocumentForRevalidation = { ...doc, collection: doc.collection }
      if (await revalidateOnce(routableDoc, walk)) revalidated.push(routableDoc)
      if (collectEmbedded) noteEmbedded(routableDoc, walk)
    } else {
      // Non-routable intermediate collection — recurse to find routable documents beyond it
      const reference = { collection: doc.collection, id: doc.id }
      revalidated.push(...(await revalidateRecursive(reference, walk, collectEmbedded)))
    }
  }

  return revalidated
}

async function revalidateRecursive(
  reference: RevalidationReference,
  walk: Walk,
  collectEmbedded: boolean,
): Promise<DocumentForRevalidation[]> {
  const key = keyOf(reference)
  if (walk.searched.has(key)) return []
  walk.searched.add(key)

  return revalidateFound(await walk.deps.findRefs(reference), walk, collectEmbedded)
}

/**
 * Pages embedding a post or event show its featured image and authors, so revalidate them too. One
 * query per collection covers every post or event the walk reached, and it goes no further: a page
 * embedding post B doesn't show post B's related posts.
 */
async function revalidateEmbedders(walk: Walk): Promise<DocumentForRevalidation[]> {
  const revalidated: DocumentForRevalidation[] = []
  for (const [collection, ids] of walk.embedded) {
    const docs = await walk.deps.findRefs({ collection, id: [...ids] })
    revalidated.push(...(await revalidateFound(docs, walk, false)))
  }
  return revalidated
}

/** Revalidate all routable documents that reference a specific document, recursing through intermediate collections. */
export async function revalidateDocumentReferences(
  reference: RevalidationReference,
  deps: RevalidationDeps = defaultDeps,
): Promise<void> {
  const payload = await getPayload({ config: configPromise })
  payload.logger.info(
    `Starting document reference revalidation for ${reference.collection} ID ${reference.id}`,
  )

  await revalidateSettingsReferencing(reference.collection, reference.id)

  try {
    const walk: Walk = {
      deps,
      logger: payload.logger,
      searched: new Set(),
      revalidatedKeys: new Set(),
      embedded: new Map(),
    }
    // A saved post or event's own lookup already finds what embeds it. Pages embedding the posts
    // that list it as related show those posts' cards, not its own.
    const collectEmbedded = !EMBEDDABLE_COLLECTIONS.has(reference.collection)
    const revalidated = [
      ...(await revalidateRecursive(reference, walk, collectEmbedded)),
      ...(await revalidateEmbedders(walk)),
    ]

    payload.logger.info(
      `Revalidated ${revalidated.length} routable documents for ${reference.collection} ID ${reference.id}`,
    )
  } catch (error) {
    payload.logger.error(
      `Error during document reference revalidation for ${reference.collection} ID ${reference.id}: ${error}`,
    )
  }
}
