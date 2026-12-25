// What the formula window's palettes insert. In the LaTeX, #0 is the selection or an empty box, #@ the selection or
// whatever sits just before the cursor (as when typing ^), and #? an empty box.
//
// Every item has to save as MathML the apps can draw: tests/palettes.test.mjs saves each one.

const FACE_BOX = '{\\color{#9aa0a6}\\square}';

const item = ( insert, title, face ) => ( { insert, title, face: face || insert } );
const symbol = ( insert, title ) => item( insert, title );
const action = ( command, title, face ) => ( { command, title, face } );

const GREEK_LOWER = [
	[ '\\alpha', 'alpha' ], [ '\\beta', 'beta' ], [ '\\gamma', 'gamma' ], [ '\\delta', 'delta' ], [ '\\epsilon', 'epsilon' ],
	[ '\\varepsilon', 'epsilon, curly' ], [ '\\zeta', 'zeta' ], [ '\\eta', 'eta' ], [ '\\theta', 'theta' ],
	[ '\\vartheta', 'theta, curly' ], [ '\\iota', 'iota' ], [ '\\kappa', 'kappa' ], [ '\\lambda', 'lambda' ], [ '\\mu', 'mu' ],
	[ '\\nu', 'nu' ], [ '\\xi', 'xi' ], [ 'o', 'omicron' ], [ '\\pi', 'pi' ], [ '\\varpi', 'pi, curly' ], [ '\\rho', 'rho' ],
	[ '\\sigma', 'sigma' ], [ '\\varsigma', 'sigma, final' ], [ '\\tau', 'tau' ], [ '\\upsilon', 'upsilon' ], [ '\\phi', 'phi' ],
	[ '\\varphi', 'phi, curly' ], [ '\\chi', 'chi' ], [ '\\psi', 'psi' ], [ '\\omega', 'omega' ]
];

const GREEK_UPPER = [
	[ '\\Gamma', 'Gamma' ], [ '\\Delta', 'Delta' ], [ '\\Theta', 'Theta' ], [ '\\Lambda', 'Lambda' ], [ '\\Xi', 'Xi' ],
	[ '\\Pi', 'Pi' ], [ '\\Sigma', 'Sigma' ], [ '\\Upsilon', 'Upsilon' ], [ '\\Phi', 'Phi' ], [ '\\Psi', 'Psi' ],
	[ '\\Omega', 'Omega' ]
];

const matrix = ( rows, columns, open, close ) => {
	const cells = Array.from( { length: rows }, ( _, row ) =>
		Array.from( { length: columns }, ( __, column ) => row || column ? '#?' : '#0' ).join( '&' ) );
	const table = `\\begin{matrix}${ cells.join( '\\\\' ) }\\end{matrix}`;

	return open ? `\\left${ open }${ table }\\right${ close }` : table;
};

// A matrix whose rows and columns are picked when its button is pressed, as in WIRIS.
const sizedMatrix = ( title, open, close ) => ( {
	insertSized: ( rows, columns ) => matrix( rows, columns, open, close ),
	title,
	face: matrix( 2, 2, open, close )
} );

const CURLY_LEFT = item( '\\left\\{\\begin{array}{l}#0\\\\#?\\end{array}\\right.', 'Cases (curly bracket on the left)' );
const CURLY_RIGHT = item( '\\left.\\begin{array}{l}#0\\\\#?\\end{array}\\right\\}', 'Curly bracket on the right' );

