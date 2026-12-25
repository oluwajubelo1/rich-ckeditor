import { CHEMISTRY_CLASS } from './markup.js';
import {
	GREEK, OPERATORS, FUNCTION_NAMES, LIMIT_OPERATORS, EXTENSIBLE_ARROWS, OVER_ACCENTS, UNDER_ACCENTS,
	FENCE_PAIRS, DELIMITERS, INVISIBLE, COMBINING_ACCENTS, splitAlphanumeric
} from './symbols.js';

const OPENING_FENCES = new Set( Object.keys( FENCE_PAIRS ) );
const CLOSING_FENCES = new Set( Object.values( FENCE_PAIRS ) );
const SYMMETRIC_FENCES = new Set( [ '|', '‖' ] );

const MATHML_WHITESPACE = /^[ \t\n\r]+|[ \t\n\r]+$/g;
const SPACE_ONLY = /^[\s\u00a0\u2000-\u200a\u202f\u205f\u3000]+$/u;
const LATIN = /^[A-Za-z]$/;
// cosec as WIRIS saved it, cos e c, and as we save it for the phone app, cos ec (phoneRow in normalise.js).
const COSEC = /\\cos(?: ec|\\mathrm\{ec\})([A-Za-z]?)/g;
const COSEC_BASE = /^\\cos\\mathrm\{ec\}$/;

const LETTER_VARIANTS = {
	normal: '\\mathrm', bold: '\\mathbf', 'bold-italic': '\\boldsymbol', 'double-struck': '\\mathbb',
	script: '\\mathcal', 'bold-script': '\\mathcal', fraktur: '\\mathfrak', 'bold-fraktur': '\\mathfrak',
	'sans-serif': '\\mathsf', 'sans-serif-bold': '\\mathsf', monospace: '\\mathtt'
};

const WORD_VARIANTS = {
	normal: '\\mathrm', italic: '\\mathit', bold: '\\mathbf', 'bold-italic': '\\boldsymbol', 'sans-serif': '\\mathsf',
	monospace: '\\mathtt', 'double-struck': '\\mathbb', fraktur: '\\mathfrak', script: '\\mathcal'
};

const SIMPLE_ACCENTS = {
	dot: '\\dot', ddot: '\\ddot', check: '\\check', acute: '\\acute', grave: '\\grave', breve: '\\breve',
	arc: '\\overgroup', overbrace: '\\overbrace', underline: '\\underline', underbrace: '\\underbrace',
	leftvec: '\\overleftarrow'
};

const WIDE_ACCENTS = {
	bar: [ '\\bar', '\\overline' ], vec: [ '\\vec', '\\overrightarrow' ], hat: [ '\\hat', '\\widehat' ],
	tilde: [ '\\tilde', '\\widetilde' ]
};

const SPACING_WIDTHS = [
	[ 0.2, '\\,' ], [ 0.25, '\\:' ], [ 0.3, '\\;' ], [ 0.6, '\\ ' ], [ 1.5, '\\quad' ], [ Infinity, '\\qquad' ]
];

const NAMED_SPACES = {
	veryverythinmathspace: 0.0556, verythinmathspace: 0.1111, thinmathspace: 0.1667, mediummathspace: 0.2222,
	thickmathspace: 0.2778, verythickmathspace: 0.3333, veryverythickmathspace: 0.3889
};

/**
 * Converts a MathML `<math>` element, as WIRIS and other editors saved it, into LaTeX that MathLive can edit
 * and Temml can turn back into MathML.
 *
 * @param {Element} mathElement
 * @returns {{ latex: string, chemistry: boolean, lossy: string[] }} `lossy` names anything the LaTeX can't keep.
 */
export function mathmlToLatex( mathElement ) {
	const classes = ( mathElement.getAttribute( 'class' ) || '' ).split( /\s+/ );
	const state = { lossy: new Set(), variant: null, chemistry: classes.includes( CHEMISTRY_CLASS ) };

	return {
		latex: convertSequence( rootChildren( mathElement ), state ).replace( / {2,}/g, ' ' ).replace( /^ +|(?<!\\) +$/g, '' )
			.replace( COSEC, ( match, next ) => next ? `\\cosec ${ next }` : '\\cosec' ),
		chemistry: state.chemistry,
		lossy: [ ...state.lossy ]
	};
}

