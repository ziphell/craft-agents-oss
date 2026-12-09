/**
 * The URL a workspace media file is played from.
 *
 * One implementation, in `@craft-agent/ui`: the markdown media blocks draw the same player the
 * preview overlay does, and two copies of "where is the workspace served" would drift (the remote
 * `window` parameter is the part that is easy to leave out of a second copy).
 */
export { mediaUrl } from '@craft-agent/ui'
