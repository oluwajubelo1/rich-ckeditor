import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { openEditorPage } from './support/browser.mjs';

const BUILD = fileURLToPath( new URL( '../build/ckeditor.js', import.meta.url ) );
const NS = 'xmlns="http://www.w3.org/1998/Math/MathML"';

let editor;
let page;

before( async () => {
	assert.ok( existsSync( BUILD ), 'Run `npm run build` before the tests.' );
	editor = await openEditorPage();
	page = editor.page;
} );

after( () => editor && editor.close() );

// Opens the HTML in the editor and reads what the first formula shows, with a measure taken in the page.
function show( html, measure ) {
	return page.evaluate( ( data, measureSource ) => {
		window.editor.setData( data );

		const rendering = document.querySelector( '.ck-editor__editable .c54-math__rendering' );

		return new Function( 'rendering', `return ( ${ measureSource } )( rendering );` )( rendering );
	}, html, measure.toString() );
}

const operators = rendering => [ ...rendering.querySelectorAll( 'mo' ) ].map( mo => mo.textContent );

test( 'brackets saved as <mfenced> show in the editor, and the saved formula is unchanged', async () => {
	const html = `<p><math ${ NS }><mfenced><mn>1</mn><mn>2</mn></mfenced></math></p>`;

	assert.deepEqual( await show( html, operators ), [ '(', ',', ')' ] );
	assert.equal( await editor.roundTrip( html ), html );
} );

test( 'a WIRIS line break starts a new line in the editor', async () => {
	// Written the way the live editor saves it.
	const html = `<p><math ${ NS }><mi>a</mi><mo>=</mo><mn>12345</mn><mspace linebreak="newline">&nbsp;</mspace><mi>b</mi><mo>=</mo><mn>2</mn></math></p>`;
	const lines = await show( html, rendering => {
		const [ a, b ] = [ ...rendering.querySelectorAll( 'mi' ) ].map( mi => mi.getBoundingClientRect() );

		return { secondLineBelow: b.top >= a.bottom - 1, sameLeftEdge: Math.abs( a.left - b.left ) < 1 };
	} );

	assert.deepEqual( lines, { secondLineBelow: true, sameLeftEdge: true } );
} );

test( 'the rows of a written sum line up on the right', async () => {
	const rightEdges = await show(
		`<p><math ${ NS }><mstack stackalign="right"><mn>11</mn><msrow><mo>+</mo><mn>1000</mn></msrow><msline>&nbsp;</msline><mn>1011</mn></mstack></math></p>`,
		rendering => [ ...rendering.querySelectorAll( 'mn' ) ].map( mn => Math.round( mn.getBoundingClientRect().right ) )
	);

	assert.equal( new Set( rightEdges ).size, 1, `right edges: ${ rightEdges }` );
} );

test( 'boxes, struck-through text and table lines are drawn', async () => {
	const box = await show( `<p><math ${ NS }><menclose notation="box"><mi>x</mi></menclose></math></p>`,
		rendering => getComputedStyle( rendering.querySelector( 'menclose' ) ).borderTopStyle );
	const strike = await show( `<p><math ${ NS }><menclose notation="updiagonalstrike"><mi>x</mi></menclose></math></p>`,
		rendering => getComputedStyle( rendering.querySelector( 'menclose' ) ).backgroundImage );
	const rowLine = await show(
		`<p><math ${ NS }><mtable rowlines="solid none" columnlines="solid"><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr>` +
			`<mtr><mtd><mi>c</mi></mtd><mtd><mi>d</mi></mtd></mtr><mtr><mtd><mi>e</mi></mtd><mtd><mi>f</mi></mtd></mtr></mtable></math></p>`,
		rendering => [ ...rendering.querySelectorAll( 'mtd' ) ].map( cell => {
			const style = getComputedStyle( cell );

			return `${ style.borderBottomStyle[ 0 ] }${ style.borderRightStyle[ 0 ] }`;
		} ).join( ' ' )
	);

	assert.equal( box, 'solid' );
	assert.match( strike, /linear-gradient/ );
	// Under the first row only ("solid none"), and between the two columns.
	assert.equal( rowLine, 'ss sn ns nn ns nn' );
} );

