/** The path the CPN tools site serves this app under, beside the other tools. */
const TOOLS_SITE_PATH = '/seed-treatments/';

/**
 * Whether the page carries the CPN tools' toolbar: its links (/fungicide-roi/ …) work only on
 * the tools site, so elsewhere (this app's own address, the offline file) AppHeader stands in.
 * Always in development, to see it.
 */
export function showsToolbar(pathname: string, dev = false): boolean {
  return dev || pathname.startsWith(TOOLS_SITE_PATH);
}
