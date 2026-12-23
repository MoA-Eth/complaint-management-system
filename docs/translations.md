# Translating the public pages

The public pages (start page, complaint and tip-off forms, confirmation, status check) are in the
six federal working languages: English, Amharic (አማርኛ), Afaan Oromoo, Tigrinya (ትግርኛ), Somali
(Soomaali) and Afar (Qafaraf). Staff screens and SMS replies stay in English and Amharic.

Afaan Oromoo, Tigrinya and Somali start from a machine draft that a native speaker must review;
Afar is not translated yet. Anything not translated shows in English.

## Round trip

1. A developer runs `npm run i18n:export` in `frontend/`. It writes `translations.csv`: one row per
   string, with columns for English and each language.
2. Translators open it in Excel or LibreOffice, fill in or correct their language's column, and
   save it as CSV (UTF-8).
3. The developer runs `npm run i18n:import` (or `npm run i18n:import -- path/to/file.csv`), checks
   the pages, and commits the updated `frontend/src/i18n/locales/*.json`.

## Rules for translators

- Keep everything in double curly braces exactly as it is, for example `{{date}}`, `{{count, number}}`
  or `{{name}}`. The page puts a value there. The import skips a row whose braces changed.
- Leave a cell empty if you are not sure; the page shows English there.
- Rows ending in `_one` and `_other` are the singular and plural of the same sentence.
- Keep “EthicsPoint” as it is (the service's name).

## Category and department names

These are data, not text in the files. An administrator enters them under Settings → Complaint
categories and Settings → Organisation structure, in the “Names in other federal languages” fields.
