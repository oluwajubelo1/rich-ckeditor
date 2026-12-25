import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { openEditorPage } from './support/browser.mjs';

const BUILD = fileURLToPath( new URL( '../build/ckeditor.js', import.meta.url ) );
const NS = 'xmlns="http://www.w3.org/1998/Math/MathML"';
const WINDOW = '.c54-formula-window';

// Shapes WIRIS saved that a round trip through LaTeX would not keep byte for byte.
const WIRIS_FORMULA = `<math ${ NS }><mi>x</mi><mo>&nbsp;</mo><mo>=</mo><mo>&nbsp;</mo><mfenced><mn>1</mn><mn>2</mn></mfenced></math>`;
const PICTURE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" height="19" width="11"><!--MathML: <math xmlns="http://www.w3.org/1998/Math/MathML">' +
	'<mi>&#x3BC;</mi></math>--><text x="4.5" y="15">&#x3BC;</text></svg>';
const PICTURE = `<img src="data:image/svg+xml;charset=utf8,${ encodeURIComponent( PICTURE_SVG ) }" alt="mu">`;
// The editor has no place for a formula beside the picture in an image figure.
const UNPLACEABLE = `<figure class="image"><img src="https://example.com/a.png"><math ${ NS }><mi>x</mi></math></figure>`;

let editor;
let page;
const dialogs = [];

before( async () => {
	assert.ok( existsSync( BUILD ), 'Run `npm run build` before the tests.' );
	editor = await openEditorPage();
	page = editor.page;
	page.on( 'dialog', dialog => {
		dialogs.push( dialog.message() );
		dialog.dismiss();
	} );
} );

after( () => editor && editor.close() );

beforeEach( async () => {
	dialogs.length = 0;
	await page.evaluate( () => {
		const mathUI = window.editor.plugins.get( 'Class54MathUI' );

		if ( mathUI.formulaWindow ) {
			mathUI.formulaWindow.close();
		}
	} );
} );

function load( html ) {
	return page.evaluate( data => {
		window.editor.setData( data );
		window.editor.model.change( writer => writer.setSelection( window.editor.model.document.getRoot().getChild( 0 ), 'end' ) );
		window.editor.editing.view.focus();
	}, html );
}

const data = () => page.evaluate( () => window.editor.getData() );
const windowOpen = () => page.evaluate( selector => Boolean( document.querySelector( selector ) ), WINDOW );
const windowText = selector => page.$eval( `${ WINDOW } ${ selector }`, element => element.textContent );
const windowLatex = () => page.evaluate( () => window.editor.plugins.get( 'Class54MathUI' ).formulaWindow.getLatex() );

// MathLive moves the focus into the field a moment after the window opens.
function fieldFocused() {
	return page.waitForFunction( selector => document.activeElement === document.querySelector( selector ), {}, `${ WINDOW } math-field` );
}

async function clickButton( label ) {
	await page.click( `.ck-toolbar button[data-cke-tooltip-text="${ label }"]` );
	await page.waitForSelector( `${ WINDOW } math-field` );
	await fieldFocused();
}

// Types into the window's LaTeX view, as a person who knows LaTeX would.
async function typeLatex( latex ) {
	if ( await page.$eval( `${ WINDOW }__latex`, element => element.hidden ) ) {
		await page.click( `${ WINDOW }__latex-toggle` );
	}

	await page.$eval( `${ WINDOW }__latex textarea`, ( textarea, value ) => {
		textarea.value = value;
		textarea.dispatchEvent( new Event( 'input', { bubbles: true } ) );
	}, latex );
}

async function usePalette( tab, title ) {
	await page.evaluate( ( selector, label ) => {
		[ ...document.querySelectorAll( `${ selector } [role="tab"]` ) ].find( button => button.textContent === label ).click();
	}, WINDOW, tab );
	await page.click( `${ WINDOW }__item[aria-label="${ title }"]` );
}

const NAMED_KEYS = new Set( [ 'Tab', 'ArrowRight', 'ArrowDown' ] );

