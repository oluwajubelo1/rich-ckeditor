import { CHEMISTRY_CLASS, MATHML_NAMESPACE, escapeAttribute } from './markup.js';
import { FUNCTION_NAMES, INVISIBLE, PHONE_SIGNS, WORDS_WITH_FUNCTION_NAMES, splitAlphanumeric } from './symbols.js';

const TOKENS = new Set( [ 'mi', 'mn', 'mo', 'mtext', 'ms' ] );
const SCRIPTED = new Set( [ 'mfrac', 'msup', 'msub', 'msubsup', 'munder', 'mover', 'munderover', 'mroot' ] );
const SUBSUP = new Set( [ 'msub', 'msup', 'msubsup' ] );
const UNDEROVER = new Set( [ 'munder', 'mover', 'munderover' ] );
const SELF_CLOSING = new Set( [ 'mspace', 'mprescripts', 'none' ] );
const OPENING_FENCES = new Set( Array.from( '([{|‖⟨〈⌊⌈' ) );
const CLOSING_FENCES = new Set( Array.from( ')]}|‖⟩〉⌋⌉' ) );
const FENCES = new Set( [ ...OPENING_FENCES, ...CLOSING_FENCES ] );

// Temml draws accents with different characters from the ones WIRIS saved.
const ACCENT_SHAPES = { '\u203e': '\u00af', '\u02c9': '\u00af', '\u02c6': '^', '\u02dc': '~', '\u23e0': '\u23dc', '\u20d7': '\u2192' };

// What Temml draws above a letter for each combining mark's LaTeX accent, after ACCENT_SHAPES.
const COMBINING_SHAPES = {
	'\u0300': '`', '\u0301': '\u00b4', '\u0302': '^', '\u0303': '~', '\u0304': '\u00af', '\u0305': '\u00af', '\u0306': '\u02d8',
	'\u0307': '\u02d9', '\u0308': '\u00a8', '\u030c': '\u02c7', '\u20d7': '\u2192'
};

const NAMED_WIDTHS = {
	veryverythinmathspace: 0.0556, verythinmathspace: 0.1111, thinmathspace: 0.1667, mediummathspace: 0.2222,
	thickmathspace: 0.2778, verythickmathspace: 0.3333, veryverythickmathspace: 0.3889
};

const ASCII_WHITESPACE = /^[ \t\n\r]+|[ \t\n\r]+$/g;
const SPACE_ONLY = /^[\s\u00a0\u2000-\u200a\u202f\u205f\u3000]+$/u;
const LETTER_OR_DIGIT = /^[\p{L}\p{N}]$/u;
const GREEK_CAPITAL = /^[\u0391-\u03a9]$/;
// Letters a single-character <mi> draws in italic; mathvariant normal or italic changes nothing for others.
const AUTO_ITALIC = /^[A-Za-z\u0131\u0237\u0391-\u03a9\u03b1-\u03c9\u03d1\u03d5\u03d6\u03f0\u03f1\u03f4\u03f5\u2202\u2207]$/;
const LATIN_LETTER = /^[A-Za-z]$/;
const ITALIC_MARK = 'c54-italic';
const PHONE_ROWS = new Set( [ 'math', 'mrow', 'mtd', 'msqrt', 'menclose', 'mphantom', 'mstyle' ] );
const BOX_STYLE = 'border:1px solid;padding:0.1em 0.2em';
// Signs and function names the phone app puts space beside itself.
const PHONE_SPACES = /^(?![∞∠])[\p{Sm}⇌*,:;-]$/u;
const PHONE_FUNCTIONS = new Set( [
	'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'cosec', 'sinh', 'cosh', 'tanh', 'coth', 'log', 'ln'
] );
const PLAIN_SIGNS = new Map( Array.from( PHONE_SIGNS, ( [ plain, saved ] ) => [ saved, plain ] ) );
const PHONE_ACCENTS = { mover: { '^': '\u02c6', '~': '\u02dc' }, munder: { _: '\u00af' } };
const TEXT_PIECES = /[\s\u00a0]|[\p{L}\p{M}]+|\p{N}+(?:[.,]\p{N}+)*|[\s\S]/gu;

/**
 * Rewrites MathML into the shape WIRIS saved and every Class54 app can draw: no mpadded, mtext or semantics (the
 * phone app drops those with their content), plain characters instead of maths-alphabet ones, and only the
 * attributes that change how a formula looks. A few shapes are written for the phone app (see forPhones).
 *
 * With `canonical` it also flattens rows and folds a few equivalent forms together, so two formulas that draw
 * the same compare equal as strings.
 *
 * With `uprightLetters` (MathML drawn from a chemistry formula's LaTeX) bare letters turn upright, as ChemType drew
 * them, and letters typed side by side become one symbol, as ChemType saved Cl or SO.
 *
 * @param {Element} mathElement
 * @param {{ chemistry?: boolean, display?: boolean, canonical?: boolean, uprightLetters?: boolean }} [options]
 * @returns {string}
 */
