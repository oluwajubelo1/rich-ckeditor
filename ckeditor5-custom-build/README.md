# CKEditor 5 build

The editor the admin uses for questions, explanations and study notes. It has the same plugins as the build the
admin installs today, but formulas are handled by our own plugin.

Formulas are saved as MathML, the way WIRIS saves them, so the phone app, the desktop app and the website keep
drawing them the way they do now. A formula you open and save without editing keeps its MathML exactly as it was.

## Build and test

```bash
npm install
npm run build      # writes build/ckeditor.js
npm test           # unit tests, plus editor tests that open build/ckeditor.js in Chrome
```

The editor tests need Chrome. If it is not in the usual place, set `CHROME_PATH`.

## Formula code

`src/math/mathml/`:

- `to-latex.js` reads a saved formula (WIRIS MathML) into LaTeX for the formula window.
- `from-latex.js` turns LaTeX back into MathML with Temml.
- `normalise.js` rewrites that MathML into the shapes WIRIS saves and the phone app can draw. With `canonical: true`
  it also gives two formulas that draw the same the same text, which is how the checks below compare them.
- `symbols.js` holds the character tables.

## Checks against real content

Both checks read `tools/roundtrip/data/formula-fields.jsonl`: one saved field per line, as
`{ "source": "questions.question", "id": 123, "html": "<p>…</p>" }`. Git ignores that folder and `tools/roundtrip/reports/`,
because both hold question content. Never commit them.

```bash
# Opens every formula in the formula window and saves it again, then compares what it draws.
node tools/roundtrip/formulas.mjs [--limit 2000]

# Opens every field in this editor and saves it, as an admin pressing save would. With --live, does the same in the
# editor the admin uses today (build/ckeditor.js from github.com/Richy8/mathtype_editor) and compares the two.
node tools/roundtrip/fields.mjs [--limit 2000] [--live path/to/live/ckeditor.js]
```

The live editor's MathType plugin asks wiris.net for its settings and for a picture of every formula. The check
answers those requests itself, so nothing is sent to WIRIS.