// Text is typed a key at a time, as a person types, so MathLive's typing shortcuts see each key.
async function typeKeys( ...keys ) {
	for ( const key of keys ) {
		if ( NAMED_KEYS.has( key ) ) {
			await page.keyboard.press( key );
		} else {
			await page.keyboard.type( key, { delay: 20 } );
		}
	}
}

const LINED_TABLE_ITEM = 'Table with a line under the first row (shown after saving)';

const sizeCell = ( rows, columns ) => `${ WINDOW }__size-cell[data-rows="${ rows }"][data-columns="${ columns }"]`;
const sizeGridOpen = () => page.$eval( `${ WINDOW }__sizes`, grid => !grid.hidden );
const sizeNumbers = () => page.$$eval( `${ WINDOW }__sizes input`, inputs => inputs.map( input => input.value ) );

async function pickSize( rows, columns ) {
	await page.click( sizeCell( rows, columns ) );
	await fieldFocused();
}

const EMPTY = '\\placeholder{}';

async function doubleClick( selector ) {
	await page.click( `.ck-content ${ selector }`, { count: 2 } );
	await page.waitForSelector( `${ WINDOW } math-field` );
	await fieldFocused();
}

function clipboard( type, html ) {
	return page.evaluate( ( eventType, content ) => {
		const transfer = new DataTransfer();

		if ( content ) {
			transfer.setData( 'text/html', content );
		}

		window.editor.editing.view.getDomRoot().dispatchEvent( new ClipboardEvent( eventType, {
			clipboardData: transfer, bubbles: true, cancelable: true
		} ) );

		return transfer.getData( 'text/html' );
	}, type, html );
}

test( 'the toolbar has the Math and Chemistry buttons where the admin asks for mathType and chemType', async () => {
	const labels = await page.$$eval( '.ck-toolbar button', buttons => buttons.map( button => button.dataset.ckeTooltipText ) );

	assert.ok( labels.includes( 'Math formula' ) );
	assert.ok( labels.includes( 'Chemistry formula' ) );
	assert.deepEqual( ( await editor.warnings() ).filter( warning => warning.includes( 'toolbarview-item-unavailable' ) ), [] );
} );

test( 'typing a formula and pressing Enter puts it where the cursor was', async () => {
	await load( '<p>Solve</p>' );
	await clickButton( 'Math formula' );
	assert.equal( await windowText( '.c54-formula-window__title' ), 'Math formula' );
	assert.equal( await windowText( '.c54-formula-window__submit' ), 'Insert' );

	await page.keyboard.type( 'x^2', { delay: 20 } );
	await page.keyboard.press( 'ArrowRight' );
	await page.keyboard.type( '+1', { delay: 20 } );
	await page.keyboard.press( 'Enter' );

	assert.equal( await windowOpen(), false );
	assert.equal( await data(), `<p>Solve<math ${ NS }><msup><mi>x</mi><mn>2</mn></msup><mo>+</mo><mn>1</mn></math></p>` );
} );

test( 'opened from the toolbar\'s "more" menu, the window still gets the keys', async () => {
	// A narrow editor, like the admin's study notes column, tucks the formula buttons into that menu.
	await page.setViewport( { width: 560, height: 900 } );

	try {
		await load( '<p>Solve</p>' );
		await page.waitForSelector( '.ck-toolbar__grouped-dropdown', { visible: true } );
		await page.click( '.ck-toolbar__grouped-dropdown > button' );
		await page.click( '.ck-toolbar__grouped-dropdown button[data-cke-tooltip-text="Math formula"]' );
		await page.waitForFunction( selector => document.activeElement === document.querySelector( selector ),
			{ timeout: 3000 }, `${ WINDOW } math-field` );

		await page.keyboard.type( 'x^2', { delay: 20 } );
		await page.keyboard.press( 'Enter' );

		assert.equal( await windowOpen(), false );
		assert.equal( await data(), `<p>Solve<math ${ NS }><msup><mi>x</mi><mn>2</mn></msup></math></p>` );
	} finally {
		await page.setViewport( { width: 1280, height: 900 } );
	}
} );

