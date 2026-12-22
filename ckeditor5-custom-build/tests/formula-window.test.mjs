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

test( 'the window raised no page errors', () => {
	assert.deepEqual( editor.errors, [] );
} );
