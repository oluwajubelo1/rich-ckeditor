// Builds what the editor shows for a saved formula. The saved MathML itself is never changed.
//
// Chrome draws MathML Core, which leaves out parts of the MathML WIRIS writes: brackets saved as <mfenced>,
// lines split by <mspace linebreak="newline">, boxes and strikes (<menclose>), table lines, slanted fractions,
// letter styles such as double-struck, and named spaces. They are rebuilt here from parts Chrome draws.
//
// Only MathML elements and display attributes are copied, so nothing in a saved formula can put HTML,
// a picture or a script into the admin page.

const MATHML = 'http://www.w3.org/1998/Math/MathML';
const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

const LINE_BREAK = Symbol( 'line break' );
const STACK_LINE = Symbol( 'line under a row of an mstack' );

// Kept under their own name: MathML Core, and <menclose>, which the editor's CSS draws.
const KEPT = new Set( [
	'mi', 'mn', 'mo', 'ms', 'mtext', 'mspace', 'mrow', 'mfrac', 'msqrt', 'mroot', 'mstyle', 'merror', 'mpadded',
	'mphantom', 'msub', 'msup', 'msubsup', 'munder', 'mover', 'munderover', 'mmultiscripts', 'mprescripts', 'none',
	'mtable', 'mtr', 'mtd', 'maction', 'semantics', 'menclose'
] );

// Never shown, and some can carry HTML or load a picture.
const DROPPED = new Set( [ 'annotation', 'annotation-xml', 'mglyph', 'malignmark', 'maligngroup' ] );

const TOKENS = new Set( [ 'mi', 'mn', 'mo', 'ms', 'mtext' ] );

// Elements that lay their children out in a row, so a line break can split them. Fractions, scripts and the
// like have a fixed number of parts instead.
const ROWS = new Set( [ 'mrow', 'mstyle', 'mpadded', 'mphantom', 'menclose', 'merror', 'msqrt', 'mtd' ] );

const ATTRIBUTES = new Set( [
	'display', 'displaystyle', 'scriptlevel', 'dir', 'mathvariant', 'mathcolor', 'mathbackground', 'mathsize',
	'form', 'fence', 'separator', 'lspace', 'rspace', 'stretchy', 'symmetric', 'maxsize', 'minsize', 'largeop',
	'movablelimits', 'linethickness', 'width', 'height', 'depth', 'voffset', 'accent', 'accentunder', 'notation',
	'columnspan', 'rowspan', 'actiontype', 'selection'
] );

const LENGTHS = new Set( [ 'width', 'height', 'depth', 'lspace', 'rspace', 'voffset', 'minsize', 'maxsize' ] );

// MathML 3's named spaces, in eighteenths of an em. Chrome reads only plain lengths.
const NAMED_SPACES = {
	veryverythinmathspace: 1, verythinmathspace: 2, thinmathspace: 3, mediummathspace: 4,
	thickmathspace: 5, verythickmathspace: 6, veryverythickmathspace: 7
};

// Chrome doesn't stretch an operator sideways, so an arrow with a condition above or below it is drawn as a
// picture across a table cell, and a bar over letters or a line under them as a border.
const DRAWN_ARROWS = {
	'→': 'right', '⟶': 'right', '⇀': 'right', '⇁': 'right',
	'←': 'left', '⟵': 'left', '↼': 'left', '↽': 'left',
	'↔': 'both', '⟷': 'both',
	'⇌': 'equilibrium', '⇄': 'equilibrium',
	'⇋': 'equilibrium-reverse', '⇆': 'equilibrium-reverse',
	'⇒': 'double-right', '⟹': 'double-right',
	'⇐': 'double-left', '⟸': 'double-left',
	'⇔': 'double-both', '⟺': 'double-both'
};

