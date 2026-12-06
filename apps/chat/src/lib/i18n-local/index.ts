/**
 * Strings of this app that the shared dictionaries (`@freedi/shared-i18n`) do
 * not have yet. They are laid over the shared dictionary per language, so a
 * key here wins. English needs no file: the English text is the key.
 */
import ar from './ar.json';
import de from './de.json';
import es from './es.json';
import fa from './fa.json';
import he from './he.json';
import nl from './nl.json';

export const localDictionaries: Record<string, Record<string, string>> = { ar, de, es, fa, he, nl };