export const MATH_PALETTES = [
	{
		id: 'common',
		label: 'Common',
		items: [
			item( '\\frac{#0}{#?}', 'Fraction' ),
			item( '#@^{#?}', 'Power' ),
			item( '#@_{#?}', 'Subscript' ),
			item( '\\sqrt{#0}', 'Square root' ),
			item( '\\left(#0\\right)', 'Brackets' ),
			symbol( '\\times', 'Times' ),
			symbol( '\\div', 'Divided by' ),
			symbol( '\\pm', 'Plus or minus' ),
			symbol( '\\neq', 'Not equal to' ),
			symbol( '\\approx', 'Approximately equal to' ),
			symbol( '\\le', 'Less than or equal to' ),
			symbol( '\\ge', 'Greater than or equal to' ),
			symbol( '\\degree', 'Degree' ),
			symbol( '\\pi', 'pi' ),
			symbol( '\\theta', 'theta' ),
			symbol( '\\angle', 'Angle' ),
			symbol( '\\triangle', 'Triangle' ),
			symbol( '\\Rightarrow', 'Implies' ),
			symbol( '\\therefore', 'Therefore' ),
			symbol( '\\%', 'Percent' ),
			symbol( '\\infty', 'Infinity' )
		]
	},
	{
		id: 'fractions',
		label: 'Fractions',
		items: [
			item( '\\frac{#0}{#?}', 'Fraction' ),
			item( '\\nicefrac{#0}{#?}', 'Slanted fraction' ),
			item( '#?\\frac{#?}{#?}', 'Mixed number' ),
			item( '\\binom{#0}{#?}', 'Combination (n over r)' ),
			item( '\\sqrt{#0}', 'Square root' ),
			item( '\\sqrt[3]{#0}', 'Cube root' ),
			item( '\\sqrt[#?]{#0}', 'Root' ),
			symbol( '/', 'Slash' )
		]
	},
	{
		id: 'scripts',
		label: 'Scripts',
		items: [
			item( '#@^{#?}', 'Power' ),
			item( '#@_{#?}', 'Subscript' ),
			item( '#@_{#?}^{#?}', 'Subscript and power' ),
			item( '{}_{#?}^{#?}#0', 'Scripts before (isotope)' ),
			item( '#@^{2}', 'Squared' ),
			item( '#@^{3}', 'Cubed' ),
			item( '#@^{-1}', 'Inverse' ),
			item( 'e^{#?}', 'e to the power' ),
			item( '10^{#?}', 'Ten to the power' ),
			item( '\\overset{#?}{#0}', 'Something above' ),
			item( '\\underset{#?}{#0}', 'Something below' ),
			symbol( '\\prime', 'Prime' )
		]
	},
	{
		id: 'brackets',
		label: 'Brackets',
		items: [
			item( '\\left(#0\\right)', 'Round brackets' ),
			item( '\\left[#0\\right]', 'Square brackets' ),
			item( '\\left\\{#0\\right\\}', 'Curly brackets' ),
			item( '\\left|#0\\right|', 'Absolute value' ),
			item( '\\left\\|#0\\right\\|', 'Double bars' ),
			item( '\\left\\langle #0\\right\\rangle', 'Angle brackets' ),
			item( '\\left\\lfloor #0\\right\\rfloor', 'Floor' ),
			item( '\\left\\lceil #0\\right\\rceil', 'Ceiling' ),
			CURLY_LEFT,
			CURLY_RIGHT,
			item( '\\left(#0\\right.', 'Opening bracket only' ),
			item( '\\left.#0\\right)', 'Closing bracket only' )
		]
	},
	{
		id: 'matrices',
		label: 'Matrices',
		items: [
			sizedMatrix( 'Matrix with round brackets', '(', ')' ),
			sizedMatrix( 'Matrix with square brackets', '[', ']' ),
			sizedMatrix( 'Matrix with curly brackets', '\\{', '\\}' ),
			sizedMatrix( 'Matrix with bars (determinant)', '|', '|' ),
			sizedMatrix( 'Table without brackets' ),
			item( matrix( 1, 2, '(', ')' ), 'Row with round brackets' ),
			item( matrix( 2, 1, '(', ')' ), 'Column with round brackets' ),
			item( matrix( 1, 2, '[', ']' ), 'Row with square brackets' ),
			item( matrix( 2, 1, '[', ']' ), 'Column with square brackets' ),
			CURLY_LEFT,
			CURLY_RIGHT,
			item( '\\left\\{\\begin{array}{ll}#0&#?\\\\#?&#?\\end{array}\\right.', 'Piecewise function (values and conditions)' ),
			item( '\\begin{array}{l}#0\\\\#?\\end{array}', 'Lines, one under the other' ),
			item( '\\begin{array}{c|c}#0&#?\\\\#?&#?\\end{array}', 'Table with a line between columns' ),
			// The field can't draw a line under a row (\hline); the editor shows it once the formula is saved. The button
			// underlines the first row instead, as MathLive can't draw \hline either.
			item( '\\begin{array}{c|c}#0&#?\\\\\\hline #?&#?\\end{array}', 'Table with a line under the first row (shown after saving)',
				'\\begin{array}{c|c}\\underline{#0}&\\underline{#?}\\\\#?&#?\\end{array}' ),
			action( 'addRowAfter', 'Add a row below', '\\begin{matrix}\\blacksquare\\\\\\square\\end{matrix}' ),
			action( 'addColumnAfter', 'Add a column to the right', '\\begin{matrix}\\blacksquare&\\square\\end{matrix}' ),
			action( 'removeRow', 'Remove this row', '\\begin{matrix}\\blacksquare\\\\\\times\\end{matrix}' ),
			action( 'removeColumn', 'Remove this column', '\\begin{matrix}\\blacksquare&\\times\\end{matrix}' )
		]
	},
	{
		id: 'calculus',
		label: 'Calculus',
		items: [
			// WIRIS drew these limits above and below, as \limits does.
			item( '\\sum\\limits_{#?}^{#?}#?', 'Sum with limits', '\\sum\\limits_{\\placeholder{}}^{\\placeholder{}}' ),
			item( '\\sum #?', 'Sum', '\\sum' ),
			item( '\\prod\\limits_{#?}^{#?}#?', 'Product with limits', '\\prod\\limits_{\\placeholder{}}^{\\placeholder{}}' ),
			item( '\\int_{#?}^{#?}#?', 'Integral with limits', '\\int_{\\placeholder{}}^{\\placeholder{}}' ),
			item( '\\int #?', 'Integral', '\\int' ),
			item( '\\iint #?', 'Double integral', '\\iint' ),
			item( '\\oint #?', 'Contour integral', '\\oint' ),
			// MathLive's own upright d: after \mathrm{d}, the letter typed next would be upright too. Saved as \mathrm{d}.
			symbol( '\\differentialD', 'Differential d' ),
			item( '\\frac{\\differentialD #?}{\\differentialD #?}', 'Derivative' ),
			item( '\\frac{\\partial #?}{\\partial #?}', 'Partial derivative' ),
			symbol( '\\partial', 'Partial' ),
			symbol( '\\nabla', 'Nabla' ),
			item( '\\lim\\limits_{#?\\to #?}#?', 'Limit', '\\lim\\limits_{\\placeholder{}\\to\\placeholder{}}' ),
			item( '\\lim\\limits_{x\\to\\infty}', 'Limit as x tends to infinity' ),
			symbol( '\\to', 'Tends to' ),
			symbol( '\\infty', 'Infinity' )
		]
	},
	{
		id: 'functions',
		label: 'Functions',
		items: [
			symbol( '\\sin', 'sine' ),
			symbol( '\\cos', 'cosine' ),
			symbol( '\\tan', 'tangent' ),
			symbol( '\\cot', 'cotangent' ),
			symbol( '\\sec', 'secant' ),
			symbol( '\\csc', 'cosecant' ),
			item( '\\sin^{-1}', 'inverse sine' ),
			item( '\\cos^{-1}', 'inverse cosine' ),
			item( '\\tan^{-1}', 'inverse tangent' ),
			item( '\\sin^{2}', 'sine squared' ),
			item( '\\cos^{2}', 'cosine squared' ),
			symbol( '\\log', 'log' ),
			item( '\\log_{#?}', 'log to a base' ),
			symbol( '\\ln', 'natural log' ),
			symbol( '\\exp', 'exponential' ),
			symbol( '\\max', 'maximum' ),
			symbol( '\\min', 'minimum' )
		]
	},
	{
		id: 'greek',
		label: 'Greek',
		items: [ ...GREEK_LOWER, ...GREEK_UPPER ].map( ( [ insert, title ] ) => symbol( insert, title ) )
	},
	{
		id: 'operators',
		label: 'Operators',
		items: [
			symbol( '+', 'Plus' ),
			symbol( '-', 'Minus' ),
			symbol( '\\times', 'Times' ),
			symbol( '\\div', 'Divided by' ),
			symbol( '\\pm', 'Plus or minus' ),
			symbol( '\\mp', 'Minus or plus' ),
			symbol( '\\cdot', 'Dot' ),
			symbol( '\\ast', 'Asterisk' ),
			symbol( '\\circ', 'Ring (composition)' ),
			symbol( '=', 'Equals' ),
			symbol( '\\neq', 'Not equal to' ),
			symbol( '\\approx', 'Approximately equal to' ),
			symbol( '\\approxeq', 'Approximately equal to, with a line' ),
			symbol( '\\cong', 'Congruent to' ),
			symbol( '\\equiv', 'Identical to' ),
			symbol( '\\sim', 'Similar to' ),
			symbol( '\\propto', 'Proportional to' ),
			symbol( '<', 'Less than' ),
			symbol( '>', 'Greater than' ),
			symbol( '\\le', 'Less than or equal to' ),
			symbol( '\\ge', 'Greater than or equal to' ),
			symbol( '\\ll', 'Much less than' ),
			symbol( '\\gg', 'Much greater than' ),
			symbol( '\\in', 'Element of' ),
			symbol( '\\notin', 'Not an element of' ),
			symbol( '\\subset', 'Subset of' ),
			symbol( '\\subseteq', 'Subset of or equal to' ),
			symbol( '\\supset', 'Superset of' ),
			symbol( '\\cup', 'Union' ),
			symbol( '\\cap', 'Intersection' ),
			symbol( '\\setminus', 'Set minus' ),
			symbol( '\\oplus', 'Circled plus' ),
			symbol( '\\otimes', 'Circled times' ),
			symbol( '\\wedge', 'And' ),
			symbol( '\\vee', 'Or' ),
			symbol( '\\neg', 'Not' ),
			symbol( '\\perp', 'Perpendicular to' ),
			symbol( '\\parallel', 'Parallel to' ),
			symbol( '\\therefore', 'Therefore' ),
			symbol( '\\because', 'Because' ),
			item( '\\,', 'Thin space', 'a\\,b' ),
			item( '\\;', 'Wider space', 'a\\;b' ),
			item( '\\quad', 'Wide space', 'a\\quad b' )
		]
	},
	{
		id: 'arrows',
		label: 'Arrows',
		items: [
			symbol( '\\rightarrow', 'Right arrow' ),
			symbol( '\\leftarrow', 'Left arrow' ),
			symbol( '\\leftrightarrow', 'Left and right arrow' ),
			symbol( '\\Rightarrow', 'Implies' ),
			symbol( '\\Leftarrow', 'Is implied by' ),
			symbol( '\\Leftrightarrow', 'If and only if' ),
			symbol( '\\longrightarrow', 'Long right arrow' ),
			symbol( '\\Longrightarrow', 'Long implies' ),
			symbol( '\\uparrow', 'Up arrow' ),
			symbol( '\\downarrow', 'Down arrow' ),
			symbol( '\\rightleftharpoons', 'Equilibrium' ),
			symbol( '\\rightharpoonup', 'Harpoon' ),
			symbol( '\\mapsto', 'Maps to' ),
			item( '\\xrightarrow{#?}', 'Arrow with something above' ),
			item( '\\xrightarrow[#?]{#?}', 'Arrow with something above and below' ),
			item( '\\xleftarrow{#?}', 'Left arrow with something above' )
		]
	},
	{
		id: 'accents',
		label: 'Accents',
		items: [
			item( '\\bar{#0}', 'Bar (mean)' ),
			item( '\\overline{#0}', 'Line over' ),
			item( '\\underline{#0}', 'Line under' ),
			item( '\\vec{#0}', 'Vector arrow' ),
			item( '\\overrightarrow{#0}', 'Arrow over' ),
			item( '\\hat{#0}', 'Hat' ),
			item( '\\tilde{#0}', 'Tilde' ),
			item( '\\dot{#0}', 'Dot over' ),
			item( '\\ddot{#0}', 'Two dots over' ),
			item( '\\overgroup{#0}', 'Arc over' ),
			item( '\\overbrace{#0}^{#?}', 'Brace over' ),
			item( '\\underbrace{#0}_{#?}', 'Brace under' ),
			item( '\\boxed{#0}', 'Box' ),
			item( '\\cancel{#0}', 'Cross out' ),
			item( '\\enclose{horizontalstrike}{#0}', 'Strike through' )
		]
	},
	{
		id: 'symbols',
		label: 'Symbols',
		items: [
			symbol( '\\infty', 'Infinity' ),
			symbol( '\\emptyset', 'Empty set' ),
			symbol( '\\forall', 'For all' ),
			symbol( '\\exists', 'There exists' ),
			symbol( '\\mathbb{R}', 'Real numbers' ),
			symbol( '\\mathbb{N}', 'Natural numbers' ),
			symbol( '\\mathbb{Z}', 'Integers' ),
			symbol( '\\mathbb{Q}', 'Rational numbers' ),
			symbol( '\\%', 'Percent' ),
			symbol( '\\#', 'Hash' ),
			symbol( '\\$', 'Dollar' ),
			symbol( '\\&', 'Ampersand' ),
			symbol( '\\hbar', 'h bar' ),
			symbol( '\\ell', 'Script l' ),
			symbol( '\\ldots', 'Dots' ),
			symbol( '\\cdots', 'Centred dots' ),
			symbol( '\\vdots', 'Vertical dots' ),
			item( '\\_\\_\\_\\_', 'Blank to fill in', '\\_\\_\\_\\_' ),
			action( 'text', 'Type words (press again to go back to maths)', '\\text{Abc}' ),
			item( '\\mathbf{#0}', 'Bold', '\\mathbf{Ab}' ),
			item( '\\mathrm{#0}', 'Upright', '\\mathrm{Ab}' ),
			item( '\\mathit{#0}', 'Italic', '\\mathit{Ab}' )
		]
	}
];

