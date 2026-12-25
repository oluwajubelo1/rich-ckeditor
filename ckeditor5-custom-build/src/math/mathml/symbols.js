export const GREEK = {
	'α': '\\alpha', 'β': '\\beta', 'γ': '\\gamma', 'δ': '\\delta', 'ε': '\\varepsilon', 'ϵ': '\\epsilon', 'ζ': '\\zeta',
	'η': '\\eta', 'θ': '\\theta', 'ϑ': '\\vartheta', 'ι': '\\iota', 'κ': '\\kappa', 'λ': '\\lambda', '\u03bc': '\\mu',
	'\u00b5': '\\mu', 'ν': '\\nu', 'ξ': '\\xi', 'π': '\\pi', 'ϖ': '\\varpi', 'ρ': '\\rho', 'ϱ': '\\varrho', 'σ': '\\sigma',
	'ς': '\\varsigma', 'τ': '\\tau', 'υ': '\\upsilon', 'φ': '\\varphi', 'ϕ': '\\phi', 'χ': '\\chi', 'ψ': '\\psi',
	'ω': '\\omega', 'Γ': '\\Gamma', '\u0394': '\\Delta', 'Θ': '\\Theta', 'Λ': '\\Lambda', 'Ξ': '\\Xi',
	'Π': '\\Pi', 'Σ': '\\Sigma', 'Υ': '\\Upsilon', 'Φ': '\\Phi', 'Ψ': '\\Psi', '\u03a9': '\\Omega', '\u2126': '\\Omega'
};

export const OPERATORS = {
	'×': '\\times', '÷': '\\div', '±': '\\pm', '∓': '\\mp', '⋅': '\\cdot', '·': '{\\char"B7}', '∙': '{\\char"2219}', '∗': '\\ast',
	'≤': '\\le', '⩽': '\\le', '≥': '\\ge', '⩾': '\\ge', '≠': '\\ne', '≈': '\\approx', '≊': '\\approxeq', '≡': '\\equiv',
	'∝': '\\propto', '∼': '\\sim', '~': '{\\char"7E}', '≅': '\\cong', '≪': '\\ll', '≫': '\\gg',
	'→': '\\rightarrow', '←': '\\leftarrow', '↔': '\\leftrightarrow', '⇒': '\\Rightarrow', '⇐': '\\Leftarrow',
	'⇔': '\\Leftrightarrow', '⟹': '\\Longrightarrow', '⟸': '\\Longleftarrow', '⟺': '\\Longleftrightarrow',
	'⟶': '\\longrightarrow', '⟵': '\\longleftarrow', '⇌': '\\rightleftharpoons', '⇋': '\\leftrightharpoons',
	'⇀': '\\rightharpoonup', '↽': '\\leftharpoondown', '↑': '\\uparrow', '↓': '\\downarrow', '↦': '\\mapsto',
	'∈': '\\in', '∉': '\\notin', '∋': '\\ni', '⊂': '\\subset', '⊃': '\\supset', '⊆': '\\subseteq', '⊇': '\\supseteq',
	'∪': '\\cup', '∩': '\\cap', '∅': '\\emptyset', '∞': '\\infty', '∑': '\\sum', '∏': '\\prod', '∫': '\\int',
	'∬': '\\iint', '∭': '\\iiint', '∮': '\\oint', '∂': '\\partial', '∇': '\\nabla', '∠': '\\angle', '△': '\\triangle',
	'∴': '\\therefore', '∵': '\\because', '⊥': '\\perp', '∥': '\\parallel', '∘': '\\circ', '°': '\\degree',
	'′': '\\prime', '″': '{\\char"2033}', '‴': '{\\char"2034}', '\'': '{\\char"27}', '…': '\\ldots', '⋯': '\\cdots', '⋮': '\\vdots', '⊗': '\\otimes',
	'⊕': '\\oplus', '∧': '\\wedge', '∨': '\\vee', '¬': '\\neg', '∀': '\\forall', '∃': '\\exists', '∄': '\\nexists',
	'%': '\\%', '#': '\\#', '$': '\\$', '&': '\\&', '{': '\\{', '}': '\\}', '_': '\\_', '^': '{\\char"5E}',
	'％': '\\%', '＄': '\\$', '＆': '\\&', '＿': '\\_',
	'\\': '\\backslash', '‖': '\\|', '⟨': '\\langle', '⟩': '\\rangle', '〈': '\\langle', '〉': '\\rangle',
	'⌊': '\\lfloor', '⌋': '\\rfloor', '⌈': '\\lceil', '⌉': '\\rceil', '−': '-', '∣': '{\\char"2223}', '√': '{\\char"221A}'
};