test( 'double-struck, script and bold letters show in their style', async () => {
	const letters = await show(
		`<p><math ${ NS }><mi mathvariant="double-struck">R</mi><mi mathvariant="script">B</mi><mi mathvariant="bold">x</mi></math></p>`,
		rendering => [ ...rendering.querySelectorAll( 'mi' ) ].map( mi => mi.textContent ).join( ' ' )
	);

	assert.equal( letters, 'ℝ ℬ 𝐱' );
} );

test( 'a slanted fraction shows with a slash', async () => {
	const shown = await show( `<p><math ${ NS }><mfrac bevelled="true"><mn>1</mn><mn>2</mn></mfrac></math></p>`,
		rendering => ( { fraction: Boolean( rendering.querySelector( 'mfrac' ) ), operators: [ ...rendering.querySelectorAll( 'mo' ) ].map( mo => mo.textContent ) } ) );

	assert.deepEqual( shown, { fraction: false, operators: [ '/' ] } );
} );

test( 'a saved formula cannot run script or load pictures in the editor', async () => {
	const html = `<p><math ${ NS }><mtext><img src="x-missing.png" onerror="window.formulaRan = true"></mtext>` +
		'<annotation-xml encoding="text/html"><img src="y-missing.png" onerror="window.formulaRan = true"></annotation-xml>' +
		'<mi onclick="window.formulaRan = true" style="color:red" class="c54-formula-window">a</mi></math></p>';
	const shown = await show( html, rendering => ( {
		pictures: rendering.querySelectorAll( 'img' ).length,
		attributes: rendering.querySelector( 'mi' ).getAttributeNames(),
		text: rendering.textContent
	} ) );

	await new Promise( resolve => setTimeout( resolve, 300 ) );

	assert.deepEqual( shown, { pictures: 0, attributes: [], text: 'a' } );
	assert.equal( await page.evaluate( () => window.formulaRan ), undefined );
} );

test( 'an arrow with a condition is drawn as wide as the condition, with its head', async () => {
	const arrow = await show(
		`<p><math class="wrs_chemistry" ${ NS }><mi>A</mi><mover><mo>→</mo><mi>concentrated</mi></mover><mi>B</mi></math></p>`,
		rendering => {
			const cell = rendering.querySelector( '.c54-math__arrow' );
			const condition = [ ...rendering.querySelectorAll( 'mi' ) ].find( mi => mi.textContent === 'concentrated' );

			return {
				widerThanCondition: cell.getBoundingClientRect().width >= condition.getBoundingClientRect().width,
				picture: decodeURIComponent( getComputedStyle( cell ).backgroundImage ).includes( "marker-end='url(#h)'" )
			};
		}
	);

	assert.deepEqual( arrow, { widerThanCondition: true, picture: true } );
} );

test( 'a bar over letters spans all of them', async () => {
	const bar = await show(
		`<p><math ${ NS }><mover><mrow><mi>X</mi><mi>Y</mi><mi>Z</mi></mrow><mo accent="false">¯</mo></mover></math></p>`,
		rendering => {
			const menclose = rendering.querySelector( 'menclose' );
			const letters = menclose.firstElementChild.getBoundingClientRect();

			return { line: getComputedStyle( menclose ).borderTopStyle, spans: menclose.getBoundingClientRect().width >= letters.width };
		}
	);

	assert.deepEqual( bar, { line: 'solid', spans: true } );
} );

test( 'the limits of a sum sit above and below it, as WIRIS drew them', async () => {
	const limits = await show(
		`<p>Text <math ${ NS }><munderover><mo>∑</mo><mrow><mi>n</mi><mo>=</mo><mn>1</mn></mrow><mn>4</mn></munderover><mi>n</mi></math> text</p>`,
		rendering => {
			const [ sum, below, above ] = [ ...rendering.querySelector( 'munderover' ).children ].map( child => child.getBoundingClientRect() );

			return { below: below.top >= sum.bottom - 2, above: above.bottom <= sum.top + 2 };
		}
	);

	assert.deepEqual( limits, { below: true, above: true } );
} );