export const CHEMISTRY_PALETTE = {
	id: 'chemistry',
	label: 'Chemistry',
	items: [
		symbol( '\\rightarrow', 'Reaction arrow' ),
		symbol( '\\rightleftharpoons', 'Equilibrium' ),
		symbol( '\\leftarrow', 'Reverse arrow' ),
		symbol( '\\leftrightarrow', 'Resonance arrow' ),
		item( '\\xrightarrow{#?}', 'Condition above the arrow' ),
		item( '\\xrightarrow[#?]{#?}', 'Conditions above and below the arrow' ),
		item( '\\xrightleftharpoons[#?]{#?}', 'Equilibrium with conditions' ),
		// Chemistry formulas draw letters upright, so the faces do too.
		item( '#@_{(s)}', 'Solid (s)', '#@_{(\\mathrm{s})}' ),
		item( '#@_{(l)}', 'Liquid (l)', '#@_{(\\mathrm{l})}' ),
		item( '#@_{(g)}', 'Gas (g)', '#@_{(\\mathrm{g})}' ),
		item( '#@_{(aq)}', 'Aqueous (aq)', '#@_{(\\mathrm{aq})}' ),
		item( '#@^{+}', 'Charge +' ),
		item( '#@^{-}', 'Charge −' ),
		item( '#@^{2+}', 'Charge 2+' ),
		item( '#@^{2-}', 'Charge 2−' ),
		item( '#@^{3+}', 'Charge 3+' ),
		item( '#@^{3-}', 'Charge 3−' ),
		item( '#@^{#?}', 'Other charge' ),
		item( '#@_{#?}', 'Number of atoms' ),
		item( '{}_{#?}^{#?}#0', 'Isotope (mass and atomic numbers)' ),
		symbol( '\\cdot', 'Hydrate dot' ),
		symbol( '\\uparrow', 'Gas given off' ),
		symbol( '\\downarrow', 'Precipitate' ),
		symbol( '\\Delta', 'Heat' ),
		symbol( '\\degree', 'Degree' ),
		item( '\\left[#0\\right]', 'Concentration' ),
		item( 'e^{-}', 'Electron', '\\mathrm{e}^{-}' ),
		symbol( '+', 'Plus' ),
		symbol( '\\times', 'Times' ),
		item( '\\frac{#0}{#?}', 'Fraction' )
	]
};