export function normaliseMathml( mathElement, { chemistry, display, canonical = false, uprightLetters = false } = {} ) {
	const options = { canonical };
	const stripped = stripTemmlArtifacts( fromDom( mathElement ) );
	const tree = uprightLetters ? uprightChemistryLetters( stripped, false ) : stripped;
	let children = sequence( tree.children, options, {} );

	if ( !canonical ) {
		children = phoneRow( children );
	}

	if ( children.length === 1 && children[ 0 ].name === 'mrow' && !Object.keys( children[ 0 ].attrs ).length ) {
		children = children[ 0 ].children;
	}

	children = trimLineBreaks( children );

	const classes = ( mathElement.getAttribute( 'class' ) || '' ).split( /\s+/ );
	const attrs = { xmlns: MATHML_NAMESPACE };

	if ( chemistry ?? classes.includes( CHEMISTRY_CLASS ) ) {
		attrs.class = CHEMISTRY_CLASS;
	}

	if ( display ?? mathElement.getAttribute( 'display' ) === 'block' ) {
		attrs.display = 'block';
	}

	return serialise( element( 'math', attrs, children ) );
}

function element( name, attrs = {}, children = [] ) {
	return { name, attrs, children };
}

function token( name, text, attrs = {} ) {
	return { name, attrs, text };
}

function fromDom( node ) {
	const attrs = {};

	for ( const attribute of Array.from( node.attributes ) ) {
		attrs[ attribute.name.toLowerCase() ] = attribute.value;
	}

	if ( TOKENS.has( node.localName ) ) {
		return token( node.localName, node.textContent, attrs );
	}

	const children = [];

	for ( const child of Array.from( node.childNodes ) ) {
		if ( child.nodeType === 1 ) {
			children.push( fromDom( child ) );
		} else if ( child.nodeType === 3 && child.data.trim() ) {
			children.push( token( 'mtext', child.data ) );
		}
	}

	return element( node.localName, attrs, children );
}

function hasClass( node, name ) {
	return ( node.attrs.class || '' ).split( /\s+/ ).includes( name );
}

// The chemistry LaTeX marks an italic letter with \mathit, which from-latex.js draws inside this class.
function uprightChemistryLetters( node, italic ) {
	const marked = italic || hasClass( node, ITALIC_MARK );

	if ( !node.children ) {
		return !marked && node.name === 'mi' && !node.attrs.mathvariant && LATIN_LETTER.test( node.text ) ?
			{ ...uprightLetter( node.text ), attrs: { ...node.attrs, mathvariant: 'normal' } } : node;
	}

	const children = node.children.map( child => uprightChemistryLetters( child, marked ) );

	// Only letters side by side join: a subscript, power or fraction keeps its parts (K_c is not Kc).
	return { ...node, children: SCRIPTED.has( node.name ) || node.name === 'mmultiscripts' ? children : mergeTypedLetters( children ) };
}

function uprightLetter( text ) {
	return { ...token( 'mi', text, text.length > 1 ? {} : { mathvariant: 'normal' } ), typed: true };
}

function mergeTypedLetters( children ) {
	const merged = [];

	for ( const child of children ) {
		const previous = merged[ merged.length - 1 ];

		if ( previous && previous.typed && child.typed ) {
			merged[ merged.length - 1 ] = uprightLetter( previous.text + child.text );
		} else if ( previous && previous.typed && SUBSUP.has( child.name ) && child.children[ 0 ] && child.children[ 0 ].typed ) {
			merged[ merged.length - 1 ] = { ...child, children: [ uprightLetter( previous.text + child.children[ 0 ].text ), ...child.children.slice( 1 ) ] };
		} else {
			merged.push( child );
		}
	}

	return merged;
}

function isApplyFunction( node ) {
	return node && node.name === 'mo' && node.text === '\u2061';
}

function isBlank( node ) {
	return node.name === 'mo' && node.text === '\u00a0';
}

function isSpaceOf( node, width ) {
	return node && node.name === 'mspace' && node.attrs.width === width && !node.attrs.linebreak;
}

function isPaddingSpace( node ) {
	return node && node.name === 'mspace' && Boolean( node.attrs.width ) && !node.attrs.linebreak;
}

function isFunction( node, names = FUNCTION_NAMES ) {
	if ( !node ) {
		return false;
	}

	if ( node.name === 'mi' ) {
		return names.has( node.text.trim() );
	}

	return ( SUBSUP.has( node.name ) || UNDEROVER.has( node.name ) ) && isFunction( node.children[ 0 ], names );
}

function isLineBreak( node ) {
	return node.name === 'mspace' && node.attrs.linebreak === 'newline';
}

function trimLineBreaks( nodes ) {
	let start = 0;
	let end = nodes.length;

	while ( start < end && isLineBreak( nodes[ start ] ) ) {
		start++;
	}

	while ( end > start && isLineBreak( nodes[ end - 1 ] ) ) {
		end--;
	}

	return nodes.slice( start, end );
}

function isOperatorSpace( node ) {
	return [ '0.222em', '0.2222em', '0.2778em' ].some( width => isSpaceOf( node, width ) );
}

function isStretchedArrow( node ) {
	return node && UNDEROVER.has( node.name ) && node.children[ 0 ] && node.children[ 0 ].name === 'mo' &&
		node.children[ 0 ].attrs.stretchy === 'true';
}