// Positions in percent stretch with the cell; the heads, drawn as markers, keep their size. The pictures are set
// from here rather than from the CSS, because the build's CSS minifier drops markers it can't see are used.
const ARROW_PICTURES = ( () => {
	const pen = "fill='none' stroke='black' stroke-width='1.1' stroke-linecap='round' stroke-linejoin='round'";
	const head = path => `<marker id='h' markerWidth='12' markerHeight='13' refX='10' refY='6.5' orient='auto-start-reverse' ` +
		`markerUnits='userSpaceOnUse'><path d='${ path }' ${ pen }/></marker>`;
	const line = ( x1, y, x2, ends = '' ) => `<line x1='${ x1 }' y1='${ y }' x2='${ x2 }' y2='${ y }' stroke='black' stroke-width='1' ${ ends }/>`;
	const picture = ( path, lines ) => `<svg xmlns='http://www.w3.org/2000/svg'><defs>${ head( path ) }</defs>${ lines }</svg>`;
	const full = 'M2.5 3 L10 6.5 L2.5 10';
	const end = "marker-end='url(#h)'";
	const bothEnds = "marker-start='url(#h)' marker-end='url(#h)'";
	const hidden = "stroke-opacity='0'";

	return {
		'right': picture( full, line( '0', '50%', '100%', end ) ),
		'left': picture( full, line( '100%', '50%', '0', end ) ),
		'both': picture( full, line( '0', '50%', '100%', bothEnds ) ),
		// Right harpoon over left harpoon, and the other way round: one barb, turned with the line.
		'equilibrium': picture( 'M2.5 3 L10 6.5', line( '0', '32%', '100%', end ) + line( '100%', '68%', '0', end ) ),
		'equilibrium-reverse': picture( 'M2.5 10 L10 6.5', line( '100%', '32%', '0', end ) + line( '0', '68%', '100%', end ) ),
		'double-right': picture( 'M1.5 1.5 L10 6.5 L1.5 11.5', line( '0', '34%', '97%' ) + line( '0', '66%', '97%' ) + line( '0', '50%', '100%', `${ hidden } ${ end }` ) ),
		'double-left': picture( 'M1.5 1.5 L10 6.5 L1.5 11.5', line( '3%', '34%', '100%' ) + line( '3%', '66%', '100%' ) + line( '100%', '50%', '0', `${ hidden } ${ end }` ) ),
		'double-both': picture( 'M1.5 1.5 L10 6.5 L1.5 11.5', line( '3%', '34%', '97%' ) + line( '3%', '66%', '97%' ) + line( '0', '50%', '100%', `${ hidden } ${ bothEnds }` ) )
	};
} )();

const OVER_BARS = new Set( [ '\u00AF', '\u203E', '\u0304', '\u0305' ] );
const UNDER_BARS = new Set( [ '_', '\u0332', '\u203E' ] );

// Signs saved full width for the phone app (PHONE_SIGNS in symbols.js) are drawn as the signs they stand for.
const PLAIN_SIGNS = new Map( [ [ '％', '%' ], [ '＄', '$' ], [ '＆', '&' ], [ '＿', '_' ] ] );

// A blank operator, also with the invisible marks that keep it on the phone app (phoneNeedsBlank in normalise.js).
const BLANK = /^\u2062?\s+\u2062?$/;

// WIRIS saves some accents as combining characters, which Chrome draws beside the letter instead of over it.
const SPACING_ACCENTS = {
	'\u20D7': '\u2192', '\u20D6': '\u2190', '\u20E1': '\u2194', '\u0302': '\u02C6', '\u0303': '\u02DC', '\u0307': '\u02D9',
	'\u0308': '\u00A8', '\u0301': '\u00B4', '\u0300': '\u0060', '\u030C': '\u02C7', '\u0306': '\u02D8', '\u030A': '\u02DA'
};

// Chrome stretches a bracket or a bar to the height of its whole row, so (−1) beside a determinant grew as tall as it,
// and in |A| = |…| only the first bar did. Each pair of brackets or bars gets a row of its own, as WIRIS drew them.
const BARS = new Set( [ '|', '\u2016', '\u2223', '\u2225' ] );
const CLOSING = { '(': ')', '[': ']', '{': '}', '\u27E8': '\u27E9', '\u2308': '\u2309', '\u230A': '\u230B' };
const SCRIPTED = new Set( [ 'msup', 'msub', 'msubsup' ] );

