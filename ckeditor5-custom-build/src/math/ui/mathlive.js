import { MathfieldElement, convertLatexToMarkup } from 'mathlive';

// Its rules for drawing formulas outside the editing field, and the maths fonts, which the build inlines.
import 'mathlive/static.css';

// MathLive would otherwise fetch fonts and sounds from folders next to the page, which the admin doesn't have.
MathfieldElement.fontsDirectory = null;
MathfieldElement.soundsDirectory = null;
MathfieldElement.keypressSound = null;
MathfieldElement.plonkSound = null;

export { MathfieldElement, convertLatexToMarkup };