// Undoes the spacing tricks Temml adds for TeX-like layout, which WIRIS never saved.
function stripTemmlArtifacts( node ) {
	const enclosure = /(?:^|\s)c54-enclose-([a-z]+)(?:\s|$)/.exec( node.attrs.class || '' );

	if ( enclosure ) {
		const { class: unused, ...attrs } = node.attrs;

		return element( 'menclose', { notation: enclosure[ 1 ] }, [ stripTemmlArtifacts( { ...node, attrs } ) ] );
	}

	if ( !node.children ) {
		return node;
	}

	const original = node.children.map( stripTemmlArtifacts );
	let children = original.filter( ( child, index ) => {
		if ( isApplyFunction( child ) ) {
			return false;
		}

		if ( !isSpaceOf( child, '0.1667em' ) ) {
			return true;
		}

		const next = original[ index + 1 ];
		const afterNext = original[ index + 2 ];

		return !isApplyFunction( original[ index - 1 ] ) && !( isFunction( next ) && ( !afterNext || isApplyFunction( afterNext ) ) );
	} );

	if ( node.name === 'menclose' ) {
		children = children.filter( child => !( child.name === 'mrow' && !child.children.length &&
			( child.attrs.class || '' ).includes( 'tml-cancel' ) ) );
	}

	if ( node.name === 'mrow' && children.length === 3 && isSpaceOf( children[ 0 ], '0.2778em' ) &&
		isSpaceOf( children[ 2 ], '0.2778em' ) &&
		( isStretchedArrow( children[ 1 ] ) || children[ 1 ].name === 'mo' && children[ 1 ].attrs.stretchy === 'true' ) ) {
		return children[ 1 ];
	}

	// Temml pads an operator that sits between two pieces of text.
	if ( node.name === 'mrow' && children.length === 3 && children[ 1 ].name === 'mo' && isOperatorSpace( children[ 0 ] ) &&
		isOperatorSpace( children[ 2 ] ) && children[ 0 ].attrs.width === children[ 2 ].attrs.width ) {
		return children[ 1 ];
	}

	if ( node.name === 'mrow' && /border\s*:[^;]*solid/.test( node.attrs.style || '' ) ) {
		return element( 'menclose', { notation: 'box' }, children );
	}

	if ( isStretchedArrow( { ...node, children } ) && node.attrs.accent === 'false' ) {
		return arrowWithoutPadding( node.name, children );
	}

	return { ...node, children };
}

function arrowWithoutPadding( name, [ base, ...scripts ] ) {
	const slots = name === 'munderover' ? [ 'under', 'over' ] : [ name === 'munder' ? 'under' : 'over' ];
	const parts = {};

	slots.forEach( ( slot, index ) => {
		let script = scripts[ index ];

		if ( script && UNDEROVER.has( script.name ) && script.children.length === 2 && isPaddingSpace( script.children[ 1 ] ) ) {
			script = script.children[ 0 ];
		}

		if ( script && script.name === 'mrow' && script.children.length >= 2 && isSpaceOf( script.children[ 0 ], '0.4286em' ) &&
			isSpaceOf( script.children[ script.children.length - 1 ], '0.4286em' ) ) {
			script = element( 'mrow', {}, script.children.slice( 1, -1 ) );
		}

		if ( script && !isPaddingSpace( script ) && !( script.name === 'mrow' && !script.children.length ) ) {
			parts[ slot ] = script;
		}
	} );

	if ( parts.under && parts.over ) {
		return element( 'munderover', {}, [ base, parts.under, parts.over ] );
	}

	if ( parts.under || parts.over ) {
		return element( parts.under ? 'munder' : 'mover', {}, [ base, parts.under || parts.over ] );
	}

	return base;
}

function sequence( children, options, inherited ) {
	const nodes = children
		.flatMap( child => normaliseNode( child, options, inherited ) )
		.flatMap( node => node.name === 'mrow' && ( options.canonical || !isFenced( node ) ) ? node.children : [ node ] );

	return spellWords( mergeWords( attachPrescripts( mergeNumbers( options.canonical ? splitFencedBases( nodes ) : nodes ) ) ) );
}

// Distance saved as D i s tan c e goes back to letters: as a function name, tan would stand apart (Dis tan ce).
function spellWords( nodes ) {
	const spelled = nodes.map( spelling );
	// Only the first letter of a word may be a capital: sin CED is the sine of an angle, not since.
	const text = spelled.join( '' ).replace( /(?:^|[^A-Za-z])[A-Z]/g, start => start.toLowerCase() );
	const words = Array.from( text.matchAll( WORDS_WITH_FUNCTION_NAMES ), match => [ match.index, match.index + match[ 0 ].length ] );
	let end = 0;

	return nodes.flatMap( ( node, index ) => {
		const start = end;

		end += spelled[ index ].length;

		return node.name === 'mi' && FUNCTION_NAMES.has( node.text ) && words.some( ( [ from, to ] ) => from <= start && end <= to ) ?
			Array.from( node.text, letter => token( 'mi', letter ) ) : [ node ];
	} );
}

// What a node adds to the word it stands in: its letters, a space for a blank, or a line end, which ends the word. The
// last letter can carry a power.
function spelling( node ) {
	const scripted = SUBSUP.has( node.name );
	const { text = '' } = scripted ? node.children[ 0 ] : node;

	if ( /^[A-Za-z]+$/.test( text ) ) {
		return scripted ? `${ text }\n` : text;
	}

	return text === '\u00a0' ? ' ' : '\n';
}

// Temml writes \mathbf{km} as one <mi> per letter; WIRIS wrote a bold or upright word as one <mi>.
function mergeWords( nodes ) {
	const out = [];

	for ( const node of nodes ) {
		const last = out[ out.length - 1 ];

		if ( node.name === 'mi' && last && last.name === 'mi' && node.attrs.mathvariant && node.attrs.mathvariant !== 'italic' &&
			last.attrs.mathvariant === node.attrs.mathvariant && /^[A-Za-z]+$/.test( last.text + node.text ) ) {
			const text = last.text + node.text;

			out[ out.length - 1 ] = token( 'mi', text, node.attrs.mathvariant === 'normal' ? {} : { mathvariant: node.attrs.mathvariant } );
			continue;
		}

		// The two parts of cosec as we save it (phoneRow).
		if ( node.text === 'ec' && last && last.text === 'cos' ) {
			out[ out.length - 1 ] = token( 'mi', 'cosec' );
			continue;
		}

		out.push( node );
	}

	return out;
}