const TABLE_LINE = /^(solid|dashed)$/;
const ALIGNMENT = /^(left|center|right)$/;

// Where Unicode keeps each letter style, and the letters it placed in older blocks.
const LETTER_STYLES = {
	'bold': { upper: 0x1D400, lower: 0x1D41A, digit: 0x1D7CE },
	'italic': { upper: 0x1D434, lower: 0x1D44E, moved: { h: 0x210E } },
	'bold-italic': { upper: 0x1D468, lower: 0x1D482 },
	'script': {
		upper: 0x1D49C, lower: 0x1D4B6,
		moved: { B: 0x212C, E: 0x2130, F: 0x2131, H: 0x210B, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211B, e: 0x212F, g: 0x210A, o: 0x2134 }
	},
	'bold-script': { upper: 0x1D4D0, lower: 0x1D4EA },
	'fraktur': { upper: 0x1D504, lower: 0x1D51E, moved: { C: 0x212D, H: 0x210C, I: 0x2111, R: 0x211C, Z: 0x2128 } },
	'double-struck': {
		upper: 0x1D538, lower: 0x1D552, digit: 0x1D7D8,
		moved: { C: 0x2102, H: 0x210D, N: 0x2115, P: 0x2119, Q: 0x211A, R: 0x211D, Z: 0x2124 }
	},
	'bold-fraktur': { upper: 0x1D56C, lower: 0x1D586 },
	'sans-serif': { upper: 0x1D5A0, lower: 0x1D5BA, digit: 0x1D7E2 },
	'bold-sans-serif': { upper: 0x1D5D4, lower: 0x1D5EE, digit: 0x1D7EC },
	'sans-serif-italic': { upper: 0x1D608, lower: 0x1D622 },
	'sans-serif-bold-italic': { upper: 0x1D63C, lower: 0x1D656 },
	'monospace': { upper: 0x1D670, lower: 0x1D68A, digit: 0x1D7F6 }
};

/**
 * @param {string} mathml The saved formula, `<math>…</math>`.
 * @param {object} [options]
 * @param {Document} [options.document] The document the shown formula goes into.
 * @param {function(string): Document} [options.parseHtml] Parses HTML without running or loading anything.
 * @returns {Element} A `<math>` element in `options.document`.
 */
export function displayMathml( mathml, { document: target = globalThis.document, parseHtml = parseInert } = {} ) {
	const source = parseHtml( mathml ).querySelector( 'math' );
	const math = target.createElementNS( MATHML, 'math' );

	if ( source ) {
		copyAttributes( source, math );
		math.append( ...linesOf( childrenOf( source, target ), target ) );
	}

	return math;
}

function parseInert( html ) {
	return new DOMParser().parseFromString( html, 'text/html' );
}

function childrenOf( source, target ) {
	const token = TOKENS.has( source.localName );

	return [ ...source.childNodes ]
		.filter( node => token || node.nodeType !== TEXT_NODE || node.data.trim() )
		.map( node => build( node, target ) )
		.filter( Boolean );
}

