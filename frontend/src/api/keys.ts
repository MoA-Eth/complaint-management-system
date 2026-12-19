/**
 * Query keys shared with code on the public start page (the query client). Kept apart from the
 * hooks so importing a key does not pull the staff API code into the first download.
 */
export const ME_KEY = ['auth', 'me'] as const;