// Temml puts a whole bracket in the base of a power, (x)^2; WIRIS often put the power on the closing bracket only.
function splitFencedBases( nodes ) {
	return nodes.flatMap( node => {
		const base = node.children && node.children[ 0 ];

		if ( !SUBSUP.has( node.name ) || !base || base.name !== 'mrow' || base.children.length < 2 ) {
			return [ node ];
		}

		const last = base.children[ base.children.length - 1 ];

		if ( last.name !== 'mo' || !CLOSING_FENCES.has( last.text ) ) {
			return [ node ];
		}

		return [ ...base.children.slice( 0, -1 ), element( node.name, node.attrs, [ last, ...node.children.slice( 1 ) ] ) ];
	} );
}

function isDecimalPoint( node ) {
	return node && node.name === 'mo' && node.text === '.';
}

// Temml writes 0.21 as one <mn>; WIRIS sometimes split it, or kept a leading digit outside a power's base.
function mergeNumbers( nodes ) {
	const out = [];

	for ( let node of nodes ) {
		const last = out[ out.length - 1 ];

		if ( last && last.name === 'mn' && ( node.name === 'mn' || isDecimalPoint( node ) ) ) {
			out[ out.length - 1 ] = token( 'mn', last.text + node.text, last.attrs );
			continue;
		}

		if ( node.name === 'mn' && isDecimalPoint( last ) ) {
			out.pop();
			node = token( 'mn', `.${ node.text }`, node.attrs );
		}

		if ( SUBSUP.has( node.name ) && node.children[ 0 ].name === 'mn' && last && ( last.name === 'mn' || isDecimalPoint( last ) ) ) {
			out.pop();

			const [ base, ...scripts ] = node.children;

			node = element( node.name, node.attrs, [ token( 'mn', last.text + base.text, base.attrs ), ...scripts ] );
		}

		out.push( node );
	}

	return out;
}

function group( nodes ) {
	return nodes.length > 1 ? [ element( 'mrow', {}, nodes ) ] : nodes;
}

function argument( child, options, inherited ) {
	const nodes = child ? sequence( [ child ], options, inherited ) : [];

	return nodes.length === 1 ? nodes[ 0 ] : element( 'mrow', {}, nodes );
}

function isFenced( node ) {
	const first = node.children[ 0 ];
	const last = node.children[ node.children.length - 1 ];

	return node.children.length > 1 && first.name === 'mo' && last.name === 'mo' && OPENING_FENCES.has( first.text ) &&
		CLOSING_FENCES.has( last.text ) && first.attrs.stretchy !== 'false' && last.attrs.stretchy !== 'false';
}

function inheritVariant( node, inherited ) {
	return node.attrs.mathvariant ? { ...inherited, mathvariant: node.attrs.mathvariant } : inherited;
}

function normaliseNode( node, options, inherited ) {
	if ( TOKENS.has( node.name ) ) {
		return normaliseToken( node, options, inherited );
	}

	switch ( node.name ) {
		case 'semantics': {
			const first = node.children.find( child => !child.name.startsWith( 'annotation' ) );

			return first ? normaliseNode( first, options, inherited ) : [];
		}
		case 'maction':
			return node.children.length ? normaliseNode( node.children[ 0 ], options, inherited ) : [];
		case 'annotation':
		case 'annotation-xml':
			return [];
		case 'mstyle':
		case 'mpadded':
		case 'merror':
		case 'mrow':
			return group( sequence( node.children, options, inheritVariant( node, inherited ) ) );
		case 'mfenced':
			return normaliseNode( expandFenced( node ), options, inherited );
		case 'menclose':
			return enclose( node, options, inherited );
		case 'mspace':
			return space( node );
		case 'mtable':
			return table( node, options, inherited );
		case 'mmultiscripts':
			return multiscripts( node, options, inherited );
		case 'msqrt':
		case 'mphantom':
			return [ element( node.name, {}, sequence( node.children, options, inherited ) ) ];
		case 'mprescripts':
		case 'none':
			return [ element( node.name ) ];
		default:
			if ( SCRIPTED.has( node.name ) ) {
				return [ scripted( node, options, inherited ) ];
			}

			return group( sequence( node.children, options, inherited ) );
	}
}

function plainCharacters( text ) {
	const variants = new Set();
	const plain = Array.from( text ).map( char => {
		const split = splitAlphanumeric( char );

		if ( !split ) {
			return char;
		}

		variants.add( split.variant );

		return split.char;
	} ).join( '' );

	return { plain, variant: variants.size === 1 ? [ ...variants ][ 0 ] : null };
}

function cleanVariant( name, text, variant, options ) {
	if ( !variant ) {
		return null;
	}

	const single = Array.from( text ).length === 1;

	if ( name === 'mi' ) {
		if ( single && variant === 'italic' || !single && variant === 'normal' ) {
			return null;
		}

		if ( single && variant === 'normal' && !AUTO_ITALIC.test( text ) ) {
			return null;
		}

		if ( options.canonical && variant === 'normal' && GREEK_CAPITAL.test( text ) ) {
			return null;
		}

		return variant;
	}

	return variant === 'normal' ? null : variant;
}