function build( node, target ) {
	if ( node.nodeType === TEXT_NODE ) {
		return target.createTextNode( node.data );
	}

	if ( node.nodeType !== ELEMENT_NODE || node.namespaceURI !== MATHML || DROPPED.has( node.localName ) ) {
		return null;
	}

	const name = node.localName;

	if ( name === 'mspace' && /^(newline|indentingnewline)$/.test( node.getAttribute( 'linebreak' ) ) ) {
		return LINE_BREAK;
	}

	if ( name === 'msline' ) {
		return STACK_LINE;
	}

	const children = childrenOf( node, target );

	// Growing round brackets as the editor saves them for the phone app (forPhones in normalise.js): drawn from the
	// row inside, as before.
	if ( name === 'mfenced' && node.getAttribute( 'open' ) === '' && node.getAttribute( 'close' ) === '' &&
		children.length === 1 && typeof children[ 0 ] === 'object' ) {
		return children[ 0 ];
	}

	if ( name === 'mstyle' && !node.attributes.length && children.length === 1 && isOperator( children[ 0 ] ) ) {
		return children[ 0 ];
	}

	// A box as the editor saves it: drawn like <menclose notation="box">, which the editor's CSS gives a border.
	if ( name === 'mrow' && /border\s*:[^;]*solid/.test( node.getAttribute( 'style' ) || '' ) ) {
		return create( target, 'menclose', { notation: 'box' }, linesOf( children, target ) );
	}

	if ( name === 'mfenced' ) {
		return fenced( node, withoutMarks( children ), target );
	}

	if ( name === 'mfrac' && node.getAttribute( 'bevelled' ) === 'true' ) {
		return slashed( node, withoutMarks( children ), target );
	}

	if ( name === 'mstack' ) {
		return stacked( children, target );
	}

	if ( TOKENS.has( name ) ) {
		return token( node, children, target );
	}

	if ( name === 'munder' || name === 'mover' || name === 'munderover' ) {
		const drawn = underOver( name, withoutMarks( children ), target );

		if ( drawn ) {
			return drawn;
		}
	}

	const kept = KEPT.has( name );
	const element = target.createElementNS( MATHML, kept ? name : 'mrow' );

	copyAttributes( node, element );
	element.append( ...( ROWS.has( name ) || !kept ? linesOf( children, target ) : withoutMarks( children ) ) );

	if ( name === 'mrow' && !element.attributes.length ) {
		PLAIN_ROWS.add( element );
	}

	if ( name === 'mtable' ) {
		drawTableLines( node, element );
	}

	// The top line of a root clears a power under it only when the power sits in a row (see display.css).
	if ( name === 'mroot' && element.firstElementChild ) {
		const base = element.firstElementChild;
		const row = target.createElementNS( MATHML, 'mrow' );

		base.replaceWith( row );
		row.append( base );
	}

	// WIRIS draws the limits of a sum or an integral above and below it, also inside a line of text.
	if ( ( name === 'munder' || name === 'mover' || name === 'munderover' ) && isOperator( element.firstElementChild ) &&
		!element.firstElementChild.hasAttribute( 'movablelimits' ) ) {
		element.firstElementChild.setAttribute( 'movablelimits', 'false' );
	}

	return element;
}

const isOperator = element => element?.localName === 'mo';
const textOf = element => element.textContent.trim();

function underOver( name, [ base, first, second ], target ) {
	if ( !base || !first ) {
		return null;
	}

	if ( isOperator( base ) && DRAWN_ARROWS[ textOf( base ) ] ) {
		const over = name === 'munder' ? null : ( name === 'mover' ? first : second );
		const under = name === 'mover' ? null : first;

		return over || under ? arrowWithConditions( DRAWN_ARROWS[ textOf( base ) ], over, under, target ) : null;
	}

	if ( name === 'mover' && isOperator( first ) && OVER_BARS.has( textOf( first ) ) ) {
		return create( target, 'menclose', { notation: 'top' }, [ base ] );
	}

	if ( name === 'munder' && isOperator( first ) && UNDER_BARS.has( textOf( first ) ) ) {
		return create( target, 'menclose', { notation: 'bottom' }, [ base ] );
	}

	return null;
}

// A table of one column: the condition above, the arrow, the condition below. The arrow's cell is as wide as
// the widest condition, and the CSS draws the arrow across it. A missing condition is copied as a phantom so
// the arrow stays on the middle line of the text.
function arrowWithConditions( kind, over, under, target ) {
	const condition = content => create( target, 'mstyle', { scriptlevel: '+1' }, [ content ] );
	const phantom = content => create( target, 'mphantom', {}, [ condition( content.cloneNode( true ) ) ] );
	const row = cell => create( target, 'mtr', {}, [ cell ] );
	const arrow = create( target, 'mtd', {
		class: `c54-math__arrow c54-math__arrow_${ kind }`,
		style: `background-image: url("data:image/svg+xml,${ encodeURIComponent( ARROW_PICTURES[ kind ] ) }")`
	}, [
		create( target, 'mspace', { width: '1.8em', height: '0.5em', depth: '0.2em' }, [] )
	] );

	return create( target, 'mtable', { class: 'c54-math__arrow-with-conditions' }, [
		row( create( target, 'mtd', {}, [ over ? condition( over ) : phantom( under ) ] ) ),
		row( arrow ),
		row( create( target, 'mtd', {}, [ under ? condition( under ) : phantom( over ) ] ) )
	] );
}