function rootChildren( mathElement ) {
	const children = elementChildren( mathElement );

	if ( children.length === 1 && [ 'mrow', 'mstyle' ].includes( children[ 0 ].localName ) &&
		!children[ 0 ].hasAttribute( 'mathvariant' ) && !isBox( children[ 0 ] ) ) {
		return rootChildren( children[ 0 ] );
	}

	return layoutChildren( mathElement );
}

// How the editor saves a box (see forPhones in normalise.js).
function isBox( node ) {
	return node.localName === 'mrow' && /border\s*:[^;]*solid/.test( node.getAttribute( 'style' ) || '' );
}

function elementChildren( node ) {
	return Array.from( node.children || [] );
}

// Elements plus any stray text that sits directly in a layout element.
function layoutChildren( node ) {
	return Array.from( node.childNodes ).filter( child => child.nodeType === 1 || ( child.nodeType === 3 && child.data.trim() ) );
}

function tokenText( node ) {
	return node.textContent.normalize( 'NFC' ).replace( INVISIBLE, '' ).replace( MATHML_WHITESPACE, '' );
}

function isLineBreak( node ) {
	return node.nodeType === 1 && node.localName === 'mspace' && node.getAttribute( 'linebreak' ) === 'newline';
}

function joinTex( parts ) {
	let out = '';

	for ( const part of parts ) {
		if ( !part ) {
			continue;
		}

		// A space after a comma stops Temml reading 1,2 as one number.
		if ( /\\[a-zA-Z]+$/.test( out ) && /^[a-zA-Z]/.test( part ) || /,$/.test( out ) && /^[0-9]/.test( part ) ) {
			out += ' ';
		}

		out += part;
	}

	return out;
}

// Rows and styles inside a row don't change the drawing, but WIRIS often opened a bracket inside one and closed it
// outside; flattening them first lets the brackets pair up.
function flattenLayout( nodes ) {
	return nodes.flatMap( node => node.nodeType === 1 && ( node.localName === 'mrow' && !isBox( node ) ||
		[ 'mstyle', 'mpadded' ].includes( node.localName ) && !node.hasAttribute( 'mathvariant' ) ) ?
		flattenLayout( layoutChildren( node ) ) : [ node ] );
}

function convertSequence( children, state ) {
	const nodes = flattenLayout( children );

	if ( nodes.some( isLineBreak ) ) {
		const lines = [ [] ];

		for ( const node of nodes ) {
			if ( isLineBreak( node ) ) {
				lines.push( [] );
			} else {
				lines[ lines.length - 1 ].push( node );
			}
		}

		return `\\begin{array}{l}${ joinRows( lines.map( line => convertSequence( line, state ) ) ) }\\end{array}`;
	}

	return convertItems( groupFences( nodes ), state );
}