function normaliseToken( node, options, inherited ) {
	const declared = node.attrs.mathvariant || inherited.mathvariant;
	const text = node.text.normalize( 'NFC' ).replace( INVISIBLE, '' ).replace( ASCII_WHITESPACE, '' );

	if ( !text ) {
		return [];
	}

	if ( SPACE_ONLY.test( text ) ) {
		return Array.from( text, spaceToken );
	}

	if ( node.name === 'mtext' || node.name === 'ms' ) {
		return textTokens( text, declared, options );
	}

	const accented = /^(\P{M})(\p{M})$/u.exec( text );

	if ( options.canonical && node.name === 'mi' && accented && COMBINING_SHAPES[ accented[ 2 ] ] ) {
		const [ base ] = normaliseToken( token( 'mi', accented[ 1 ], node.attrs ), options, inherited );

		return [ element( 'mover', {}, [ base, token( 'mo', COMBINING_SHAPES[ accented[ 2 ] ] ) ] ) ];
	}

	const split = plainCharacters( text );
	const variant = split.variant || declared;
	let name = node.name;
	let plain = split.plain;

	// Temml writes a plain | as <mi>; as <mo> it would grow with the row, so it is marked as not stretching.
	const fixedFence = name === 'mi' && FENCES.has( plain );

	if ( name === 'mi' && Array.from( plain ).length === 1 && !LETTER_OR_DIGIT.test( plain ) ) {
		name = 'mo';
	}

	if ( options.canonical ) {
		plain = plain.replace( /\u00b5/g, '\u03bc' );
	}

	if ( name === 'mo' && variant === 'italic' && /^\p{L}+$/u.test( plain ) ) {
		name = 'mi';
	}

	if ( name === 'mo' ) {
		plain = PLAIN_SIGNS.get( plain ) || plain.replace( /\u2212/g, '-' ).replace( /\u2217/g, '*' );
	}

	if ( /^[\p{Nd}\p{No}]+$/u.test( plain ) ) {
		name = 'mn';
	}

	const attrs = {};
	let cleaned = cleanVariant( name, plain, variant, options );

	// Bold or italic on a symbol or digit barely shows; LaTeX has no way to write most of them.
	if ( options.canonical && ( name === 'mo' && !/\p{L}/u.test( plain ) || name === 'mn' && cleaned === 'italic' ) ) {
		cleaned = null;
	}

	if ( cleaned ) {
		attrs.mathvariant = cleaned;
	}

	if ( name === 'mo' && ( node.attrs.stretchy === 'false' || fixedFence ) && FENCES.has( plain ) ) {
		attrs.stretchy = 'false';
	}

	return [ token( name, plain, attrs ) ];
}

// The phone app drops <mtext> with what is inside it, so text becomes the tokens WIRIS wrote for typed words.
function textTokens( text, declared, options ) {
	const split = plainCharacters( text );
	const variant = split.variant || declared || 'normal';
	const tokens = [];

	for ( const [ piece ] of split.plain.matchAll( TEXT_PIECES ) ) {
		if ( SPACE_ONLY.test( piece ) ) {
			tokens.push( spaceToken( piece ) );
		} else if ( /^\p{L}/u.test( piece ) ) {
			const cleaned = cleanVariant( 'mi', piece, variant, options );

			tokens.push( token( 'mi', piece, cleaned ? { mathvariant: cleaned } : {} ) );
		} else if ( /^\p{N}/u.test( piece ) ) {
			tokens.push( token( 'mn', piece, variant === 'bold' ? { mathvariant: 'bold' } : {} ) );
		} else {
			tokens.push( token( 'mo', piece.replace( /\u2212/g, '-' ), FENCES.has( piece ) ? { stretchy: 'false' } : {} ) );
		}
	}

	return tokens;
}

// WIRIS saved a typed space as <mo>&nbsp;</mo>; thin and em spaces are the widths LaTeX writes as \, and \quad.
function spaceToken( char ) {
	if ( char === '\u2009' || char === '\u200a' || char === '\u202f' ) {
		return element( 'mspace', { width: '0.1667em' } );
	}

	if ( char === '\u2003' ) {
		return element( 'mspace', { width: '1em' } );
	}

	return token( 'mo', '\u00a0' );
}

function space( node ) {
	if ( node.attrs.linebreak === 'newline' ) {
		return [ element( 'mspace', { linebreak: 'newline' } ) ];
	}

	const width = node.attrs.width ? widthInEm( node.attrs.width.trim() ) : 0;

	return width ? [ element( 'mspace', { width: `${ Number( width.toFixed( 4 ) ) }em` } ) ] : [];
}

function widthInEm( width ) {
	if ( width in NAMED_WIDTHS ) {
		return NAMED_WIDTHS[ width ];
	}

	const value = parseFloat( width );

	if ( !Number.isFinite( value ) ) {
		return 0;
	}

	if ( width.endsWith( 'px' ) ) {
		return value / 16;
	}

	if ( width.endsWith( 'pt' ) ) {
		return value / 12;
	}

	if ( width.endsWith( 'ex' ) ) {
		return value / 2;
	}

	return value;
}

function expandFenced( node ) {
	const open = node.attrs.open ?? '(';
	const close = node.attrs.close ?? ')';
	const separators = Array.from( ( node.attrs.separators ?? ',' ).replace( /\s/g, '' ) );
	const children = open ? [ token( 'mo', open ) ] : [];

	node.children.forEach( ( child, index ) => {
		if ( index && separators.length ) {
			children.push( token( 'mo', separators[ Math.min( index - 1, separators.length - 1 ) ] ) );
		}

		children.push( child );
	} );

	if ( close ) {
		children.push( token( 'mo', close ) );
	}

	return element( 'mrow', {}, children );
}

