import { test } from 'node:test';
import assert from 'node:assert/strict';

import { toFieldLatex, fromFieldLatex } from '../src/math/ui/fieldlatex.js';

const LINED_TABLE = '\\begin{array}{c|c}a & b\\\\\\hline 3 & 4\\end{array}';

test( 'field LaTeX: a line under a row goes in as a tiny row gap and comes back as \\hline', () => {
	assert.equal( toFieldLatex( LINED_TABLE ), '\\begin{array}{c|c}a & b\\\\[0.01pt]3 & 4\\end{array}' );
	// MathLive writes the gap back with a space in the unit and after the bracket.
	assert.equal( fromFieldLatex( '\\begin{array}{c|c}a & b\\\\[0.01 pt] 3 & 4\\end{array}' ), LINED_TABLE );
	assert.equal( fromFieldLatex( toFieldLatex( LINED_TABLE ) ), LINED_TABLE );
} );

test( 'field LaTeX: a line after the last row, and commands that only start with hline, stay as they are', () => {
	const lastRow = '\\begin{array}{c}a\\\\\\hline\\end{array}';
	const otherCommand = 'a\\\\\\hlineb';

	assert.equal( toFieldLatex( lastRow ), lastRow );
	assert.equal( toFieldLatex( otherCommand ), otherCommand );
} );

test( 'field LaTeX: a strike-through is drawn through the letters, and the field\'s drawing options are not saved', () => {
	assert.equal( toFieldLatex( '\\enclose{horizontalstrike}{II}' ), '\\enclose{horizontalstrike}[padding="0"]{II}' );
	assert.equal( fromFieldLatex( '\\enclose{horizontalstrike}[shadow="none",solid currentColor]{II}' ), '\\enclose{horizontalstrike}{II}' );
	assert.equal( fromFieldLatex( '\\enclose{box}[padding="0"]{x}+\\enclose{top}[shadow="none"]{y}' ), '\\enclose{box}{x}+\\enclose{top}{y}' );
} );

test( 'field LaTeX: other enclosures and LaTeX without tables or strikes pass through unchanged', () => {
	for ( const latex of [ '\\enclose{box}{x}', '\\frac{1}{2}', 'x_{3(g)}', '\\begin{matrix}a\\\\b\\end{matrix}' ] ) {
		assert.equal( toFieldLatex( latex ), latex );
		assert.equal( fromFieldLatex( latex ), latex );
	}
} );