test( 'a palette button adds its piece, and Tab moves to the next empty box', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await page.click( `${ WINDOW }__item[aria-label="Fraction"]` );
	await page.keyboard.type( '1' );
	await page.keyboard.press( 'Tab' );
	await page.keyboard.type( '2' );
	await page.click( `${ WINDOW }__submit` );

	assert.equal( await data(), `<p>A<math ${ NS }><mfrac><mn>1</mn><mn>2</mn></mfrac></math></p>` );
} );

test( 'double-clicking a formula opens it, and Update with no change keeps it exactly as saved', async () => {
	const html = `<p>Find&nbsp;${ WIRIS_FORMULA }</p>`;

	await load( html );
	await doubleClick( '.c54-math' );

	assert.equal( await windowText( '.c54-formula-window__submit' ), 'Update' );
	assert.equal( await windowLatex(), 'x\\ =\\ \\left(1, 2\\right)' );

	await page.keyboard.press( 'Enter' );

	assert.equal( await windowOpen(), false );
	assert.equal( await data(), html );
} );

test( 'changing a formula replaces it, and undo brings the old one back', async () => {
	const html = `<p>Find&nbsp;${ WIRIS_FORMULA }</p>`;

	await load( html );
	await doubleClick( '.c54-math' );
	await typeLatex( 'x+1' );
	await page.click( `${ WINDOW }__submit` );

	assert.equal( await data(), `<p>Find&nbsp;<math ${ NS }><mi>x</mi><mo>+</mo><mn>1</mn></math></p>` );

	await page.evaluate( () => window.editor.execute( 'undo' ) );

	assert.equal( await data(), html );
} );

test( 'emptying a formula and pressing Update removes it', async () => {
	await load( `<p>Find&nbsp;${ WIRIS_FORMULA } now</p>` );
	await doubleClick( '.c54-math' );
	await typeLatex( '' );
	await page.click( `${ WINDOW }__submit` );

	assert.equal( await data(), '<p>Find&nbsp; now</p>' );
} );

test( 'chemistry formulas save with the ChemType mark and upright element symbols', async () => {
	await load( '<p>Water is</p>' );
	await clickButton( 'Chemistry formula' );
	assert.equal( await windowText( '.c54-formula-window__title' ), 'Chemistry formula' );
	assert.equal( await page.$eval( `${ WINDOW } [role="tab"][aria-selected="true"]`, tab => tab.textContent ), 'Chemistry' );

	await page.keyboard.type( 'H_2', { delay: 20 } );
	await page.keyboard.press( 'ArrowRight' );
	await page.keyboard.type( 'O', { delay: 20 } );
	await page.keyboard.press( 'Enter' );

	assert.equal( await data(),
		`<p>Water is<math class="wrs_chemistry" ${ NS }><msub><mi mathvariant="normal">H</mi><mn>2</mn></msub><mi mathvariant="normal">O</mi></math></p>` );
} );

test( 'a formula that cannot be saved shows why, and the window stays open', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await typeLatex( '\\frac{1}{' );
	await page.click( `${ WINDOW }__submit` );

	assert.equal( await windowOpen(), true );
	assert.match( await windowText( '.c54-formula-window__message' ), /can't be saved yet/ );

	await page.click( `${ WINDOW }__cancel` );

	assert.equal( await windowOpen(), false );
	assert.equal( await data(), '<p>A</p>' );
} );

test( 'Escape closes the window without changing anything', async () => {
	const html = `<p>Find&nbsp;${ WIRIS_FORMULA }</p>`;

	await load( html );
	await doubleClick( '.c54-math' );
	await typeLatex( 'y' );
	await page.focus( `${ WINDOW } math-field` );
	await page.keyboard.press( 'Escape' );

	assert.equal( await windowOpen(), false );
	assert.equal( await data(), html );
} );

test( 'a pasted WIRIS picture opens as its formula, and stays a picture unless it is changed', async () => {
	const html = `<p>Mean ${ PICTURE }</p>`;

	await load( html );
	await doubleClick( '.image-inline img' );
	assert.equal( await windowLatex(), '\\mu' );

	await page.keyboard.press( 'Enter' );
	assert.equal( await data(), html );

	await doubleClick( '.image-inline img' );
	await typeLatex( '\\mu+1' );
	await page.click( `${ WINDOW }__submit` );

	assert.equal( await data(), `<p>Mean&nbsp;<math ${ NS }><mi>μ</mi><mo>+</mo><mn>1</mn></math></p>` );
} );