// Typing a function name sets it upright, as WIRIS did, at the start of a word only. MathLive's own list also turns
// words into symbols, even inside other words ("Score" into Sc∨e, "number" into ν mber), which WIRIS never did, so
// letters typed in a math formula otherwise stay as typed.
const WORD_START = 'nothing+digit+function+frac+surd+binop+relop+punct+array+openfence+closefence+space';
const FUNCTION_NAMES = [
	'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'cosec', 'sinh', 'cosh', 'tanh', 'arcsin', 'arccos', 'arctan',
	'log', 'ln', 'lg', 'exp', 'lim', 'max', 'min', 'det', 'gcd'
];

// How words that start with one of those names go on, so that seconds stays a word and doesn't become sec onds. These are
// the ones our content uses. "cost" is left out because it is also cos t; the save step looks at the words around it.
const WORD_BEGINNINGS = [
	'since', 'singl', 'cosin', 'cosme', 'costs', 'tange', 'tanni', 'tanks', 'cotto', 'secon', 'secti', 'secto', 'secur', 'secs',
	'logari', 'logic', 'expan', 'expe', 'expl', 'expo', 'expr', 'limes', 'limit', 'maxim', 'miner', 'minim', 'minin', 'minor',
	'mins', 'minus', 'minut', 'detai', 'detec', 'deter', 'degre'
];

