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
	'\\imaginaryJ': '\\mathrm{j}'
};

const PLACEHOLDER = /\\placeholder(?:\[[^\]]*\])?\{([^{}]*)\}/g;

/**
 * Turns LaTeX from the formula window into the MathML we save.
 *
 * @param {string} latex
 * @param {{ chemistry?: boolean, display?: boolean, parseHtml?: (html: string) => Document }} [options]
 * @returns {string}
 * @throws {Error} When the LaTeX can't be drawn.
 */
export function latexToMathml( latex, { chemistry = false, display = false, parseHtml = parseWithDomParser } = {} ) {
	const markup = temml.renderToString( latex.replace( PLACEHOLDER, '{$1}' ), {
		annotate: false,
		throwOnError: true,
		macros: { ...MACROS },
		trust: context => context.command === '\\class' && /^c54-(bevelled|enclose-[a-z]+)$/.test( context.class )
	} );
	const math = parseHtml( markup ).querySelector( 'math' );

	if ( !math ) {
		throw new Error( 'The formula could not be drawn.' );
	}

	return normaliseMathml( math, { chemistry, display } );
}

function parseWithDomParser( html ) {
	return new DOMParser().parseFromString( html, 'text/html' );
}