test( 'a copied formula is put on the clipboard exactly as saved, and pastes back the same', async () => {
	await load( `<p>${ WIRIS_FORMULA }</p>` );
	await page.evaluate( () => {
		const model = window.editor.model;

		model.change( writer => writer.setSelection( model.document.getRoot().getChild( 0 ).getChild( 0 ), 'on' ) );
	} );

	const copied = await clipboard( 'copy' );

	assert.ok( copied.includes( WIRIS_FORMULA ), copied );

	await load( '<p>Other question:&nbsp;</p>' );
	await clipboard( 'paste', copied );

	assert.equal( await data(), `<p>Other question:&nbsp;${ WIRIS_FORMULA }</p>` );
} );

test( 'a formula pasted from a web page is saved in a form the phone app can show', async () => {
	await load( '<p>Force:&nbsp;</p>' );
	await clipboard( 'paste', `<p><math ${ NS }><semantics><mrow><mi>F</mi><mo>=</mo><mi>m</mi><mi>a</mi></mrow>` +
		'<annotation encoding="application/x-tex">F = ma</annotation></semantics></math></p>' );

	assert.equal( await data(), `<p>Force:&nbsp;<math ${ NS }><mi>F</mi><mo>=</mo><mi>m</mi><mi>a</mi></math></p>` );

	await page.evaluate( () => window.editor.execute( 'undo' ) );

	assert.equal( await data(), '<p>Force:&nbsp;</p>' );
} );

test( 'text with a formula the editor cannot place is kept exactly as loaded, with editing switched off', async () => {
	await load( UNPLACEABLE );

	assert.equal( await data(), UNPLACEABLE );
	assert.equal( await page.evaluate( () => window.editor.isReadOnly ), true );
	assert.equal( await page.evaluate( () => window.editor.plugins.get( 'Class54FormulaGuard' ).keptFormulas ), 1 );
	assert.match( await page.$eval( '.c54-formula-guard', element => element.hidden ? '' : element.textContent ), /a formula the editor can't open/ );

	await load( `<p>${ WIRIS_FORMULA }</p>` );

	assert.equal( await page.evaluate( () => window.editor.isReadOnly ), false );
	assert.equal( await page.$eval( '.c54-formula-guard', element => element.hidden ), true );
	assert.equal( await page.evaluate( () => window.editor.plugins.get( 'Class54FormulaGuard' ).keptFormulas ), 0 );
} );

test( 'a paste that would lose a formula is refused with a message', async () => {
	await load( '<p>Keep me</p>' );
	await clipboard( 'paste', UNPLACEABLE );

	assert.equal( await data(), '<p>Keep me</p>' );
	assert.equal( dialogs.length, 1 );
	assert.match( dialogs[ 0 ], /Nothing was pasted/ );
} );

test( 'nothing behind the window can change while it is open', async () => {
	const html = `<p>Find&nbsp;${ WIRIS_FORMULA }</p>`;

	await load( html );
	await page.click( '.ck-content .c54-math', { count: 2 } );
	// Pressed at once, before the field has the focus.
	await page.keyboard.press( 'Enter' );
	await page.waitForSelector( `${ WINDOW } math-field` );

	assert.equal( await page.evaluate( () => window.editor.isReadOnly ), true );

	await page.click( `${ WINDOW }__cancel` );

	assert.equal( await page.evaluate( () => window.editor.isReadOnly ), false );
	assert.equal( await data(), html );
} );

test( 'a power keeps every digit typed into it', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await typeKeys( 'x^12' );
	await page.keyboard.press( 'Enter' );

	assert.equal( await data(), `<p>A<math ${ NS }><msup><mi>x</mi><mn>12</mn></msup></math></p>` );
} );

test( 'words typed in a math formula stay as letters, and function names turn upright only at the start of a word', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await typeKeys( 'Score and or' );

	assert.equal( await windowLatex(), 'Score\\ and\\ or' );

	await typeLatex( '' );
	await page.focus( `${ WINDOW } math-field` );
	await typeKeys( 'sin x using 2sin a>=b' );

	assert.equal( await windowLatex(), '\\sin\\ x\\ using\\ 2\\sin\\ a\\ge b' );
} );