test( 'both bars of |A| beside a determinant are as tall as A, and the determinant\'s bars match each other', async () => {
	const determinant = '<mtable><mtr><mtd><mn>1</mn></mtd><mtd><mn>2</mn></mtd></mtr><mtr><mtd><mn>3</mn></mtd><mtd><mn>4</mn></mtd></mtr></mtable>';
	const html = `<p><math ${ NS }><mo>|</mo><mi>A</mi><mo>|</mo><mo>=</mo><mfenced open="|" close="|">${ determinant }</mfenced></math></p>`;
	const [ a1, a2, d1, d2 ] = await show( html, rendering => [ ...rendering.querySelectorAll( 'mo' ) ]
		.filter( mo => mo.textContent === '|' )
		.map( mo => Math.round( mo.getBoundingClientRect().height ) ) );

	assert.equal( a1, a2 );
	assert.equal( d1, d2 );
	assert.ok( d1 > a1 * 1.5, `determinant bars ${ d1 }px, |A| bars ${ a1 }px` );
} );

test( 'a power under a root leaves a gap below the root\'s top line', async () => {
	const html = `<p><math ${ NS }><msqrt><msup><mi>x</mi><mn>2</mn></msup></msqrt></math></p>`;
	const gap = await show( html, rendering => {
		const sqrt = rendering.querySelector( 'msqrt' );

		return ( sqrt.firstElementChild.getBoundingClientRect().top - sqrt.getBoundingClientRect().top ) /
			parseFloat( getComputedStyle( sqrt ).fontSize );
	} );

	assert.ok( gap > 0.3, `the power starts ${ gap.toFixed( 2 ) }em below the top of the root` );
} );

test( 'both brackets are the same height when the power sits on the closing one', async () => {
	const html = `<p><math ${ NS }><mi>Z</mi><mo>=</mo><msqrt><msup><mi>R</mi><mn>2</mn></msup><mo>+</mo><mo>(</mo>` +
		'<msub><mi>X</mi><mi>L</mi></msub><mo>−</mo><msub><mi>X</mi><mi>C</mi></msub><msup><mo>)</mo><mn>2</mn></msup></msqrt></math></p>';
	const [ opening, closing ] = await show( html, rendering => [ ...rendering.querySelectorAll( 'mo' ) ]
		.filter( mo => /[()]/.test( mo.textContent ) )
		.map( mo => Math.round( mo.getBoundingClientRect().height ) ) );

	assert.equal( opening, closing );
} );

test( 'formulas on lines next to each other leave a gap between them', async () => {
	const fraction = `<math ${ NS }><mi>M</mi><mo>=</mo><mfrac><mrow><mo>∑</mo><mi>x</mi></mrow><mi>n</mi></mfrac></math>`;
	const gap = await show( `<p>${ fraction }<br>${ fraction }</p>`, rendering => {
		const [ upper, lower ] = [ ...rendering.closest( '.ck-editor__editable' ).querySelectorAll( 'math' ) ];

		return lower.getBoundingClientRect().top - upper.getBoundingClientRect().bottom;
	} );

	assert.ok( gap >= 3, `${ gap.toFixed( 1 ) }px between the formulas` );
} );

test( 'both braces of a pair that WIRIS split in two are the same height', async () => {
	const half = n => `<mfrac><mn>1</mn><mn>2</mn></mfrac><mfenced><mrow><mn>${ n }</mn><mo>+</mo><mn>1</mn></mrow></mfenced>`;
	const html = `<p><math ${ NS }><mfenced close="" open="{"><mrow>${ half( 3 ) }<mo>,</mo>` +
		`<mfenced close="}" open=""><mrow>${ half( 5 ) }</mrow></mfenced></mrow></mfenced></math></p>`;
	const [ opening, closing ] = await show( html, rendering => [ ...rendering.querySelectorAll( 'mo' ) ]
		.filter( mo => /[{}]/.test( mo.textContent ) )
		.map( mo => Math.round( mo.getBoundingClientRect().height ) ) );

	assert.equal( opening, closing );
} );
