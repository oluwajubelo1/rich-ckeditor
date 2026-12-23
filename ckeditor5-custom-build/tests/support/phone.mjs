import { parseMath } from './dom.mjs';

// The tags the phone app's formula renderer draws. It skips any other tag together with everything inside it.
export const PHONE_TAGS = [
	'math', 'mrow', 'mtr', 'msup', 'msub', 'munder', 'mover', 'msubsup', 'munderover', 'mfrac', 'mlongdiv', 'msqrt',
	'mroot', 'mfenced', 'mi', 'mn', 'mo', 'mtable', 'mtd', 'mmultiscripts', 'mprescripts'
];

// WIRIS saves these three as well, so the phone shows them exactly as it shows WIRIS formulas today: mspace and none
// hold nothing, and the phone has no tag that draws a box or a strike.
export const SAME_AS_WIRIS = [ 'mspace', 'none', 'menclose' ];

// Skipped on purpose: the <mfenced> around the brackets draws growing round brackets on the phone instead, and a %
// would hide the rest of the formula there.
const SKIPPED_ON_PURPOSE = new RegExp( [
	/<mfenced open="" close=""><mrow><mstyle><mo>\(<\/mo><\/mstyle>|<mstyle><mo>\)<\/mo><\/mstyle><\/mrow><\/mfenced>/.source,
	/<mstyle><mo>%<\/mo><\/mstyle>/.source
].join( '|' ), 'g' );

/**
 * The tags in saved MathML that the phone app would skip.
 *
 * @param {string} mathml
 * @returns {string[]}
 */
export function tagsThePhoneSkips( mathml ) {
	return ( withoutSkippedOnPurpose( mathml ).match( /(?<=<)[a-z]+/g ) || [] )
		.filter( tag => !PHONE_TAGS.includes( tag ) && !SAME_AS_WIRIS.includes( tag ) );
}

/**
 * Saved MathML without the brackets and percent signs the phone skips on purpose.
 *
 * @param {string} mathml
 * @returns {string}
 */
export function withoutSkippedOnPurpose( mathml ) {
	return mathml.replace( SKIPPED_ON_PURPOSE, '' );
}

const PARTS = { mfrac: 2, msub: 2, msup: 2, msubsup: 3, munder: 2, mover: 2, munderover: 3, mroot: 2 };

/**
 * Scripts, fractions and roots in saved MathML that don't have all their parts. The phone draws nothing for one.
 *
 * @param {string} mathml
 * @returns {string[]}
 */
export function partsMissing( mathml ) {
	return [ ...parseMath( mathml ).querySelectorAll( Object.keys( PARTS ).join( ',' ) ) ]
		.filter( element => element.children.length !== PARTS[ element.localName ] )
		.map( element => element.outerHTML );
}

const PHONE_WORDS = {
	sin: '\\sin', sinh: '\\sinh', csc: '\\csc', csch: 'csch', cos: '\\cos', cosh: '\\cosh', sec: '\\sec', sech: '\\sech',
	tan: '\\tan', tanh: '\\tanh', cot: '\\cot', coth: '\\coth', log: '\\log', ln: '\\ln', '{': '\\{', '}': '\\}'
};

/**
 * The LaTeX the phone app draws for saved MathML: a copy of _parseMathRecursive in flutter_html_math 3.0.0
 * (lib/flutter_html_math.dart), the converter the app's HtmlText uses. If that LaTeX doesn't parse, the app draws
 * every formula of the note in this one's place.
 *
 * @param {string} mathml
 * @returns {string}
 */
export function phoneLatex( mathml ) {
	return convert( parseMath( mathml ), '' );
}

function convert( node, parsed ) {
	const children = [ ...node.children ];
	const name = node.localName;

	if ( [ 'math', 'mrow', 'mtr' ].includes( name ) ) {
		for ( const child of children ) {
			parsed = convert( child, parsed );
		}
	}

	if ( [ 'msup', 'msub', 'munder', 'mover' ].includes( name ) && children.length === 2 ) {
		parsed = convert( children[ 0 ], parsed );
		parsed = `${ convert( children[ 1 ], `${ parsed }${ name === 'msup' || name === 'mover' ? '^' : '_' }{` ) }}`;
	}

	if ( ( name === 'msubsup' || name === 'munderover' ) && children.length === 3 ) {
		parsed = convert( children[ 0 ], parsed );
		parsed = `${ convert( children[ 1 ], `${ parsed }_{` ) }}`;
		parsed = `${ convert( children[ 2 ], `${ parsed }^{` ) }}`;
	}

	if ( name === 'mfrac' && children.length === 2 ) {
		parsed = `${ convert( children[ 0 ], `${ parsed }\\frac{` ) }}`;
		parsed = `${ convert( children[ 1 ], `${ parsed }{` ) }}`;
	}

	if ( name === 'msqrt' ) {
		parsed += '\\sqrt{';

		for ( const child of children ) {
			parsed = convert( child, parsed );
		}

		parsed += '}';
	}

	if ( name === 'mroot' && children.length === 2 ) {
		parsed = `${ convert( children[ 1 ], `${ parsed }\\sqrt[` ) }]`;
		parsed = `${ convert( children[ 0 ], `${ parsed }{` ) }}`;
	}

	if ( name === 'mfenced' ) {
		parsed += `\\left(${ children.map( child => convert( child, '' ) ).join( ', ' ) }\\right)`;
	}

	if ( [ 'mi', 'mn', 'mo' ].includes( name ) ) {
		const text = node.textContent.trim();

		parsed += PHONE_WORDS[ text ] ?? ( text.startsWith( '&' ) && text.endsWith( ';' ) ? `\\${ text.slice( 1, -1 ) }` : text );
	}

	if ( name === 'mtable' ) {
		parsed += `\\begin{matrix}${ children.map( child => convert( child, '' ) ).join( ' \\\\' ) }\\end{matrix}`;
	}

	if ( name === 'mtd' ) {
		for ( const child of children ) {
			parsed = convert( child, parsed );
		}

		parsed += ' & ';
	}

	if ( name === 'mmultiscripts' ) {
		const scripts = { pre: [ '', '' ], post: [ '', '' ] };
		let side = 'post';
		let slot = 0;

		for ( const child of children.slice( 1 ) ) {
			if ( child.localName === 'mprescripts' ) {
				side = 'pre';
				slot = 0;
				continue;
			}

			scripts[ side ][ slot ] = convert( child, scripts[ side ][ slot ] );
			slot = 1 - slot;
		}

		const mark = ( prefix, text ) => text ? `${ prefix }${ text }` : '';

		parsed += `{}${ mark( '_', scripts.pre[ 0 ] ) }${ mark( '^', scripts.pre[ 1 ] ) } ${ convert( children[ 0 ], '' ) }` +
			`${ mark( '_', scripts.post[ 0 ] ) }${ mark( '^', scripts.post[ 1 ] ) } `;
	}

	return parsed;
}