test( 'a word that starts with a function name stays a word, and a function typed against its letter stays a function', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await typeKeys( '5 seconds since the tangent, minimum limit 30 degrees' );

	assert.equal( await windowLatex(), '5\\ seconds\\ since\\ the\\ tangent,\\ minimum\\ limit\\ 30\\ degrees' );

	await typeLatex( '' );
	await page.focus( `${ WINDOW } math-field` );
	await typeKeys( 'sinx+cost+secA+logar+tank+minx+cosecx' );

	assert.equal( await windowLatex(), '\\sin x+\\cos t+\\sec A+\\log ar+\\tan k+\\min x+\\cosec x' );
} );

test( 'a word WIRIS split around a function name is whole again after Update', async () => {
	const letters = word => [ ...word ].map( letter => `<mi>${ letter }</mi>` ).join( '' );

	await load( `<p><math ${ NS }>${ letters( 'dis' ) }<mi>tan</mi>${ letters( 'ce' ) }</math></p>` );
	await doubleClick( 'math' );
	await page.keyboard.press( 'End' );
	await typeKeys( '=5' );
	await page.keyboard.press( 'Enter' );

	assert.equal( await data(), `<p><math ${ NS }>${ letters( 'distance' ) }<mo>=</mo><mn>5</mn></math></p>` );
} );

test( 'the strike-through saves as a plain strike', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await usePalette( 'Accents', 'Strike through' );
	await typeKeys( 'II' );

	assert.equal( await windowLatex(), '\\enclose{horizontalstrike}{II}' );

	await page.keyboard.press( 'Enter' );

	assert.equal( await data(), `<p>A<math ${ NS }><menclose notation="horizontalstrike"><mi>I</mi><mi>I</mi></menclose></math></p>` );
} );

test( 'the rows and columns of a matrix in round brackets are picked on a grid', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await usePalette( 'Matrices', 'Matrix with round brackets' );
	await page.hover( sizeCell( 2, 3 ) );

	assert.deepEqual( await sizeNumbers(), [ '2', '3' ] );
	assert.equal( await page.$$eval( `${ WINDOW }__size-cell_picked`, cells => cells.length ), 6 );

	await pickSize( 2, 3 );

	assert.equal( await sizeGridOpen(), false );

	await typeKeys( '1', 'Tab', '2', 'Tab', '3', 'Tab', '4', 'Tab', '5', 'Tab', '6' );
	await page.keyboard.press( 'Enter' );

	const cells = numbers => `<mtr>${ numbers.map( number => `<mtd><mn>${ number }</mn></mtd>` ).join( '' ) }</mtr>`;

	assert.equal( await data(), `<p>A<math ${ NS }><mfenced open="" close=""><mrow><mstyle><mo>(</mo></mstyle><mtable>` +
		`${ cells( [ 1, 2, 3 ] ) }${ cells( [ 4, 5, 6 ] ) }</mtable><mstyle><mo>)</mo></mstyle></mrow></mfenced></math></p>` );
} );

test( 'the rows and columns can be typed, and Enter adds the matrix without saving the formula', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await usePalette( 'Matrices', 'Matrix with curly brackets' );
	await page.hover( sizeCell( 5, 5 ) );
	await typeKeys( '3', 'Tab', '1' );
	await page.keyboard.press( 'Enter' );
	await fieldFocused();

	assert.equal( await windowOpen(), true );
	assert.equal( await windowLatex(), `\\left\\{\\begin{matrix}${ EMPTY }\\\\ ${ EMPTY }\\\\ ${ EMPTY }\\end{matrix}\\right\\}` );
} );

test( 'a matrix larger than the formula field can hold is not added', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await usePalette( 'Matrices', 'Table without brackets' );
	await typeKeys( '2', 'Tab', '11' );
	await page.keyboard.press( 'Enter' );

	assert.equal( await sizeGridOpen(), true );
	assert.equal( await windowLatex(), '' );
	assert.deepEqual( dialogs, [] );
} );