export const FUNCTION_NAMES = new Set( [
	'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'cosec', 'sinh', 'cosh', 'tanh', 'coth', 'arcsin', 'arccos', 'arctan',
	'log', 'ln', 'lg', 'exp', 'lim', 'max', 'min', 'sup', 'inf', 'det', 'gcd', 'deg', 'dim', 'ker', 'arg', 'Pr'
] );

// The phone app puts these signs in its LaTeX as they are, where they mean something else: the sign is lost, or the
// whole formula. Their full-width forms are ordinary characters there and look the same.
export const PHONE_SIGNS = new Map( [ [ '%', '％' ], [ '$', '＄' ], [ '&', '＆' ], [ '_', '＿' ] ] );

// A blank the phone app would trim away, kept by an invisible times on both sides.
export const KEPT_BLANK = '\u2062\u00a0\u2062';

// Words WIRIS saved with a function name as one symbol: Distance as D i s tan c e. These are all the ones in saved
// formulas. "cos t" is real maths, so cost counts only beside the words it was saved with.
export const WORDS_WITH_FUNCTION_NAMES = new RegExp( `(?:^|[^A-Za-z])(?:${ [
	'antilog', 'business', 'capacitance', 'constant', 'cosine', 'disintegrat', 'distance', 'logarithm', 'rectang',
	'resistance', 'resultant', 'simultaneous', 'since', 'standard', 'stands', 'substance', 'tangent', 'tanks', 'using',
	'(?:asset|estimated|the|to|total) +cost(?![a-z])', 'cost +(?:of|per|price|to)(?![a-z])'
].join( '|' ) })`, 'g' );

export const LIMIT_OPERATORS = new Set( [ '∑', '∏', '∐', '⋃', '⋂', '⨁', '⨂', 'lim', 'max', 'min', 'sup', 'inf' ] );

export const EXTENSIBLE_ARROWS = {
	'→': '\\xrightarrow', '⟶': '\\xrightarrow', '←': '\\xleftarrow', '⟵': '\\xleftarrow',
	'↔': '\\xleftrightarrow', '⟷': '\\xleftrightarrow', '⇒': '\\xRightarrow', '⟹': '\\xRightarrow',
	'⇐': '\\xLeftarrow', '⟸': '\\xLeftarrow', '⇔': '\\xLeftrightarrow', '⟺': '\\xLeftrightarrow',
	'⇌': '\\xrightleftharpoons', '⇋': '\\xleftrightharpoons', '⇀': '\\xrightharpoonup', '↽': '\\xleftharpoondown',
	'=': '\\xlongequal'
};

export const OVER_ACCENTS = {
	'¯': 'bar', '‾': 'bar', 'ˉ': 'bar', '_': 'bar', '̅': 'bar', '→': 'vec', '⃗': 'vec', '⟶': 'vec', '^': 'hat', 'ˆ': 'hat',
	'̂': 'hat', '˙': 'dot', '̇': 'dot', '¨': 'ddot', '̈': 'ddot', '~': 'tilde', '˜': 'tilde', '̃': 'tilde', 'ˇ': 'check',
	'´': 'acute', '`': 'grave', '˘': 'breve', '⏜': 'arc', '⌒': 'arc', '⏞': 'overbrace', '←': 'leftvec'
};

// Combining marks WIRIS sometimes saved inside a letter, such as x̄, and the LaTeX accent that draws each.
export const COMBINING_ACCENTS = {
	'\u0300': '\\grave', '\u0301': '\\acute', '\u0302': '\\hat', '\u0303': '\\tilde', '\u0304': '\\bar', '\u0305': '\\bar',
	'\u0306': '\\breve', '\u0307': '\\dot', '\u0308': '\\ddot', '\u030c': '\\check', '\u20d7': '\\vec'
};

export const UNDER_ACCENTS = { '¯': 'underline', '‾': 'underline', '_': 'underline', '̲': 'underline', '⏟': 'underbrace' };

export const FENCE_PAIRS = { '(': ')', '[': ']', '{': '}', '|': '|', '‖': '‖', '⟨': '⟩', '〈': '〉', '⌊': '⌋', '⌈': '⌉' };