export const MATH_SHORTCUTS = {
	...Object.fromEntries( FUNCTION_NAMES.map( name => [ name, { after: WORD_START, value: `\\${ name }` } ] ) ),
	...Object.fromEntries( WORD_BEGINNINGS.map( letters => [ letters, { after: WORD_START, value: letters } ] ) ),
	sqrt: { after: WORD_START, value: '\\sqrt{#?}' },
	deg: { after: 'digit+space', value: '\\degree' },
	'xx': '\\times',
	'*': '\\cdot',
	'+-': '\\pm',
	'!=': '\\ne',
	'>=': '\\ge',
	'<=': '\\le',
	'~~': '\\approx',
	'->': '\\to',
	'-->': '\\longrightarrow',
	'<--': '\\longleftarrow',
	'=>': '\\Rightarrow',
	'<=>': '\\iff',
	'<->': '\\leftrightarrow',
	'...': '\\ldots',
	"''": '^{\\doubleprime}',
	'%': '\\%',
	'&': '\\&',
	'$': '\\$'
};

// Typed in a chemistry formula, letters are element symbols, so only the arrow shortcuts stay.
export const CHEMISTRY_SHORTCUTS = {
	'->': '\\rightarrow',
	'<-': '\\leftarrow',
	'<->': '\\leftrightarrow',
	'<=>': '\\rightleftharpoons',
	'=>': '\\Rightarrow'
};

/**
 * The LaTeX that draws an item on its palette button.
 *
 * @param {{ face: string }} paletteItem
 * @returns {string}
 */
export function faceLatex( paletteItem ) {
	// MathLive draws no empty boxes outside an editing field, so the faces show grey squares instead.
	return paletteItem.face.replace( /#[0@?]|\\placeholder\{\}/g, FACE_BOX );
}

/**
 * The LaTeX an item adds to a formula when nothing is selected, as the save tests see it.
 *
 * @param {{ insert?: string }} paletteItem
 * @returns {string | null}
 */
export function insertedLatex( paletteItem ) {
	return paletteItem.insert ? paletteItem.insert.replace( /#[0@?]/g, '\\placeholder{}' ) : null;
}
