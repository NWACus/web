/**
 * A cached read found no document. Thrown so the miss is not cached, but not retried by
 * `rebuildSoon`: only a publish fixes it, and the publish purges the page on demand.
 */
export class NotFoundError extends Error {}