function enclose( node, options, inherited ) {
	const notations = ( node.attrs.notation || 'longdiv' ).split( /\s+/ ).filter( Boolean ).sort();
	const children = sequence( node.children, options, inherited );

	// The phone app can't draw <menclose>; a bar over the top has a form it can draw.
	if ( notations.length === 1 && notations[ 0 ] === 'top' ) {
		return [ element( 'mover', {}, [ children.length === 1 ? children[ 0 ] : element( 'mrow', {}, children ), token( 'mo', '\u00af' ) ] ) ];
	}

	return [ element( 'menclose', { notation: notations.join( ' ' ) }, children ) ];
}

function scripted( node, options, inherited ) {
	const children = node.children.map( child => argument( child, options, inherited ) );
	const attrs = {};

	if ( node.name === 'mfrac' ) {
		if ( node.attrs.linethickness && widthInEm( node.attrs.linethickness ) === 0 && /^[0.]+/.test( node.attrs.linethickness ) ) {
			attrs.linethickness = '0';
		}

		if ( node.attrs.bevelled === 'true' || ( node.attrs.class || '' ).split( /\s+/ ).includes( 'c54-bevelled' ) ) {
			attrs.bevelled = 'true';
		}
	}

	if ( options.canonical && SUBSUP.has( node.name ) && children[ 0 ].name === 'mo' && SPACE_ONLY.test( children[ 0 ].text ) ) {
		children[ 0 ] = element( 'mrow' );
	}

	if ( UNDEROVER.has( node.name ) ) {
		return underOver( node.name, children, options );
	}

	return element( node.name, attrs, children );
}

function underOver( name, [ base, ...scripts ], options ) {
	const slots = name === 'munderover' ? [ 'munder', 'mover' ] : [ name ];
	const present = slots
		.map( ( slot, index ) => [ slot, scripts[ index ] ] )
		.filter( ( [ , script ] ) => !isNone( script ) && !( options.canonical && script.name === 'mo' && SPACE_ONLY.test( script.text ) ) )
		.map( ( [ slot, script ] ) => [ slot, script.name === 'mo' && ACCENT_SHAPES[ script.text ] ?
			token( 'mo', ACCENT_SHAPES[ script.text ], script.attrs ) : script ] )
		// A line under is saved with the macron for the phone app (PHONE_ACCENTS); WIRIS wrote a low line.
		.map( ( [ slot, script ] ) => [ slot, options.canonical && slot === 'munder' && script.name === 'mo' && script.text === '\u00af' ?
			token( 'mo', '_', script.attrs ) : script ] );

	if ( !present.length ) {
		return base;
	}

	if ( present.length === 1 ) {
		return element( present[ 0 ][ 0 ], {}, [ base, present[ 0 ][ 1 ] ] );
	}

	return element( 'munderover', {}, [ base, present[ 0 ][ 1 ], present[ 1 ][ 1 ] ] );
}

function isNone( node ) {
	return !node || node.name === 'none' || node.name === 'mrow' && !node.children.length;
}

function scriptPairs( list ) {
	const pairs = [];

	for ( let index = 0; index < list.length; index += 2 ) {
		const sub = list[ index ];
		const sup = list[ index + 1 ];

		if ( !isNone( sub ) || !isNone( sup ) ) {
			pairs.push( isNone( sub ) ? element( 'none' ) : sub, isNone( sup ) ? element( 'none' ) : sup );
		}
	}

	return pairs;
}

function multiscripts( node, options, inherited ) {
	const [ base, ...rest ] = node.children;
	const post = [];
	const pre = [];
	let target = post;

	for ( const child of rest ) {
		if ( child.name === 'mprescripts' ) {
			target = pre;
		} else {
			target.push( child.name === 'none' ? element( 'none' ) : argument( child, options, inherited ) );
		}
	}

	let baseNode = argument( base, options, inherited );
	let postPairs = scriptPairs( post );
	const prePairs = scriptPairs( pre );

	// WIRIS sometimes put C_r itself in the base of nCr; the r draws in the same place as a postscript.
	if ( options.canonical && !postPairs.length && SUBSUP.has( baseNode.name ) && !isNone( baseNode.children[ 0 ] ) ) {
		postPairs = scriptPairs( scriptsOf( baseNode ) );
		baseNode = baseNode.children[ 0 ];
	}

	// WIRIS sometimes put the rest of the formula in an isotope's base; the scripts still sit before its first part.
	if ( options.canonical && baseNode.name === 'mrow' && baseNode.children.length > 1 && !postPairs.length && prePairs.length === 2 ) {
		return attachPrescripts( [ element( 'msubsup', {}, [ element( 'mrow' ), ...prePairs ] ), ...baseNode.children ] );
	}

	return [ buildMultiscripts( baseNode, postPairs, prePairs ) ];
}

function buildMultiscripts( base, post, pre ) {
	return element( 'mmultiscripts', {}, [ base, ...post, ...( pre.length ? [ element( 'mprescripts' ), ...pre ] : [] ) ] );
}

function scriptsOf( node ) {
	const [ , first, second ] = node.children;

	if ( node.name === 'msub' ) {
		return [ first, element( 'none' ) ];
	}

	if ( node.name === 'msup' ) {
		return [ element( 'none' ), first ];
	}

	return [ first, second ];
}