function copyAttributes( source, element ) {
	for ( const { name, value } of source.attributes ) {
		if ( ATTRIBUTES.has( name ) ) {
			element.setAttribute( name, LENGTHS.has( name ) ? plainLength( value ) : value );
		}
	}
}

function plainLength( value ) {
	const name = value.trim();
	const negative = name.startsWith( 'negative' );
	const eighteenths = NAMED_SPACES[ negative ? name.slice( 'negative'.length ) : name ];

	return eighteenths ? `${ negative ? '-' : '' }${ ( eighteenths / 18 ).toFixed( 4 ) }em` : value;
}

function create( target, name, attributes, children ) {
	const element = target.createElementNS( MATHML, name );

	for ( const [ key, value ] of Object.entries( attributes ) ) {
		element.setAttribute( key, value );
	}

	element.append( ...children );

	return element;
}

const withoutMarks = children => children.filter( child => typeof child !== 'symbol' );

// A row holding WIRIS line breaks becomes a left-aligned table with one line per row.
function linesOf( children, target ) {
	if ( !children.includes( LINE_BREAK ) ) {
		return pairFences( withoutMarks( children ), target );
	}

	const lines = [ [] ];

	for ( const child of children ) {
		if ( child === LINE_BREAK ) {
			lines.push( [] );
		} else if ( child !== STACK_LINE ) {
			lines[ lines.length - 1 ].push( child );
		}
	}

	const rows = lines.map( line => create( target, 'mtr', {}, [ create( target, 'mtd', {}, pairFences( line, target ) ) ] ) );

	return [ create( target, 'mtable', { class: 'c54-math__lines' }, rows ) ];
}

// WIRIS put a power on the closing bracket or bar itself: (x − y)² is <mo>(</mo>…<msup><mo>)</mo><mn>2</mn></msup>.
const fenceOf = element => isOperator( element ) ? element :
	SCRIPTED.has( element?.localName ) && isOperator( element.firstElementChild ) ? element.firstElementChild : null;

// Rows that only group what is in them: a plain <mrow>, or an <mfenced> with a bracket on one side only. WIRIS split
// some bracket pairs into two such <mfenced>, side by side or one inside the other: { … <mfenced open="" close="}">.
const PLAIN_ROWS = new WeakSet();
const ONE_SIDED = new WeakSet();
const isGroup = element => PLAIN_ROWS.has( element ) || ONE_SIDED.has( element );
const CLOSERS = new Set( Object.values( CLOSING ) );

// The closing brackets an element is, or holds in its groups.
function closersOf( element ) {
	if ( isGroup( element ) ) {
		return [ ...element.children ].flatMap( closersOf );
	}

	const fence = fenceOf( element );

	return fence && CLOSERS.has( textOf( fence ) ) ? [ textOf( fence ) ] : [];
}

