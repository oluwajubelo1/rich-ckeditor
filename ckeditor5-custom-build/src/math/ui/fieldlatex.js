// What the formula window changes in a formula's LaTeX on its way into the MathLive field and back, for things
// MathLive can't draw or keep as they are.

// MathLive has no line between table rows. A line under a row goes through the field as a tiny gap under that row,
// which MathLive keeps while cells are typed in and rows or columns added, and becomes \hline again on the way out.
// A line after the last row has no row to carry it and stays \hline, which the field keeps as a macro.
const ROW_LINE = /\\\\\s*\\hline(?![a-zA-Z])(?!\s*\\end\{)\s*/g;
const ROW_LINE_IN_FIELD = /\\\\\[0\.01 ?pt\]\s*/g;
const ROW_LINE_GAP = '\\\\[0.01pt]';

// MathLive draws a horizontal strike below the letters unless the padding is 0. It also writes its drawing options
// for \enclose in brackets, which nothing else reads.
const STRIKE = /\\enclose\{([^{}]*\bhorizontalstrike\b[^{}]*)\}(?!\[)/g;
const ENCLOSE_OPTIONS = /\\enclose\{([^{}]*)\}\[[^\]]*\]/g;

/**
 * @param {string} latex A saved formula's LaTeX, or a palette item's.
 * @returns {string} The LaTeX to give the field.
 */
export function toFieldLatex( latex ) {
	return latex
		.replace( ROW_LINE, ROW_LINE_GAP )
		.replace( STRIKE, '\\enclose{$1}[padding="0"]' );
}

/**
 * @param {string} latex What the field gives out.
 * @returns {string} The formula's LaTeX.
 */
export function fromFieldLatex( latex ) {
	return latex
		.replace( ROW_LINE_IN_FIELD, '\\\\\\hline ' )
		.replace( ENCLOSE_OPTIONS, '\\enclose{$1}' );
}