// LaTeX writes an isotope as {}_{15}^{31}P; WIRIS saved it as one <mmultiscripts> with prescripts.
function attachPrescripts( nodes ) {
	const out = [];

	for ( let index = 0; index < nodes.length; index++ ) {
		const node = nodes[ index ];
		const next = nodes[ index + 1 ];

		if ( SUBSUP.has( node.name ) && isNone( node.children[ 0 ] ) && next && !( next.name === 'mo' && SPACE_ONLY.test( next.text ) ) &&
			next.name !== 'mspace' ) {
			const pre = scriptPairs( scriptsOf( node ) );
			const hasPostScripts = SUBSUP.has( next.name ) && !isNone( next.children[ 0 ] );
			const base = hasPostScripts ? next.children[ 0 ] : next;
			const post = hasPostScripts ? scriptPairs( scriptsOf( next ) ) : [];

			out.push( buildMultiscripts( base, post, pre ) );
			index++;
		} else {
			out.push( node );
		}
	}

	return out;
}

function cellAlign( cell, tableAligns, column ) {
	const classes = cell.attrs.class || '';

	if ( cell.attrs.columnalign ) {
		return cell.attrs.columnalign;
	}

	if ( classes.includes( 'tml-left' ) ) {
		return 'left';
	}

	if ( classes.includes( 'tml-right' ) ) {
		return 'right';
	}

	return tableAligns.length ? tableAligns[ Math.min( column, tableAligns.length - 1 ) ] : 'center';
}

function repeatToCount( values, count ) {
	return Array.from( { length: count }, ( unused, index ) => values[ Math.min( index, values.length - 1 ) ] );
}

function lineStyle( style, side ) {
	const match = new RegExp( `border-${ side }\\s*:[^;]*\\b(solid|dashed)` ).exec( style || '' );

	return match ? match[ 1 ] : 'none';
}

function table( node, options, inherited ) {
	const rows = node.children
		.filter( row => row.name === 'mtr' || row.name === 'mlabeledtr' )
		.map( row => {
			const cells = row.children.filter( cell => cell.name === 'mtd' );

			return row.name === 'mlabeledtr' ? cells.slice( 1 ) : cells;
		} );
	const columns = Math.max( 0, ...rows.map( cells => cells.length ) );
	const tableAligns = ( node.attrs.columnalign || '' ).split( /\s+/ ).filter( Boolean );
	const firstRow = rows[ 0 ] || [];
	const aligns = Array.from( { length: columns }, ( unused, column ) =>
		firstRow[ column ] ? cellAlign( firstRow[ column ], tableAligns, column ) : 'center' );

	// A one-column, left-aligned table is how LaTeX writes the line breaks WIRIS saved as <mspace linebreak>. Saved,
	// it stays a table: the phone app, the Windows app and Pass.ng draw its rows apart but join lines split by <mspace>.
	if ( options.canonical && columns === 1 && aligns[ 0 ] === 'left' ) {
		return rows.flatMap( ( [ cell ], index ) => [
			...( index ? [ element( 'mspace', { linebreak: 'newline' } ) ] : [] ),
			...( cell ? sequence( cell.children, options, inherited ) : [] )
		] );
	}

	// Empty lines at either end are dropped, as they were from <mspace> lines; LaTeX drops a last empty row itself.
	if ( columns === 1 && aligns[ 0 ] === 'left' ) {
		const lines = rows.map( ( [ cell ] ) => cell ? sequence( cell.children, options, inherited ) : [] );
		const kept = lines.slice( lines.findIndex( line => line.length ), lines.findLastIndex( line => line.length ) + 1 );

		return kept.length > 1 ? [ element( 'mtable', { columnalign: 'left' }, kept.map( line => element( 'mtr', {}, [ element( 'mtd', {}, line ) ] ) ) ) ] :
			kept[ 0 ] || [];
	}

	const declaredColumnLines = ( node.attrs.columnlines || '' ).split( /\s+/ ).filter( Boolean );
	const declaredRowLines = ( node.attrs.rowlines || '' ).split( /\s+/ ).filter( Boolean );
	const columnLines = declaredColumnLines.length ? repeatToCount( declaredColumnLines, columns - 1 ) :
		firstRow.slice( 0, columns - 1 ).map( cell => lineStyle( cell.attrs.style, 'right' ) );
	const rowLines = declaredRowLines.length ? repeatToCount( declaredRowLines, rows.length - 1 ) :
		rows.slice( 0, -1 ).map( cells => lineStyle( cells[ 0 ] && cells[ 0 ].attrs.style, 'bottom' ) );
	const attrs = {};

	if ( aligns.some( align => align !== 'center' ) ) {
		attrs.columnalign = aligns.join( ' ' );
	}

	if ( columnLines.some( line => line !== 'none' ) ) {
		attrs.columnlines = columnLines.join( ' ' );
	}

	if ( rowLines.some( line => line !== 'none' ) ) {
		attrs.rowlines = rowLines.join( ' ' );
	}

	return [ element( 'mtable', attrs, rows.map( cells => element( 'mtr', {}, cells.map( cell =>
		element( 'mtd', {}, sequence( cell.children, options, inherited ) ) ) ) ) ) ];
}