function pairFences( children, target ) {
	const result = [];
	const open = [];
	const queue = [ ...children ];

	// Where in `open` the fence that this text would close is, or -1.
	const closed = text => {
		if ( BARS.has( text ) ) {
			const last = open.at( -1 );

			return last?.bar && last.text === text && result.length > last.at + 1 ? open.length - 1 : -1;
		}

		return open.findLastIndex( entry => !entry.bar && CLOSING[ entry.text ] === text );
	};

	while ( queue.length ) {
		const child = queue.shift();
		const lead = isGroup( child ) ? fenceOf( child.firstElementChild ) : null;
		const opener = ONE_SIDED.has( child ) && lead === child.firstElementChild ? CLOSING[ textOf( lead ) ] : null;

		// WIRIS also put such a closing bar in a row with what follows it: <mrow><msup><mo>|</mo>…</msup><mo>+</mo></mrow>.
		// A group is opened up, so its brackets join this row, when one of them closes a bracket open here, or when it
		// opens a bracket that closes later on.
		if ( lead && closed( textOf( lead ) ) >= 0 ||
			isGroup( child ) && closersOf( child ).some( text => closed( text ) >= 0 ) ||
			opener && [ ...[ ...child.children ].slice( 1 ), ...queue ].some( item => closersOf( item ).includes( opener ) ) ) {
			queue.unshift( ...child.childNodes );

			continue;
		}

		const fence = fenceOf( child );
		const text = fence ? textOf( fence ) : '';
		const index = fence ? closed( text ) : -1;

		if ( index >= 0 ) {
			const row = create( target, 'mrow', {}, [ ...result.splice( open[ index ].at ), fence ] );

			open.length = index;

			if ( fence !== child ) {
				// The power now belongs to the whole bracket: <msup><mrow>(…)</mrow><mn>2</mn></msup>.
				child.prepend( row );
			}

			result.push( fence === child ? row : child );

			continue;
		}

		if ( fence === child && ( BARS.has( text ) || CLOSING[ text ] ) ) {
			open.push( { at: result.length, text, bar: BARS.has( text ) } );
		}

		result.push( child );
	}

	return result;
}

function fenced( source, children, target ) {
	const open = source.getAttribute( 'open' ) ?? '(';
	const close = source.getAttribute( 'close' ) ?? ')';
	const separators = [ ...( source.getAttribute( 'separators' ) ?? ',' ).replace( /\s+/g, '' ) ];
	const row = create( target, 'mrow', {}, [] );

	copyAttributes( source, row );

	if ( !open !== !close ) {
		ONE_SIDED.add( row );
	}

	if ( open ) {
		row.append( create( target, 'mo', { fence: 'true', form: 'prefix' }, [ open ] ) );
	}

	children.forEach( ( child, index ) => {
		if ( index && separators.length ) {
			row.append( create( target, 'mo', { separator: 'true' }, [ separators[ Math.min( index, separators.length ) - 1 ] ] ) );
		}

		row.append( child );
	} );

	if ( close ) {
		row.append( create( target, 'mo', { fence: 'true', form: 'postfix' }, [ close ] ) );
	}

	return row;
}

// WIRIS draws a bevelled fraction as a raised numerator, a slash and a lowered denominator.
function slashed( source, [ numerator, denominator ], target ) {
	const row = create( target, 'mrow', {}, [
		create( target, 'mpadded', { voffset: '0.2em' }, numerator ? [ numerator ] : [] ),
		create( target, 'mo', { stretchy: 'false', lspace: '0.05em', rspace: '0.05em' }, [ '/' ] ),
		create( target, 'mpadded', { voffset: '-0.2em' }, denominator ? [ denominator ] : [] )
	] );

	copyAttributes( source, row );

	return row;
}

// Written sums (<mstack>): rows aligned to the right, with a line where <msline> stands.
function stacked( children, target ) {
	const table = create( target, 'mtable', { class: 'c54-math__stack' }, [] );
	let lastCell = null;

	for ( const child of children ) {
		if ( child === STACK_LINE ) {
			lastCell?.setAttribute( 'style', 'border-bottom: 1px solid' );
		} else if ( child !== LINE_BREAK ) {
			lastCell = create( target, 'mtd', {}, [ child ] );
			table.append( create( target, 'mtr', {}, [ lastCell ] ) );
		}
	}

	return table;
}