// LaTeX reads \\[...] as a row break with a height, so a row that starts with [ needs something in front.
function joinRows( rows ) {
	return rows.map( ( row, index ) => index && /^\s*\[/.test( row ) ? `{}${ row }` : row ).join( '\\\\' );
}

function convertItems( items, state ) {
	return joinTex( items.map( item => item.fence ? convertFence( item, state ) : convertNode( item, state ) ) );
}

function convertFence( { open, close, items, scripts }, state ) {
	const openTex = DELIMITERS[ open ];
	const inner = convertItems( items, state );
	const fence = `\\left${ openTex }${ separatorAfterDelimiter( openTex, inner ) }${ inner }\\right${ DELIMITERS[ close ] }`;

	return scripts ? fence + scriptsTex( scripts, state ) : fence;
}

function scriptsTex( node, state ) {
	const [ , first, second ] = elementChildren( node );
	const script = child => child ? convertNode( child, state ) : '';

	if ( node.localName === 'msup' ) {
		return `^{${ script( first ) }}`;
	}

	if ( node.localName === 'msub' ) {
		return `_{${ script( first ) }}`;
	}

	return `_{${ script( first ) }}^{${ script( second ) }}`;
}

// WIRIS often put a power on the closing bracket alone: (x<msup>)2</msup>. That still closes the bracket.
function scriptedFence( node ) {
	if ( node.nodeType !== 1 || ![ 'msup', 'msub', 'msubsup' ].includes( node.localName ) ) {
		return null;
	}

	const base = elementChildren( node )[ 0 ];
	const char = base ? fenceText( base ) : null;

	return char && CLOSING_FENCES.has( char ) ? char : null;
}

function separatorAfterDelimiter( delimiter, inner ) {
	return /\\[a-zA-Z]+$/.test( delimiter ) && /^[a-zA-Z]/.test( inner ) ? ' ' : '';
}

// WIRIS saved keyboard brackets with stretchy="false"; those stay plain characters. Other brackets that pair up
// become \left ... \right, which grow with what they hold, as MathML brackets do.
function fenceText( node ) {
	if ( node.nodeType !== 1 || node.localName !== 'mo' || node.getAttribute( 'stretchy' ) === 'false' ) {
		return null;
	}

	const text = tokenText( node );

	return OPENING_FENCES.has( text ) || CLOSING_FENCES.has( text ) ? text : null;
}

function groupFences( nodes ) {
	const root = { items: [] };
	const stack = [ root ];
	const top = () => stack[ stack.length - 1 ];
	// A bracket with no partner keeps growing with its row: \left( ... \right. draws it as MathML did.
	const abandon = () => {
		const group = stack.pop();

		top().items.push( { fence: true, open: group.open, close: '', items: group.items } );
	};
	const close = ( char, scripts ) => {
		const group = stack.pop();

		top().items.push( { fence: true, open: group.open, close: char, items: group.items, scripts } );
	};

	for ( const node of nodes ) {
		const scriptedChar = scriptedFence( node );
		const char = scriptedChar || fenceText( node );
		const scripts = scriptedChar ? node : null;

		if ( char && SYMMETRIC_FENCES.has( char ) && stack.length > 1 && top().open === char ) {
			close( char, scripts );
		} else if ( char && CLOSING_FENCES.has( char ) && !SYMMETRIC_FENCES.has( char ) ) {
			while ( stack.length > 1 && SYMMETRIC_FENCES.has( top().open ) ) {
				abandon();
			}

			if ( stack.length > 1 ) {
				close( char, scripts );
			} else {
				root.items = [ { fence: true, open: '', close: char, items: root.items, scripts } ];
			}
		} else if ( char && OPENING_FENCES.has( char ) && !scripts ) {
			stack.push( { open: char, node, items: [] } );
		} else {
			top().items.push( node );
		}
	}

	while ( stack.length > 1 ) {
		abandon();
	}

	return root.items;
}

function convertNode( node, state ) {
	if ( node.nodeType === 3 ) {
		return escapeText( node.data.trim() );
	}

	switch ( node.localName ) {
		case 'mi':
			return convertIdentifier( node, state );
		case 'mn':
			return convertNumber( node, state );
		case 'mo':
			return convertOperator( node, state );
		case 'mtext':
		case 'ms':
			return convertText( node );
		case 'mspace':
			return convertSpace( node, state );
		case 'mstyle': {
			const inherited = state.variant;

			state.variant = node.getAttribute( 'mathvariant' ) || inherited;

			const tex = convertSequence( layoutChildren( node ), state );

			state.variant = inherited;

			return tex;
		}
		case 'mrow':
			if ( isBox( node ) ) {
				return `\\boxed{${ convertSequence( layoutChildren( node ), state ) }}`;
			}

			return convertSequence( layoutChildren( node ), state );
		case 'math':
		case 'mpadded':
		case 'merror':
		case 'mtd':
		case 'mtr':
			return convertSequence( layoutChildren( node ), state );
		case 'mphantom':
			return `\\phantom{${ convertSequence( layoutChildren( node ), state ) }}`;
		case 'semantics':
		case 'maction': {
			const first = elementChildren( node ).find( child => !child.localName.startsWith( 'annotation' ) );

			return first ? convertNode( first, state ) : '';
		}
		case 'annotation':
		case 'annotation-xml':
		case 'mprescripts':
		case 'none':
			return '';
		case 'mfrac':
			return convertFraction( node, state );
		case 'msqrt':
			return `\\sqrt{${ convertSequence( layoutChildren( node ), state ) }}`;
		case 'mroot': {
			const [ base, index ] = elementChildren( node );

			return `\\sqrt[${ index ? convertNode( index, state ) : '' }]{${ base ? convertNode( base, state ) : '' }}`;
		}
		case 'msup':
		case 'msub':
		case 'msubsup':
			return convertScripts( node, state );
		case 'munder':
		case 'mover':
		case 'munderover':
			return convertUnderOver( node, state );
		case 'mmultiscripts':
			return convertMultiscripts( node, state );
		case 'mfenced':
			return convertFenced( node, state );
		case 'menclose':
			return convertEnclose( node, state );
		case 'mtable':
			return convertTable( node, state );
		case 'mstack':
		case 'mlongdiv':
			return convertStack( node, state );
		default:
			state.lossy.add( `unknown element <${ node.localName }>` );

			return convertSequence( layoutChildren( node ), state );
	}
}

function splitVariant( text, variant ) {
	const chars = Array.from( text );
	const parts = chars.map( char => splitAlphanumeric( char ) );

	if ( parts.length && parts.every( Boolean ) && parts.every( part => part.variant === parts[ 0 ].variant ) ) {
		return { text: parts.map( part => part.char ).join( '' ), variant: parts[ 0 ].variant };
	}

	if ( parts.some( Boolean ) ) {
		return { text: chars.map( ( char, index ) => parts[ index ] ? parts[ index ].char : char ).join( '' ), variant };
	}

	return { text, variant };
}

function convertIdentifier( node, state ) {
	const accented = /^(\P{M})(\p{M})$/u.exec( tokenText( node ) );

	if ( accented && COMBINING_ACCENTS[ accented[ 2 ] ] ) {
		const base = identifierTex( splitVariant( accented[ 1 ], node.getAttribute( 'mathvariant' ) || state.variant ), state );

		return `${ COMBINING_ACCENTS[ accented[ 2 ] ] }{${ base }}`;
	}

	return identifierTex( splitVariant( tokenText( node ), node.getAttribute( 'mathvariant' ) || state.variant ), state );
}

function identifierTex( { text, variant }, state ) {
	const chars = Array.from( text );

	if ( !chars.length ) {
		return '';
	}

	if ( SPACE_ONLY.test( text ) ) {
		return chars.map( spaceCommand ).join( '' );
	}

	if ( chars.length === 1 ) {
		return convertSingleIdentifier( chars[ 0 ], variant, state );
	}

	if ( FUNCTION_NAMES.has( text ) && ( !variant || variant === 'normal' ) ) {
		return `\\${ text }`;
	}

	const command = WORD_VARIANTS[ variant || 'normal' ];

	if ( !command ) {
		state.lossy.add( `font ${ variant }` );
	}

	return `${ command || '\\mathrm' }{${ convertWord( text ) }}`;
}

function convertSingleIdentifier( char, variant, state ) {
	if ( LATIN.test( char ) || /^[0-9]$/.test( char ) ) {
		if ( !variant || variant === 'italic' ) {
			// A chemistry formula saves a bare letter upright, as ChemType drew it, so an italic one needs marking.
			return state.chemistry && LATIN.test( char ) ? `\\mathit{${ char }}` : char;
		}

		const command = LETTER_VARIANTS[ variant ];

		if ( !command ) {
			state.lossy.add( `font ${ variant }` );

			return char;
		}

		return `${ command }{${ char }}`;
	}

	const symbol = GREEK[ char ] || OPERATORS[ char ] || characterTex( char );

	if ( variant === 'normal' && GREEK[ char ] && char !== char.toUpperCase() ) {
		return `\\mathrm{${ symbol }}`;
	}

	return variant === 'bold' || variant === 'bold-italic' ? `\\boldsymbol{${ symbol }}` : symbol;
}

function convertWord( text ) {
	return joinTex( Array.from( text ).map( char => {
		if ( SPACE_ONLY.test( char ) ) {
			return '\\ ';
		}

		return GREEK[ char ] || OPERATORS[ char ] || characterTex( char );
	} ) );
}

// Temml turns an accented letter such as Ö into an accent over O, and ² or ₃ into a script; \char keeps the one
// character WIRIS saved.
function characterTex( char ) {
	const keep = char.normalize( 'NFD' ) !== char || /^[\u00b2\u00b3\u00b9\u2070-\u209f]$/.test( char );

	return keep ? `{\\char"${ char.codePointAt( 0 ).toString( 16 ).toUpperCase() }}` : char;
}

function convertNumber( node, state ) {
	const { text, variant } = splitVariant( tokenText( node ), node.getAttribute( 'mathvariant' ) || state.variant );
	const tex = joinTex( Array.from( text ).map( char => {
		if ( char === ',' ) {
			return '{,}';
		}

		if ( SPACE_ONLY.test( char ) ) {
			return '\\ ';
		}

		return /[0-9.]/.test( char ) ? char : GREEK[ char ] || OPERATORS[ char ] || characterTex( char );
	} ) );

	if ( variant === 'bold' ) {
		return `\\mathbf{${ tex }}`;
	}

	return Array.from( text ).length > 1 && /[A-Za-z]/.test( text ) ? `\\mathrm{${ tex }}` : tex;
}

function convertOperator( node, state ) {
	const raw = node.textContent.normalize( 'NFC' ).replace( INVISIBLE, '' );
	const text = raw.replace( MATHML_WHITESPACE, '' ) || ( raw ? ' ' : '' );

	if ( !text ) {
		return '';
	}

	if ( SPACE_ONLY.test( text ) ) {
		return Array.from( text ).map( spaceCommand ).join( '' );
	}

	const split = splitVariant( text, node.getAttribute( 'mathvariant' ) || state.variant );
	const letter = LATIN.test( split.text ) || Boolean( GREEK[ split.text ] );

	// The saved formula draws italic letters as an identifier, as WIRIS showed them.
	if ( split.variant === 'italic' && /^\p{L}+$/u.test( split.text ) || split.text !== text && !letter ) {
		return identifierTex( split, state );
	}

	if ( letter ) {
		// WIRIS wrote the d of dx as an operator; \mathop keeps it one, and keeps its bold.
		const styled = split.variant && split.variant !== 'normal';

		return `\\mathop{${ styled ? convertSingleIdentifier( split.text, split.variant, state ) : GREEK[ split.text ] || split.text }}`;
	}

	const chars = Array.from( text );
	let tex;

	if ( chars.length === 1 && characterTex( text ) !== text ) {
		tex = characterTex( text );
	} else if ( chars.length === 1 ) {
		tex = OPERATORS[ text ] || GREEK[ text ] || escapeText( text );
	} else if ( FUNCTION_NAMES.has( text ) ) {
		tex = `\\${ text }`;
	} else if ( /^[A-Za-z]+$/.test( text ) ) {
		tex = `\\mathrm{${ text }}`;
	} else {
		tex = joinTex( chars.map( char => OPERATORS[ char ] || GREEK[ char ] || escapeText( char ) ) );
	}

	return split.variant === 'bold' || split.variant === 'bold-italic' ? `\\boldsymbol{${ tex }}` : tex;
}

function spaceCommand( char ) {
	if ( char === '\u2009' || char === '\u200a' || char === '\u202f' ) {
		return '\\,';
	}

	if ( char === '\u2003' ) {
		return '\\quad';
	}

	return '\\ ';
}

function convertText( node ) {
	const text = node.textContent.replace( INVISIBLE, '' );

	if ( !text.trim() || SPACE_ONLY.test( text ) ) {
		return text ? Array.from( text ).map( spaceCommand ).join( '' ) : '';
	}

	const command = node.getAttribute( 'mathvariant' ) === 'bold' ? '\\textbf' : '\\text';

	return `${ command }{${ text.replace( /[\\{}$&#%_^~]/g, char => char === '\\' ? '' : char === '^' || char === '~' ? ' ' : `\\${ char }` ) }}`;
}

function convertSpace( node, state ) {
	if ( isLineBreak( node ) ) {
		state.lossy.add( 'line break inside a part of a formula' );

		return '\\ ';
	}

	const width = node.getAttribute( 'width' );

	if ( !width ) {
		return '';
	}

	const em = NAMED_SPACES[ width ] ?? ( width.endsWith( 'em' ) ? parseFloat( width ) : parseFloat( width ) / 16 );

	if ( !Number.isFinite( em ) || em <= 0 ) {
		return em < 0 ? '\\!' : '';
	}

	return SPACING_WIDTHS.find( ( [ limit ] ) => em <= limit )[ 1 ];
}

function escapeText( text ) {
	return Array.from( text ).map( char => OPERATORS[ char ] && /[%#$&{}_^\\~]/.test( char ) ? OPERATORS[ char ] : char ).join( '' );
}

function convertFraction( node, state ) {
	const [ numerator, denominator ] = elementChildren( node );
	const num = numerator ? convertNode( numerator, state ) : '';
	const den = denominator ? convertNode( denominator, state ) : '';
	const thickness = node.getAttribute( 'linethickness' );

	if ( node.getAttribute( 'bevelled' ) === 'true' ) {
		return `\\nicefrac{${ num }}{${ den }}`;
	}

	if ( thickness && /^0(\.0*)?([a-z]+)?$/.test( thickness ) ) {
		return `\\genfrac{}{}{0pt}{}{${ num }}{${ den }}`;
	}

	return `\\frac{${ num }}{${ den }}`;
}

function isEmptyNode( node ) {
	return !node || node.localName === 'none' || ( !node.textContent.replace( INVISIBLE, '' ).trim() && !elementChildren( node ).some( child => !isEmptyNode( child ) ) );
}

function isAtomic( node ) {
	switch ( node.localName ) {
		case 'mi':
		case 'mo':
			return true;
		case 'mn':
			return Array.from( tokenText( node ) ).length <= 1;
		case 'mfrac':
		case 'msqrt':
		case 'mroot':
		case 'mfenced':
		case 'menclose':
		case 'mover':
		case 'munder':
		case 'munderover':
		case 'mtable':
			return true;
		case 'mrow':
		case 'mstyle':
		case 'mpadded':
		case 'semantics': {
			const children = layoutChildren( node ).filter( child => child.nodeType === 1 && !child.localName.startsWith( 'annotation' ) );

			if ( children.length === 1 ) {
				return isAtomic( children[ 0 ] );
			}

			const items = groupFences( children );

			return items.length === 1 && Boolean( items[ 0 ].fence ) && !items[ 0 ].scripts;
		}
		default:
			return false;
	}
}

function scriptBase( node, state ) {
	if ( isEmptyNode( node ) ) {
		return '{}';
	}

	const tex = convertNode( node, state );

	return isAtomic( node ) || COSEC_BASE.test( tex ) ? tex : `{${ tex }}`;
}

function convertScripts( node, state ) {
	const [ base, first, second ] = elementChildren( node );
	const baseTex = scriptBase( base, state );
	const script = child => child ? convertNode( child, state ) : '';

	if ( node.localName === 'msup' ) {
		return `${ baseTex }^{${ script( first ) }}`;
	}

	if ( node.localName === 'msub' ) {
		return `${ baseTex }_{${ script( first ) }}`;
	}

	return `${ baseTex }_{${ script( first ) }}^{${ script( second ) }}`;
}

function singleOperatorText( node ) {
	if ( !node ) {
		return null;
	}

	if ( node.localName === 'mo' ) {
		return tokenText( node );
	}

	if ( [ 'mrow', 'mstyle', 'mpadded' ].includes( node.localName ) ) {
		const children = elementChildren( node );

		return children.length === 1 ? singleOperatorText( children[ 0 ] ) : null;
	}

	return null;
}

function isSingleCharacter( node ) {
	if ( [ 'mi', 'mn', 'mo' ].includes( node.localName ) ) {
		return Array.from( tokenText( node ) ).length === 1;
	}

	const children = elementChildren( node );

	return [ 'mrow', 'mstyle' ].includes( node.localName ) && children.length === 1 && isSingleCharacter( children[ 0 ] );
}

function convertUnderOver( node, state ) {
	const [ base, first, second ] = elementChildren( node );
	const present = child => isEmptyNode( child ) ? null : child;
	const under = node.localName === 'mover' ? null : present( first );
	const over = present( node.localName === 'mover' ? first : node.localName === 'munderover' ? second : null );
	const baseText = base && [ 'mo', 'mi' ].includes( base.localName ) ? tokenText( base ) : singleOperatorText( base );
	const part = child => child ? convertNode( child, state ) : '';

	if ( !base ) {
		return '';
	}

	if ( !under && !over ) {
		return convertNode( base, state );
	}

	if ( baseText && LIMIT_OPERATORS.has( baseText ) ) {
		return `${ convertNode( base, state ) }\\limits${ under ? `_{${ part( under ) }}` : '' }${ over ? `^{${ part( over ) }}` : '' }`;
	}

	const overAccent = over && !under ? OVER_ACCENTS[ singleOperatorText( over ) ] : null;
	const underAccent = under && !over ? UNDER_ACCENTS[ singleOperatorText( under ) ] : null;
	const arrow = baseText ? EXTENSIBLE_ARROWS[ baseText ] : null;

	if ( arrow && !overAccent && !underAccent ) {
		return `${ arrow }${ under ? `[${ part( under ) }]` : '' }{${ part( over ) }}`;
	}

	if ( overAccent || underAccent ) {
		const kind = overAccent || underAccent;
		const inner = convertNode( base, state );

		if ( WIDE_ACCENTS[ kind ] ) {
			return `${ WIDE_ACCENTS[ kind ][ isSingleCharacter( base ) ? 0 : 1 ] }{${ inner }}`;
		}

		return `${ SIMPLE_ACCENTS[ kind ] }{${ inner }}`;
	}

	let tex = convertNode( base, state );

	if ( under ) {
		tex = `\\underset{${ part( under ) }}{${ tex }}`;
	}

	if ( over ) {
		tex = `\\overset{${ part( over ) }}{${ tex }}`;
	}

	return tex;
}

function convertMultiscripts( node, state ) {
	const [ base, ...rest ] = elementChildren( node );
	const post = [];
	const pre = [];
	let target = post;

	for ( const child of rest ) {
		if ( child.localName === 'mprescripts' ) {
			target = pre;
		} else {
			target.push( child );
		}
	}

	const scripts = list => {
		let tex = '';

		for ( let index = 0; index < list.length; index += 2 ) {
			const sub = isEmptyNode( list[ index ] ) ? '' : convertNode( list[ index ], state );
			const sup = isEmptyNode( list[ index + 1 ] ) ? '' : convertNode( list[ index + 1 ], state );

			tex += `${ sub ? `_{${ sub }}` : '' }${ sup ? `^{${ sup }}` : '' }`;
		}

		return tex;
	};

	const preTex = scripts( pre );
	const postTex = scripts( post );

	return `${ preTex ? `{}${ preTex }` : '' }${ base ? scriptBase( base, state ) : '{}' }${ postTex }`;
}

function convertFenced( node, state ) {
	const open = node.getAttribute( 'open' ) ?? '(';
	const close = node.getAttribute( 'close' ) ?? ')';

	// How the editor saves growing round brackets: they sit inside, the <mfenced> only draws them on phones.
	if ( !open && !close && elementChildren( node ).length === 1 ) {
		return convertNode( elementChildren( node )[ 0 ], state );
	}

	const separators = Array.from( ( node.getAttribute( 'separators' ) ?? ',' ).replace( /\s/g, '' ) );
	const children = elementChildren( node );
	const delimiter = char => {
		if ( char in DELIMITERS ) {
			return DELIMITERS[ char ];
		}

		state.lossy.add( `bracket ${ char }` );

		return '.';
	};
	const parts = [];

	children.forEach( ( child, index ) => {
		if ( index > 0 && separators.length ) {
			const separator = separators[ Math.min( index - 1, separators.length - 1 ) ];

			parts.push( OPERATORS[ separator ] || separator );
		}

		parts.push( convertNode( child, state ) );
	} );

	const openTex = delimiter( open );
	const inner = joinTex( parts );

	return `\\left${ openTex }${ separatorAfterDelimiter( openTex, inner ) }${ inner }\\right${ delimiter( close ) }`;
}

function convertEnclose( node, state ) {
	const notations = ( node.getAttribute( 'notation' ) || 'longdiv' ).split( /\s+/ ).filter( Boolean );
	let tex = convertSequence( layoutChildren( node ), state );

	if ( notations.includes( 'updiagonalstrike' ) && notations.includes( 'downdiagonalstrike' ) ) {
		tex = `\\xcancel{${ tex }}`;
	} else if ( notations.includes( 'updiagonalstrike' ) ) {
		tex = `\\cancel{${ tex }}`;
	} else if ( notations.includes( 'downdiagonalstrike' ) ) {
		tex = `\\bcancel{${ tex }}`;
	}

	for ( const notation of notations ) {
		if ( notation === 'box' ) {
			tex = `\\boxed{${ tex }}`;
		} else if ( notation === 'top' ) {
			tex = `\\overline{${ tex }}`;
		} else if ( notation === 'bottom' ) {
			tex = `\\underline{${ tex }}`;
		} else if ( /^[a-z]+$/.test( notation ) && !notation.endsWith( 'diagonalstrike' ) ) {
			tex = `\\enclose{${ notation }}{${ tex }}`;
		} else if ( !notation.endsWith( 'diagonalstrike' ) ) {
			state.lossy.add( `enclosure ${ notation }` );
		}
	}

	return tex;
}

function convertTable( node, state ) {
	const rows = elementChildren( node ).filter( row => row.localName === 'mtr' || row.localName === 'mlabeledtr' );
	const cells = rows.map( row => {
		let rowCells = elementChildren( row ).filter( cell => cell.localName === 'mtd' );

		if ( row.localName === 'mlabeledtr' ) {
			state.lossy.add( 'equation label' );
			rowCells = rowCells.slice( 1 );
		}

		return rowCells.map( cell => convertSequence( layoutChildren( cell ), state ) );
	} );
	const columns = Math.max( 1, ...cells.map( row => row.length ) );
	const aligns = ( node.getAttribute( 'columnalign' ) || '' ).split( /\s+/ ).filter( Boolean );
	const columnLines = ( node.getAttribute( 'columnlines' ) || '' ).split( /\s+/ ).filter( Boolean );
	const rowLines = ( node.getAttribute( 'rowlines' ) || '' ).split( /\s+/ ).filter( Boolean );
	const hasLines = columnLines.some( line => line !== 'none' ) || rowLines.some( line => line !== 'none' );
	const hasAlign = aligns.some( align => align !== 'center' );
	const body = cells.map( ( row, index ) => {
		const line = index > 0 && rowLines.length && rowLines[ Math.min( index - 1, rowLines.length - 1 ) ] !== 'none' ? '\\hline ' : '';
		const text = row.join( '&' );

		return index === 0 ? text : `\\\\${ line }${ !line && /^\s*\[/.test( text ) ? '{}' : '' }${ text }`;
	} ).join( '' );

	if ( !hasLines && !hasAlign ) {
		return `\\begin{matrix}${ body }\\end{matrix}`;
	}

	let spec = '';

	for ( let column = 0; column < columns; column++ ) {
		const align = aligns[ Math.min( column, aligns.length - 1 ) ] || 'center';

		spec += align[ 0 ] === 'l' ? 'l' : align[ 0 ] === 'r' ? 'r' : 'c';

		if ( column < columns - 1 && columnLines.length && columnLines[ Math.min( column, columnLines.length - 1 ) ] !== 'none' ) {
			spec += '|';
		}
	}

	return `\\begin{array}{${ spec }}${ body }\\end{array}`;
}

function convertStack( node, state ) {
	state.lossy.add( 'long arithmetic layout' );

	const rows = [];

	for ( const child of elementChildren( node ) ) {
		if ( child.localName === 'msline' ) {
			rows.push( '\\hline' );
		} else if ( child.localName !== 'mscarries' ) {
			rows.push( convertNode( child, state ) );
		}
	}

	return `\\begin{array}{r}${ rows.join( '\\\\' ).replace( /\\\\\\hline\\\\/g, '\\\\\\hline ' ) }\\end{array}`;
}
