// Preview banner for the CPN review round. Remove (or set PREVIEW to false) when the
// tool is published at its permanent address.

export const PREVIEW = true;

/**
 * Where reviewers send feedback: an https form/survey URL or a `mailto:` address.
 * null shows the banner without a link.
 */
export const FEEDBACK_URL: string | null = null;

/** Only https and mailto links are rendered. */
export function feedbackHref(url: string | null): string | null {
  if (!url) return null;
  return /^(https:\/\/|mailto:)/i.test(url) ? url : null;
}
