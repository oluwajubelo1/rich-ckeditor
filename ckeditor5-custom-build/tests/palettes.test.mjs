import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MATH_PALETTES, CHEMISTRY_PALETTE, insertedLatex } from '../src/math/ui/palettes.js';
import { latexToMathml } from '../src/math/mathml/from-latex.js';
import { document } from './support/dom.mjs';
import { tagsThePhoneSkips } from './support/phone.mjs';

const parseHtml = html => {
	const holder = document.createElement( 'div' );

	holder.innerHTML = html;

	return holder;
};
const save = ( latex, chemistry ) => latexToMathml( latex, { chemistry, parseHtml } );
const PALETTES = [ ...MATH_PALETTES.map( palette => [ palette, false ] ), [ CHEMISTRY_PALETTE, true ] ];
const MATRIX_COMMANDS = [ 'addRowAfter', 'addColumnAfter', 'removeRow', 'removeColumn' ];

for ( const [ palette, chemistry ] of PALETTES ) {
	test( `palette ${ palette.label }: every item saves, empty or filled in, as tags the phone app draws`, () => {
		for ( const paletteItem of palette.items.filter( candidate => candidate.insert ) ) {
			const empty = insertedLatex( paletteItem );
			const filled = paletteItem.insert.replace( /#[0@?]/g, 'x' );

			for ( const latex of [ empty, filled ] ) {
				assert.deepEqual( tagsThePhoneSkips( save( latex, chemistry ) ), [], `${ paletteItem.title }: ${ latex }` );
			}
		}
	} );

	test( `palette ${ palette.label }: every item has its own name`, () => {
		const titles = palette.items.map( paletteItem => paletteItem.title );

		assert.ok( titles.every( Boolean ) );
		assert.equal( new Set( titles ).size, titles.length );
	} );
}

test( 'palettes: the actions are commands the field has', () => {
	const actions = MATH_PALETTES.flatMap( palette => palette.items ).filter( paletteItem => paletteItem.command );

	assert.deepEqual( actions.map( paletteItem => paletteItem.command ).sort(), [ ...MATRIX_COMMANDS, 'text' ].sort() );
} );

test( 'chemistry palette: states and charges save like ChemType saved them', () => {
	const fill = ( title, base ) => CHEMISTRY_PALETTE.items.find( paletteItem => paletteItem.title === title ).insert.replace( '#@', base );

	assert.match( save( fill( 'Aqueous (aq)', 'Na' ), true ),
		/<msub><mi>Na<\/mi><mrow><mo stretchy="false">\(<\/mo><mi>aq<\/mi><mo stretchy="false">\)<\/mo><\/mrow><\/msub>/ );
	assert.match( save( fill( 'Charge 2+', 'Fe' ), true ), /<msup><mi>Fe<\/mi><mrow><mn>2<\/mn><mo>\+<\/mo><\/mrow><\/msup>/ );
	assert.match( save( fill( 'Gas (g)', 'H' ), true ), /<msub><mi mathvariant="normal">H<\/mi><mrow><mo stretchy="false">\(<\/mo><mi mathvariant="normal">g<\/mi>/ );
} );