test( 'a matrix goes where the cursor was, and what is selected goes in its first box', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await typeKeys( 'ab' );
	await page.keyboard.press( 'ArrowLeft' );
	await usePalette( 'Matrices', 'Matrix with square brackets' );
	await pickSize( 1, 1 );

	assert.equal( await windowLatex(), `a\\left[\\begin{matrix}${ EMPTY }\\end{matrix}\\right]b` );

	await typeLatex( 'xy' );
	await page.focus( `${ WINDOW } math-field` );
	await page.evaluate( selector => document.querySelector( selector ).select(), `${ WINDOW } math-field` );
	await usePalette( 'Matrices', 'Matrix with bars (determinant)' );
	await pickSize( 1, 2 );
	// The LaTeX view hears of a change in the field a moment later.
	await page.waitForFunction( selector => document.querySelector( selector ).value.includes( 'matrix' ), {}, `${ WINDOW }__latex textarea` );

	assert.equal( await windowLatex(), `\\left|\\begin{matrix}xy & ${ EMPTY }\\end{matrix}\\right|` );
} );

test( 'the grid closes on Esc before the window does, on its own button and on a click elsewhere', async () => {
	const button = `${ WINDOW }__item[aria-label="Matrix with round brackets"]`;

	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await usePalette( 'Matrices', 'Matrix with round brackets' );

	assert.equal( await page.$eval( button, element => element.getAttribute( 'aria-expanded' ) ), 'true' );

	await page.keyboard.press( 'Escape' );
	await fieldFocused();

	assert.deepEqual( [ await sizeGridOpen(), await windowOpen() ], [ false, true ] );
	assert.equal( await page.$eval( button, element => element.getAttribute( 'aria-expanded' ) ), 'false' );

	for ( const elsewhere of [ button, `${ WINDOW }__title`, `${ WINDOW } math-field` ] ) {
		await page.click( button );
		await page.click( elsewhere );
		await fieldFocused();

		assert.equal( await sizeGridOpen(), false, elsewhere );
	}

	await typeKeys( 'x' );
	await page.click( button );
	await page.click( `${ WINDOW }__item[aria-label="Matrix with square brackets"]` );
	await pickSize( 1, 1 );

	assert.equal( await windowLatex(), `x\\left[\\begin{matrix}${ EMPTY }\\end{matrix}\\right]` );

	await page.keyboard.press( 'Escape' );

	assert.equal( await windowOpen(), false );
} );

test( 'Tab goes round the rows, the columns and Add while the grid is open', async () => {
	const focused = () => page.evaluate( () => document.activeElement.name || document.activeElement.textContent );

	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await usePalette( 'Matrices', 'Matrix with round brackets' );

	const visited = [ await focused() ];

	for ( let step = 0; step < 3; step++ ) {
		await page.keyboard.press( 'Tab' );
		visited.push( await focused() );
	}

	assert.deepEqual( visited, [ 'rows', 'columns', 'Add', 'rows' ] );
} );

test( 'a bracket stands level with the lines beside it', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );

	for ( const latex of [
		'\\left\\{\\begin{array}{l}x\\\\ y\\end{array}\\right.', '\\left(\\begin{array}{c|c}1&2\\\\ 3&4\\\\ 5&6\\end{array}\\right)'
	] ) {
		await typeLatex( latex );

		const tilt = await page.$eval( `${ WINDOW } math-field`, async field => {
			await new Promise( resolve => requestAnimationFrame( () => requestAnimationFrame( resolve ) ) );

			const boxes = selector => [ ...field.shadowRoot.querySelectorAll( selector ) ].map( part => part.getBoundingClientRect() );
			const middle = parts => ( Math.min( ...parts.map( part => part.top ) ) + Math.max( ...parts.map( part => part.bottom ) ) ) / 2;

			return Math.abs( middle( boxes( '.ML__open' ) ) - middle( boxes( '.ML__mtable .ML__mathit, .ML__mtable .ML__cmr' ) ) );
		} );

		assert.ok( tilt < 5, `${ latex }: ${ tilt } px` );
	}
} );