// The phone app turns MathML into LaTeX with a small converter (flutter_html_math 3) and draws that. It drops any
// element it doesn't know together with its content, never grows an <mo> bracket, ignores attributes, and writes
// scripts without braces. The shapes below draw right there and look the same in browsers and in the admin.
function forPhones( node ) {
	if ( !node.children ) {
		return node;
	}

	const children = PHONE_ROWS.has( node.name ) ? phoneRow( node.children ) :
		node.children.map( child => {
			const nodes = phoneRow( [ child ] );

			return nodes.length === 1 ? nodes[ 0 ] : element( 'mrow', {}, nodes );
		} );

	if ( node.name === 'mrow' && isFenced( { ...node, children } ) && children[ 0 ].text === '(' &&
		children[ children.length - 1 ].text === ')' ) {
		return growingRoundBrackets( children );
	}

	// <menclose> is dropped with what it holds; a row with a border keeps the answer.
	if ( node.name === 'menclose' && node.attrs.notation === 'box' ) {
		return element( 'mrow', { style: BOX_STYLE }, children );
	}

	// The phone writes an accent as a script, and x^{^} or x_{_} is LaTeX it can't read, and x^{~} draws no tilde;
	// these draw the same.
	const script = node.children[ 1 ];
	const accent = PHONE_ACCENTS[ node.name ] && script && script.name === 'mo' && PHONE_ACCENTS[ node.name ][ script.text ];

	if ( accent ) {
		return { ...node, children: [ children[ 0 ], token( 'mo', accent, script.attrs ) ] };
	}

	return { ...node, children };
}

function phoneRow( nodes ) {
	return nodes.flatMap( ( node, index ) => {
		const next = nodes[ index + 1 ];
		let shaped = node.name === 'mmultiscripts' ? isotopeForPhones( forPhones( node ) ) : [ forPhones( node ) ];

		// The phone doesn't know cosec, but it writes cos and then ec as \cosec, which it draws like \sin.
		if ( node.name === 'mi' && node.text === 'cosec' && !node.attrs.mathvariant ) {
			shaped = [ token( 'mi', 'cos' ), token( 'mi', 'ec' ) ];
		}

		// Without it the phone writes sin x as \sinx, which LaTeX can't read.
		if ( node.name === 'mi' && FUNCTION_NAMES.has( node.text ) && next && !isApplyFunction( next ) ) {
			return [ ...shaped, token( 'mo', '\u2061' ) ];
		}

		// As an identifier, so that browsers don't put the space of an unknown operator around it.
		if ( node.name === 'mo' && PHONE_SIGNS.has( node.text ) ) {
			return [ token( 'mi', PHONE_SIGNS.get( node.text ), node.attrs ) ];
		}

		if ( isBlank( node ) && phoneNeedsBlank( nodes, index ) ) {
			return [ token( 'mo', '\u2062\u00a0\u2062' ) ];
		}

		return shaped;
	} );
}

// The phone trims what a token holds, so a blank is lost and words run together: Massofload. Invisible marks on both
// sides keep it. Of several blanks one is enough, and beside = or sin the phone leaves space itself.
function phoneNeedsBlank( nodes, index ) {
	const previous = nodes[ index - 1 ];
	const next = nodes.slice( index ).find( node => !isBlank( node ) );

	return Boolean( previous && next ) && !isBlank( previous ) &&
		![ previous, next ].some( node => isFunction( node, PHONE_FUNCTIONS ) || node.name === 'mo' && PHONE_SPACES.test( node.text ) );
}

// The phone grows only <mfenced> brackets, always drawn round; browsers don't draw <mfenced> at all. Empty open and
// close keep browsers, the admin and Pass.ng from adding a second pair; the phone drops the <mstyle> ones instead.
function growingRoundBrackets( children ) {
	const open = children[ 0 ];
	const close = children[ children.length - 1 ];

	return element( 'mfenced', { open: '', close: '' }, [ element( 'mrow', {}, [
		element( 'mstyle', {}, [ open ] ), ...children.slice( 1, -1 ), element( 'mstyle', {}, [ close ] )
	] ) ] );
}

// The phone writes 17 before Cl as _17, which puts only the 1 low. Scripts on an empty base get braces. The invisible
// times stops them landing on whatever comes before, which fails when that has scripts of its own (H_2 _17).
function isotopeForPhones( node ) {
	const [ base, ...rest ] = node.children;
	const split = rest.findIndex( child => child.name === 'mprescripts' );
	const post = split < 0 ? rest : rest.slice( 0, split );
	const pre = split < 0 ? [] : rest.slice( split + 1 );

	if ( !pre.length || pre.length > 2 || post.length > 2 || ![ ...pre, ...post ].some( needsBraces ) ) {
		return [ node ];
	}

	return [ token( 'mo', '\u2062' ), withScripts( element( 'mrow' ), pre ), withScripts( base, post ) ];
}

function needsBraces( script ) {
	return !isNone( script ) && !( 'text' in script && Array.from( script.text ).length === 1 );
}

function withScripts( base, [ sub, sup ] = [] ) {
	if ( isNone( sub ) && isNone( sup ) ) {
		return base;
	}

	if ( isNone( sup ) ) {
		return element( 'msub', {}, [ base, sub ] );
	}

	return isNone( sub ) ? element( 'msup', {}, [ base, sup ] ) : element( 'msubsup', {}, [ base, sub, sup ] );
}

function escapeText( text ) {
	return text.replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' ).replace( /\u00a0/g, '&nbsp;' );
}

function serialise( node ) {
	const attrs = Object.entries( node.attrs ).map( ( [ name, value ] ) => ` ${ name }="${ escapeAttribute( value ) }"` ).join( '' );

	if ( 'text' in node ) {
		return `<${ node.name }${ attrs }>${ escapeText( node.text ) }</${ node.name }>`;
	}

	if ( !node.children.length && SELF_CLOSING.has( node.name ) ) {
		return `<${ node.name }${ attrs }/>`;
	}

	return `<${ node.name }${ attrs }>${ node.children.map( serialise ).join( '' ) }</${ node.name }>`;
}
