import temml from 'temml';

import { normaliseMathml } from './normalise.js';

const MACROS = {
	// Temml 0.14 draws \overset with an ordinary base as a superscript. \stackrel stacks it, and the extra braces
	// stop it wrapping a multi-letter base in <mo>.
	'\\overset': '\\stackrel{#1}{{#2}}',
	// MathLive draws \nicefrac slanted; Temml has no slanted fraction, so we mark it and the normaliser sets bevelled.
	'\\nicefrac': '\\class{c54-bevelled}{\\frac{#1}{#2}}',
	// MathLive draws \enclose{horizontalstrike}{x} and the other WIRIS enclosures; the normaliser turns the mark
	// back into <menclose>.
	'\\enclose': '\\class{c54-enclose-#1}{#2}',
	// MathLive's keyboard writes these; Temml doesn't know them.
	'\\differentialD': '\\mathrm{d}',
	'\\capitalDifferentialD': '\\mathrm{D}',
	'\\exponentialE': '\\mathrm{e}',
	'\\imaginaryI': '\\mathrm{i}',
	'\\imaginaryJ': '\\mathrm{j}',
	// Typing two primes, as in f'', writes \doubleprime.
	'\\doubleprime': '\\dprime',
	'\\tripleprime': '\\trprime'
};

// A chemistry formula draws bare letters upright, so \mathit has to survive into the MathML as a mark.
const CHEMISTRY_MACROS = {
	'\\mathit': '\\class{c54-italic}{{\\it #1}}'
};

const TRUSTED_CLASS = /^c54-(bevelled|italic|enclose-[a-z]+)$/;

const TEXT_COMMAND = /^\\(?:text[a-z]*|mbox|operatorname\*?)\s*\{/;

const PLACEHOLDER = /\\placeholder(?:\[[^\]]*\])?\{([^{}]*)\}/g;

// MathLive writes its drawing options for \enclose in brackets, which Temml would read as part of the formula.
const ENCLOSE_OPTIONS = /\\enclose\{([^{}]*)\}\[[^\]]*\]/g;

/**
 * Turns LaTeX from the formula window into the MathML we save.
 *
 * @param {string} latex
 * @param {{ chemistry?: boolean, display?: boolean, parseHtml?: (html: string) => Document }} [options]
 * @returns {string}
 * @throws {Error} When the LaTeX can't be drawn.
 */
export function latexToMathml( latex, { chemistry = false, display = false, parseHtml = parseWithDomParser } = {} ) {
	const tex = latex.replace( PLACEHOLDER, '{$1}' ).replace( ENCLOSE_OPTIONS, '\\enclose{$1}' );
	const markup = temml.renderToString( spaceCommasBetweenNumbers( tex ), {
		annotate: false,
		throwOnError: true,
		macros: chemistry ? { ...MACROS, ...CHEMISTRY_MACROS } : { ...MACROS },
		trust: context => context.command === '\\class' && TRUSTED_CLASS.test( context.class )
	} );
	const math = parseHtml( markup ).querySelector( 'math' );

	if ( !math ) {
		throw new Error( 'The formula could not be drawn.' );
	}

	return normaliseMathml( math, { chemistry, display, uprightLetters: chemistry } );
}

// Temml reads 1,2 as one number. WIRIS saved a comma typed between numbers as a comma between two numbers, and the
// importer writes it with a space after the comma, but MathLive drops that space. A comma inside a number, as in
// 1,000, comes from the importer as 1{,}000 and is left alone, as is anything inside \text.
function spaceCommasBetweenNumbers( latex ) {
	const textGroups = [];
	let depth = 0;
	let out = '';

	for ( let index = 0; index < latex.length; index++ ) {
		const textCommand = TEXT_COMMAND.exec( latex.slice( index ) );

		if ( textCommand ) {
			depth++;
			textGroups.push( depth );
			out += textCommand[ 0 ];
			index += textCommand[ 0 ].length - 1;

			continue;
		}

		const char = latex[ index ];

		if ( char === '\\' ) {
			out += latex.slice( index, index + 2 );
			index++;

			continue;
		}

		if ( char === '{' ) {
			depth++;
		} else if ( char === '}' ) {
			if ( textGroups[ textGroups.length - 1 ] === depth ) {
				textGroups.pop();
			}

			depth--;
		}

		out += char === ',' && !textGroups.length && latex[ index - 1 ] !== '{' && /[0-9]/.test( latex[ index + 1 ] || '' ) ? ', ' : char;
	}

	return out;
}

function parseWithDomParser( html ) {
	return new DOMParser().parseFromString( html, 'text/html' );
}
