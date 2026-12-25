import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { openEditorPage } from './support/browser.mjs';

const BUILD = fileURLToPath( new URL( '../build/ckeditor.js', import.meta.url ) );
const NS = 'xmlns="http://www.w3.org/1998/Math/MathML"';

let editor;

before( async () => {
	assert.ok( existsSync( BUILD ), 'Run `npm run build` before the tests.' );
	editor = await openEditorPage();
} );

after( () => editor && editor.close() );

const unchanged = {
	'superscript and subscript': '<p>m<sup>2</sup> and H<sub>2</sub>O</p>',
	'alignment': '<p style="text-align:center;">Centred text</p>',
	'resized image': '<figure class="image image_resized" style="width:50%;"><img src="https://example.com/a.png"></figure>',
	'strikethrough and code': '<p><s>struck</s> <code>x</code></p>',
	'formula with nbsp beside it (how the live editor saves it)': `<p>Evaluate&nbsp;<math ${ NS }><mfrac><mn>1</mn><mn>2</mn></mfrac></math>&nbsp;now</p>`,
	'chemistry formula with isotope prescripts': `<p><math class="wrs_chemistry" ${ NS }><mmultiscripts><mi mathvariant="normal">P</mi><mprescripts>&nbsp;</mprescripts><mn>15</mn><mn>31</mn></mmultiscripts></math></p>`,
	'WIRIS spaces and mfenced': `<p><math ${ NS }><mi>x</mi><mo>&nbsp;</mo><mo>=</mo><mo>&nbsp;</mo><mfenced><mn>1</mn><mn>2</mn></mfenced></math></p>`,
	'formula inside bold text': `<p><strong>Bold&nbsp;<math ${ NS }><mi>x</mi></math></strong></p>`,
	'formula in a table cell': `<figure class="table"><table><tbody><tr><td><math ${ NS }><msup><mi>x</mi><mn>2</mn></msup></math></td></tr></tbody></table></figure>`,
	'block formula': `<p><math ${ NS } display="block"><mi>y</mi></math></p>`,
	'escaped characters inside a formula': `<p><math ${ NS }><mi>a</mi><mo>&lt;</mo><mi>b</mi><mo>"</mo><mo>&gt;</mo></math></p>`,
	'formula after a space at the start of a table cell': `<figure class="table"><table><tbody><tr><td>&nbsp;<math ${ NS }><mi>d</mi></math></td></tr></tbody></table></figure>`,
	'table cell holding only spaces': '<figure class="table"><table><tbody><tr><td>&nbsp; &nbsp;</td></tr></tbody></table></figure>',
	'pasted WIRIS picture': '<p>27.3<img src="data:image/svg+xml;charset=utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3C%2Fsvg%3E"></p>'
};

for ( const [ name, html ] of Object.entries( unchanged ) ) {
	test( `${ name } survives open and save`, async () => {
		assert.equal( await editor.roundTrip( html ), html );
	} );
}

const repaired = {
	'a formula pasted from a web page': [
		`<p>Force&nbsp;<math ${ NS }><semantics><mrow><mi>F</mi><mo>=</mo><mi>m</mi><mi>a</mi></mrow><annotation encoding="application/x-tex">F = ma</annotation></semantics></math>&nbsp;in&nbsp;<strong>N</strong></p>`,
		`<p>Force&nbsp;<math ${ NS }><mi>F</mi><mo>=</mo><mi>m</mi><mi>a</mi></math>&nbsp;in&nbsp;<strong>N</strong></p>`
	],
	'a power inside mstyle': [
		`<p><math ${ NS }><msup><mi>x</mi><mstyle displaystyle="true"><mfrac><mn>1</mn><mn>3</mn></mfrac></mstyle></msup></math></p>`,
		`<p><math ${ NS }><msup><mi>x</mi><mfrac><mn>1</mn><mn>3</mn></mfrac></msup></math></p>`
	]
};

for ( const [ name, [ html, expected ] ] of Object.entries( repaired ) ) {
	test( `${ name } is saved in a form the phone app can show`, async () => {
		assert.equal( await editor.roundTrip( html ), expected );
	} );
}

test( 'keeps the spaces before bold text at the start of a table cell, like the live editor', async () => {
	assert.equal(
		await editor.roundTrip( '<figure class="table"><table><tbody><tr><td>&nbsp; &nbsp; <strong>40,000</strong></td></tr></tbody></table></figure>' ),
		'<figure class="table"><table><tbody><tr><td>&nbsp; &nbsp;&nbsp;<strong>40,000</strong></td></tr></tbody></table></figure>'
	);
} );

test( 'wraps a bare formula in a paragraph, like the live editor', async () => {
	assert.equal(
		await editor.roundTrip( `<math ${ NS }><mn>2</mn></math>` ),
		`<p><math ${ NS }><mn>2</mn></math></p>`
	);
} );

test( 'starts with the admin config without errors', () => {
	assert.deepEqual( editor.errors, [] );
} );