function token( source, children, target ) {
	const element = target.createElementNS( MATHML, source.localName );
	const text = children.map( child => child.nodeType === TEXT_NODE ? child.data : '' ).join( '' );

	if ( PLAIN_SIGNS.has( text ) ) {
		return create( target, 'mo', {}, [ PLAIN_SIGNS.get( text ) ] );
	}

	const styled = styledLetters( text.trim(), source.getAttribute( 'mathvariant' ) );
	const accent = source.localName === 'mo' && SPACING_ACCENTS[ text.trim() ];

	copyAttributes( source, element );

	// WIRIS spaced formulas with blank operators and drew each as a plain space; Chrome would add operator spacing.
	if ( source.localName === 'mo' && BLANK.test( text ) ) {
		for ( const side of [ 'lspace', 'rspace' ] ) {
			if ( !element.hasAttribute( side ) ) {
				element.setAttribute( side, '0' );
			}
		}
	}

	if ( accent ) {
		element.append( accent );
	} else if ( styled ) {
		// Bold, italic and bold-italic letters Unicode has no character for keep the attribute for the CSS.
		element.removeAttribute( 'mathvariant' );
		element.append( styled );
	} else {
		element.append( ...children.filter( child => child.nodeType === TEXT_NODE ) );
	}

	return element;
}

function styledLetters( text, variant ) {
	const style = LETTER_STYLES[ variant ];

	if ( !style || !text ) {
		return null;
	}

	let styled = '';

	for ( const char of text ) {
		const code = styledCode( char, style );

		if ( code === null ) {
			return null;
		}

		styled += String.fromCodePoint( code );
	}

	return styled;
}

function styledCode( char, { upper, lower, digit, moved = {} } ) {
	const code = char.codePointAt( 0 );

	if ( moved[ char ] ) {
		return moved[ char ];
	}

	if ( code >= 0x41 && code <= 0x5A ) {
		return upper + code - 0x41;
	}

	if ( code >= 0x61 && code <= 0x7A ) {
		return lower + code - 0x61;
	}

	if ( digit && code >= 0x30 && code <= 0x39 ) {
		return digit + code - 0x30;
	}

	return null;
}

// rowlines, columnlines and columnalign hold one value per gap or column, the last repeating.
function drawTableLines( source, table ) {
	const rowLines = listOf( source, 'rowlines' );
	const columnLines = listOf( source, 'columnlines' );
	const alignments = listOf( source, 'columnalign' );
	const frame = source.getAttribute( 'frame' );
	const rows = [ ...table.children ].filter( row => row.localName === 'mtr' );

	if ( !rowLines.length && !columnLines.length && !alignments.length && !TABLE_LINE.test( frame ) ) {
		return;
	}

	table.setAttribute( 'style', `border-collapse: collapse${ TABLE_LINE.test( frame ) ? `; border: 1px ${ frame }` : '' }` );

	rows.forEach( ( row, rowIndex ) => {
		const cells = [ ...row.children ].filter( cell => cell.localName === 'mtd' );
		const rowLine = rowIndex < rows.length - 1 ? valueAt( rowLines, rowIndex ) : null;

		cells.forEach( ( cell, columnIndex ) => {
			const columnLine = columnIndex < cells.length - 1 ? valueAt( columnLines, columnIndex ) : null;
			const alignment = valueAt( alignments, columnIndex );
			const style = [];

			if ( TABLE_LINE.test( rowLine ) ) {
				style.push( `border-bottom: 1px ${ rowLine }` );
			}

			if ( TABLE_LINE.test( columnLine ) ) {
				style.push( `border-right: 1px ${ columnLine }` );
			}

			// Chrome lines up a cell's formula with the -webkit- values only; its own default is -webkit-center.
			if ( ALIGNMENT.test( alignment ) ) {
				style.push( `text-align: -webkit-${ alignment }` );
			}

			if ( style.length ) {
				cell.setAttribute( 'style', style.join( '; ' ) );
			}
		} );
	} );
}

function listOf( source, name ) {
	return ( source.getAttribute( name ) || '' ).split( /\s+/ ).filter( Boolean );
}

function valueAt( list, index ) {
	return list.length ? list[ Math.min( index, list.length - 1 ) ] : null;
}
