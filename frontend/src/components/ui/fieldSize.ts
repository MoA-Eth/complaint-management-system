import { createContext, useContext } from 'react';

/**
 * Staff screens are denser than the public form: there, hints, character counts and file
 * pickers use the body text size instead of the larger public one.
 */
export const CompactFieldsContext = createContext(false);

export const useCompactFields = () => useContext(CompactFieldsContext);

/** Hint and counter text: larger on the public form, body size on staff screens. */
export const smallTextClass = (compact: boolean) => (compact ? 'text-sm' : 'text-base sm:text-lg');