export const DELIMITERS = {
	'(': '(', ')': ')', '[': '[', ']': ']', '{': '\\{', '}': '\\}', '|': '|', '‖': '\\|', '⟨': '\\langle',
	'⟩': '\\rangle', '〈': '\\langle', '〉': '\\rangle', '⌊': '\\lfloor', '⌋': '\\rfloor', '⌈': '\\lceil',
	'⌉': '\\rceil', '/': '/', '\\': '\\backslash', '': '.'
};

// Characters that MathML uses for layout only; they render as nothing.
export const INVISIBLE = /[\u2061-\u2064\u200b\u00ad\ufeff\ufe0e\ufe0f]/g;

const ALPHANUMERIC_RANGES = [
	[ 0x1D400, 'bold', 'A' ], [ 0x1D41A, 'bold', 'a' ], [ 0x1D434, 'italic', 'A' ], [ 0x1D44E, 'italic', 'a' ],
	[ 0x1D468, 'bold-italic', 'A' ], [ 0x1D482, 'bold-italic', 'a' ], [ 0x1D49C, 'script', 'A' ],
	[ 0x1D4B6, 'script', 'a' ], [ 0x1D504, 'fraktur', 'A' ], [ 0x1D51E, 'fraktur', 'a' ],
	[ 0x1D538, 'double-struck', 'A' ], [ 0x1D552, 'double-struck', 'a' ], [ 0x1D5A0, 'sans-serif', 'A' ],
	[ 0x1D5BA, 'sans-serif', 'a' ], [ 0x1D670, 'monospace', 'A' ], [ 0x1D68A, 'monospace', 'a' ]
];

// Letters Unicode already had before the maths alphabets, so those alphabets skip them.
const ALPHANUMERIC_HOLES = {
	0x210E: [ 'italic', 'h' ], 0x2102: [ 'double-struck', 'C' ], 0x210D: [ 'double-struck', 'H' ],
	0x2115: [ 'double-struck', 'N' ], 0x2119: [ 'double-struck', 'P' ], 0x211A: [ 'double-struck', 'Q' ],
	0x211D: [ 'double-struck', 'R' ], 0x2124: [ 'double-struck', 'Z' ], 0x212C: [ 'script', 'B' ], 0x2130: [ 'script', 'E' ],
	0x2131: [ 'script', 'F' ], 0x210B: [ 'script', 'H' ], 0x2110: [ 'script', 'I' ], 0x2112: [ 'script', 'L' ],
	0x2133: [ 'script', 'M' ], 0x211B: [ 'script', 'R' ], 0x212F: [ 'script', 'e' ], 0x210A: [ 'script', 'g' ],
	0x2134: [ 'script', 'o' ], 0x212D: [ 'fraktur', 'C' ], 0x210C: [ 'fraktur', 'H' ], 0x2111: [ 'fraktur', 'I' ],
	0x211C: [ 'fraktur', 'R' ], 0x2128: [ 'fraktur', 'Z' ]
};

const GREEK_ALPHANUMERIC = [
	[ 0x1D6A8, 'bold' ], [ 0x1D6E2, 'italic' ], [ 0x1D71C, 'bold-italic' ]
];
const GREEK_ORDER = 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡϴΣΤΥΦΧΨΩ∇αβγδεζηθικλμνξοπρςστυφχψω∂ϵϑϰϕϱϖ';

export function splitAlphanumeric( char ) {
	const point = char.codePointAt( 0 );

	if ( ALPHANUMERIC_HOLES[ point ] ) {
		const [ variant, base ] = ALPHANUMERIC_HOLES[ point ];

		return { char: base, variant };
	}

	for ( const [ start, variant, first ] of ALPHANUMERIC_RANGES ) {
		if ( point >= start && point < start + 26 ) {
			return { char: String.fromCharCode( first.charCodeAt( 0 ) + point - start ), variant };
		}
	}

	if ( point >= 0x1D7CE && point <= 0x1D7FF ) {
		const offset = ( point - 0x1D7CE ) % 10;
		const variant = [ 'bold', 'double-struck', 'sans-serif', 'sans-serif-bold', 'monospace' ][ Math.floor( ( point - 0x1D7CE ) / 10 ) ];

		return { char: String( offset ), variant };
	}

	for ( const [ start, variant ] of GREEK_ALPHANUMERIC ) {
		if ( point >= start && point < start + GREEK_ORDER.length ) {
			return { char: GREEK_ORDER[ point - start ], variant };
		}
	}

	return null;
}
