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

	const kept = KEPT.has( name );
	const element = target.createElementNS( MATHML, kept ? name : 'mrow' );

	copyAttributes( node, element );
	element.append( ...( ROWS.has( name ) || !kept ? linesOf( children, target ) : withoutMarks( children ) ) );

	if ( name === 'mtable' ) {
		drawTableLines( node, element );
	}

	return element;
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
		return withoutMarks( children );
	}

	const lines = [ [] ];

	for ( const child of children ) {
		if ( child === LINE_BREAK ) {
			lines.push( [] );
		} else if ( child !== STACK_LINE ) {
			lines[ lines.length - 1 ].push( child );
		}
	}

	const rows = lines.map( line => create( target, 'mtr', {}, [ create( target, 'mtd', {}, line ) ] ) );

	return [ create( target, 'mtable', { class: 'c54-math__lines' }, rows ) ];
}

function fenced( source, children, target ) {
	const open = source.getAttribute( 'open' ) ?? '(';
	const close = source.getAttribute( 'close' ) ?? ')';
	const separators = [ ...( source.getAttribute( 'separators' ) ?? ',' ).replace( /\s+/g, '' ) ];
	const row = create( target, 'mrow', {}, [] );

	copyAttributes( source, row );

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
	const styled = styledLetters( text.trim(), source.getAttribute( 'mathvariant' ) );

	copyAttributes( source, element );

	if ( styled ) {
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
