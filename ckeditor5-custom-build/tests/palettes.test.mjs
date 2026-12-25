import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MATH_PALETTES, CHEMISTRY_PALETTE, MATH_SHORTCUTS, insertedLatex } from '../src/math/ui/palettes.js';
import { latexToMathml } from '../src/math/mathml/from-latex.js';
import { parseHtml } from './support/dom.mjs';
import temml from 'temml';

import { partsMissing, phoneLatex, tagsThePhoneSkips } from './support/phone.mjs';

const save = ( latex, chemistry ) => latexToMathml( latex, { chemistry, parseHtml } );
const PALETTES = [ ...MATH_PALETTES.map( palette => [ palette, false ] ), [ CHEMISTRY_PALETTE, true ] ];
const MATRIX_COMMANDS = [ 'addRowAfter', 'addColumnAfter', 'removeRow', 'removeColumn' ];

// Items the phone app draws with its fallback converter (see phoneLatex): a # as it is, and a label on a brace, which is
// a second script on the brace's script.
const PHONE_CANNOT_READ = new Set( [ 'Hash', 'Brace over', 'Brace under' ] );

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

	test( `palette ${ palette.label }: the phone app can read every item, empty or filled in`, () => {
		for ( const paletteItem of palette.items.filter( candidate => candidate.insert && !PHONE_CANNOT_READ.has( candidate.title ) ) ) {
			for ( const latex of [ insertedLatex( paletteItem ), paletteItem.insert.replace( /#[0@?]/g, 'x' ) ] ) {
				const tex = phoneLatex( save( latex, chemistry ) );

				assert.doesNotThrow( () => temml.renderToString( tex, { throwOnError: true } ), `${ paletteItem.title }: ${ tex }` );
			}
		}
	} );

	test( `palette ${ palette.label }: every item keeps all the parts of its scripts and fractions`, () => {
		for ( const paletteItem of palette.items.filter( candidate => candidate.insert ) ) {
			for ( const latex of [ insertedLatex( paletteItem ), paletteItem.insert.replace( /#[0@?]/g, 'x' ), paletteItem.insert.replace( /#[0@?]/g, 'Ab' ) ] ) {
				assert.deepEqual( partsMissing( save( latex, chemistry ) ), [], `${ paletteItem.title }: ${ latex }` );
			}
		}
	} );

	test( `palette ${ palette.label }: every item has its own name`, () => {
		const titles = palette.items.map( paletteItem => paletteItem.title );

		assert.ok( titles.every( Boolean ) );
		assert.equal( new Set( titles ).size, titles.length );
	} );
}

const SIZED_MATRICES = MATH_PALETTES.flatMap( palette => palette.items ).filter( paletteItem => paletteItem.insertSized );
const SIZES = [ [ 1, 1 ], [ 1, 4 ], [ 4, 1 ], [ 2, 2 ], [ 3, 4 ], [ 6, 6 ], [ 10, 10 ] ];

test( 'palettes: a matrix of any size comes in every bracket WIRIS had, in curly brackets and without brackets', () => {
	const around = SIZED_MATRICES.map( paletteItem => {
		const table = '\\begin{matrix}#0&#?\\end{matrix}';

		return paletteItem.insertSized( 1, 2 ).split( table );
	} );

	assert.deepEqual( around, [
		[ '\\left(', '\\right)' ], [ '\\left[', '\\right]' ], [ '\\left\\{', '\\right\\}' ], [ '\\left|', '\\right|' ], [ '', '' ]
	] );
} );

for ( const paletteItem of SIZED_MATRICES ) {
	test( `palettes: ${ paletteItem.title } keeps its rows, columns and brackets in every size, and the phone app reads it`, () => {
		for ( const [ rows, columns ] of SIZES ) {
			const latex = paletteItem.insertSized( rows, columns );

			for ( const box of [ '\\placeholder{}', 'x' ] ) {
				const saved = save( latex.replace( /#[0?]/g, box ), false );
				const math = parseHtml( saved ).querySelector( 'math' );
				const size = `${ rows } by ${ columns }, ${ box }`;

				assert.deepEqual( [ ...math.querySelectorAll( 'mtr' ) ].map( row => row.children.length ), Array( rows ).fill( columns ), size );
				assert.deepEqual( [ ...math.querySelectorAll( 'mo' ) ].map( sign => sign.textContent ),
					latex.replace( /\\begin.*\\end\{matrix\}/, '' ).match( /[()[\]{}|]/g ) || [], size );
				assert.deepEqual( tagsThePhoneSkips( saved ), [], size );
				assert.doesNotThrow( () => temml.renderToString( phoneLatex( saved ), { throwOnError: true } ), size );
			}
		}
	} );
}

test( 'palettes: the actions are commands the field has', () => {
	const actions = MATH_PALETTES.flatMap( palette => palette.items ).filter( paletteItem => paletteItem.command );

	assert.deepEqual( actions.map( paletteItem => paletteItem.command ).sort(), [ ...MATRIX_COMMANDS, 'text' ].sort() );
} );

test( 'typing shortcuts: each one gives LaTeX that saves as tags the phone app draws', () => {
	for ( const [ typed, shortcut ] of Object.entries( MATH_SHORTCUTS ) ) {
		const latex = ( typeof shortcut === 'string' ? shortcut : shortcut.value ).replace( /#\?/g, 'x' );

		assert.deepEqual( tagsThePhoneSkips( save( `2${ latex }`, false ) ), [], `${ typed }: ${ latex }` );
	}
} );

test( 'typing shortcuts: no plain word becomes a symbol, and function names only turn upright at the start of a word', () => {
	// xx for × is the one letter shortcut kept as it is: no word has a double x.
	const words = Object.keys( MATH_SHORTCUTS ).filter( typed => /^[a-z]+$/.test( typed ) && typed !== 'xx' );

	for ( const typed of words ) {
		const shortcut = MATH_SHORTCUTS[ typed ];

		assert.equal( typeof shortcut, 'object', typed );
		assert.ok( shortcut.after, typed );
		assert.ok( !shortcut.after.split( '+' ).includes( 'letter' ), typed );
	}

	assert.ok( !( 'or' in MATH_SHORTCUTS ) && !( 'and' in MATH_SHORTCUTS ) && !( 'nu' in MATH_SHORTCUTS ) );
} );

test( 'chemistry palette: states and charges save like ChemType saved them', () => {
	const fill = ( title, base ) => CHEMISTRY_PALETTE.items.find( paletteItem => paletteItem.title === title ).insert.replace( '#@', base );

	assert.match( save( fill( 'Aqueous (aq)', 'Na' ), true ),
		/<msub><mi>Na<\/mi><mrow><mo stretchy="false">\(<\/mo><mi>aq<\/mi><mo stretchy="false">\)<\/mo><\/mrow><\/msub>/ );
	assert.match( save( fill( 'Charge 2+', 'Fe' ), true ), /<msup><mi>Fe<\/mi><mrow><mn>2<\/mn><mo>\+<\/mo><\/mrow><\/msup>/ );
	assert.match( save( fill( 'Gas (g)', 'H' ), true ), /<msub><mi mathvariant="normal">H<\/mi><mrow><mo stretchy="false">\(<\/mo><mi mathvariant="normal">g<\/mi>/ );
} );
