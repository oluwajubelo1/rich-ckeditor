# CKEditor 5 build

The editor the admin uses for questions, explanations and study notes. It has the same plugins as the build the
admin installs today, but formulas are handled by our own plugin.

Formulas are saved as MathML, the way WIRIS saves them, so the phone app, the desktop app and the website keep
drawing them the way they do now. A few shapes differ where the phone app can't draw what WIRIS saves: growing
round brackets, isotopes, lines one under the other, boxes, hats and lines under, blanks between words, cosec, the
mark after sin or log, and the signs % $ & _ (`forPhones` in `normalise.js`).

A formula you don't edit keeps its MathML exactly as it was, unless the phone app can't show it properly: one pasted
from a web page, for example, shows as nothing. That one is rewritten when the text is opened or the formula is pasted
(`repair.js`), and only if it stays the same formula.

The toolbar's Math and Chemistry buttons (also under the names `mathType` and `chemType`, so the admin's toolbar
config works unchanged) open the formula window: a MathLive field with palettes and a LaTeX view. Double-click a
formula to change it. Formulas pasted as WIRIS pictures open there too, and stay pictures until they are changed.

## Build and test

```bash
npm install
npm run build      # writes build/ckeditor.js and build/formulas.js
npm test           # unit tests, plus editor tests that open build/ckeditor.js in Chrome
```

`build/formulas.js` shows saved formulas on pages without the editor, such as a list of questions, the way the
editor shows them. It is 21 KB, loads on its own and adds one global, `C54Formulas`:

- `showFormulas( element )` redraws every formula under the element.
- `watchFormulas( element )` does the same for formulas added later, and returns a function that stops it.

Formulas inside an editor (`.ck`) are left to the editor.

The editor tests need Chrome. If it is not in the usual place, set `CHROME_PATH`.

MathLive's fonts are inside `build/ckeditor.js`, so the editor loads no fonts from other servers.

## Formula code

`src/math/mathml/`:

- `to-latex.js` reads a saved formula (WIRIS MathML) into LaTeX for the formula window.
- `from-latex.js` turns LaTeX back into MathML with Temml.
- `normalise.js` rewrites that MathML into the shapes WIRIS saves and the phone app can draw. With `canonical: true`
  it also gives two formulas that draw the same the same text, which is how the checks below compare them.
- `repair.js` finds the saved formulas the phone app can't show properly and rewrites those.
- `symbols.js` holds the character tables.
- `display.js` builds what the editor shows for a saved formula. Chrome draws only MathML Core, so brackets saved
  as `<mfenced>`, line breaks, boxes, table lines and similar parts are rebuilt from parts it draws. Only MathML
  elements and display attributes are copied into the page. The saved formula is never changed.

`src/math/ui/`:

- `formulawindow.js` is the formula window and `palettes.js` its palettes (math, and chemistry first in
  chemistry mode). `sizechooser.js` is the grid where the rows and columns of a matrix are picked.
- `mathui.js` adds the toolbar buttons, double-click to edit, and the save of the window's LaTeX as MathML.
- `formulacommand.js` inserts, changes or removes the selected formula. `wirispicture.js` reads the MathML a WIRIS
  picture carries.

`src/math/formulaguard.js` protects formulas the editor can't place, such as a formula inside an image caption. A
field holding one opens read-only with a message, and saving gives back exactly what was loaded. A paste that would
lose a formula is refused.

`tools/centre-arrays-loader.cjs` is a build step that corrects MathLive's drawing of a bracket beside lines, such as the
curly bracket of a piecewise function. If a new MathLive draws them another way, the build stops there.

## Checks against real content

The checks read `tools/roundtrip/data/formula-fields.jsonl`: one saved field per line, as
`{ "source": "questions.question", "id": 123, "html": "<p>…</p>" }`. Git ignores that folder and `tools/roundtrip/reports/`,
because both hold question content. Never commit them.

```bash
# Opens every formula in the formula window and saves it again, then compares what it draws.
node tools/roundtrip/formulas.mjs [--limit 2000]

# Passes every formula through a real formula window field in Chrome (MathLive), saves it, and compares the result
# with saving the formula directly. Also counts formulas the field marks as unknown.
node tools/roundtrip/mathlive.mjs [--limit 2000]

# Opens every field in this editor and saves it, as an admin pressing save would. With --live, does the same in the
# editor the admin uses today (build/ckeditor.js from github.com/Richy8/mathtype_editor) and compares the two.
node tools/roundtrip/fields.mjs [--limit 2000] [--live path/to/live/ckeditor.js]
```

The live editor's MathType plugin asks wiris.net for its settings and for a picture of every formula. The check
answers those requests itself, so nothing is sent to WIRIS.