test( 'a table with a line under the first row keeps every entry and the line, and grows by rows and columns', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await usePalette( 'Matrices', LINED_TABLE_ITEM );

	assert.deepEqual( await page.$eval( `${ WINDOW }__item[aria-label="${ LINED_TABLE_ITEM }"]`,
		button => [ button.querySelectorAll( '.ML__error' ).length, button.textContent.includes( 'hline' ) ] ), [ 0, false ] );

	await typeKeys( 'a', 'Tab', 'b', 'Tab', '3', 'Tab', '4' );

	assert.equal( await windowLatex(), '\\begin{array}{c|c}a & b\\\\\\hline 3 & 4\\end{array}' );

	await usePalette( 'Matrices', 'Add a column to the right' );
	await typeKeys( '5' );
	await usePalette( 'Matrices', 'Add a row below' );
	await typeKeys( '6' );
	await page.keyboard.press( 'Enter' );

	assert.equal( await data(), `<p>A<math ${ NS }><mtable columnlines="solid solid" rowlines="solid none">` +
		'<mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd><mtd></mtd></mtr>' +
		'<mtr><mtd><mn>3</mn></mtd><mtd><mn>4</mn></mtd><mtd><mn>5</mn></mtd></mtr>' +
		'<mtr><mtd><mn>6</mn></mtd><mtd></mtd><mtd></mtd></mtr></mtable></math></p>' );
} );

test( 'a saved table with a line under a row opens, and Update with no change keeps it exactly as saved', async () => {
	const html = `<p>A<math ${ NS }><mtable columnlines="solid" rowlines="solid"><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr>` +
		'<mtr><mtd><mn>3</mn></mtd><mtd><mn>4</mn></mtd></mtr></mtable></math></p>';

	await load( html );
	await doubleClick( '.c54-math' );

	assert.equal( await windowLatex(), '\\begin{array}{c|c}a&b\\\\\\hline 3&4\\end{array}' );

	await page.keyboard.press( 'Enter' );

	assert.equal( await data(), html );
} );

test( 'the right arrow key leaves a condition over an arrow instead of going under it', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Chemistry formula' );
	await usePalette( 'Chemistry', 'Condition above the arrow' );
	await typeKeys( 'MnO_2', 'ArrowRight', 'ArrowRight', '2KCl' );

	assert.equal( await windowLatex(), '\\xrightarrow{MnO_2}2KCl' );

	await typeLatex( '' );
	await page.focus( `${ WINDOW } math-field` );
	await usePalette( 'Chemistry', 'Conditions above and below the arrow' );
	await typeKeys( 'a', 'ArrowDown', 'b' );

	assert.equal( await windowLatex(), '\\xrightarrow[b]{a}' );
} );

test( 'a state goes after a charge, and inside a subscript, as ChemType put it', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Chemistry formula' );
	await typeKeys( 'Cu' );
	await usePalette( 'Chemistry', 'Charge 2+' );
	await usePalette( 'Chemistry', 'Aqueous (aq)' );

	assert.equal( await windowLatex(), '{Cu^{2+}}_{(aq)}' );

	await typeLatex( '' );
	await page.focus( `${ WINDOW } math-field` );
	await typeKeys( 'NH_3', 'ArrowRight' );
	await usePalette( 'Chemistry', 'Gas (g)' );

	assert.equal( await windowLatex(), 'NH_{3(g)}' );
} );

test( 'the letter typed after a differential d stays italic', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await usePalette( 'Calculus', 'Differential d' );
	await typeKeys( 'x' );
	await page.keyboard.press( 'Enter' );

	assert.equal( await data(), `<p>A<math ${ NS }><mi mathvariant="normal">d</mi><mi>x</mi></math></p>` );
} );

test( 'two primes typed after a letter save as a double prime', async () => {
	await load( '<p>A</p>' );
	await clickButton( 'Math formula' );
	await typeKeys( 'f\'\'' );
	await page.keyboard.press( 'Enter' );

	assert.equal( await windowOpen(), false );
	assert.equal( await data(), `<p>A<math ${ NS }><msup><mi>f</mi><mo>″</mo></msup></math></p>` );
} );

test( 'the window raised no page errors', () => {
	assert.deepEqual( editor.errors, [] );
} );
