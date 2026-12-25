import { latexToMathml } from './from-latex.js';
import { normaliseMathml } from './normalise.js';
import { KEPT_BLANK } from './symbols.js';
import { mathmlToLatex } from './to-latex.js';

// What the phone app's formula converter draws. It skips any other element together with what it holds.
const PHONE_ELEMENTS = new Set( [
	'mrow', 'mfrac', 'msqrt', 'mroot', 'msub', 'msup', 'msubsup', 'munder', 'mover', 'munderover', 'mmultiscripts',
	'mprescripts', 'mtable', 'mtr', 'mtd'
] );
// It copies these into its LaTeX, where they mean something else.
const MISREAD_SIGNS = /[%$&_^~]/;

/**
 * Rewrites a formula that the phone app can't show in full the way the formula window would save it. Most of these
 * were pasted from web pages, which wrap a formula in <semantics>: the phone shows nothing at all.
 *
 * Every other formula comes back exactly as it was, and so does one that would not stay the same formula.
 *
 * @param {string} mathml
 * @param {{ parseHtml?: (html: string) => ParentNode }} [options]
 * @returns {string}
 */
export function repairForPhones( mathml, { parseHtml = parseWithDomParser } = {} ) {
	const math = parseHtml( mathml ).querySelector( 'math' );

	if ( !math ) {
		return mathml;
	}

	const losesPart = phoneLosesPart( math );

	if ( !losesPart && !math.textContent.includes( '\u00a0' ) ) {
		return mathml;
	}

	try {
		const { latex, chemistry } = mathmlToLatex( math );
		const saved = latexToMathml( latex, { chemistry, display: math.getAttribute( 'display' ) === 'block', parseHtml } );
		const savedMath = parseHtml( saved ).querySelector( 'math' );

		// The window marks a blank only where the phone would run two words together.
		return ( losesPart || savedMath.textContent.includes( KEPT_BLANK ) ) && isSameFormula( math, savedMath ) ? saved : mathml;
	} catch ( error ) {
		return mathml;
	}
}

function phoneLosesPart( math ) {
	return Array.from( math.querySelectorAll( '*' ) ).some( node => {
		switch ( node.localName ) {
			case 'mi':
			case 'mn':
			case 'mo':
				return MISREAD_SIGNS.test( node.textContent );
			case 'mspace':
				return node.getAttribute( 'linebreak' ) === 'newline';
			case 'mfenced':
				// Drawn with round brackets, whatever it asks for: |x| shows as (x). Beside a table our bars stay too
				// short to help.
				return /[|‖]/.test( node.getAttribute( 'open' ) || '' ) && !node.querySelector( 'mtable' );
			default:
				// The round brackets we save in <mstyle> are skipped on purpose (growingRoundBrackets).
				return !PHONE_ELEMENTS.has( node.localName ) && /[^\s()]/.test( node.textContent );
		}
	} );
}

function isSameFormula( first, second ) {
	return normaliseMathml( first, { canonical: true } ) === normaliseMathml( second, { canonical: true } );
}

function parseWithDomParser( html ) {
	return new DOMParser().parseFromString( html, 'text/html' );
}
