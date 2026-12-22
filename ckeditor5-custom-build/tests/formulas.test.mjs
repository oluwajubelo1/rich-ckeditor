import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

import { findChrome } from './support/browser.mjs';

const BUILD = fileURLToPath( new URL( '../build/formulas.js', import.meta.url ) );
const PAGE = pathToFileURL( fileURLToPath( new URL( './support/formulas.html', import.meta.url ) ) ).href;
const NS = 'xmlns="http://www.w3.org/1998/Math/MathML"';

let browser;
let page;
const errors = [];

before( async () => {
	assert.ok( existsSync( BUILD ), 'Run `npm run build` before the tests.' );
	browser = await puppeteer.launch( { executablePath: findChrome(), headless: true } );
	page = await browser.newPage();
	page.on( 'pageerror', error => errors.push( error.message ) );
	await page.goto( PAGE );
} );

after( () => browser && browser.close() );

// Puts the HTML in the list, as a page shows saved content, then shows its formulas.
function show( html ) {
	return page.evaluate( data => {
		const list = document.getElementById( 'list' );

		list.innerHTML = data;
		window.C54Formulas.showFormulas( list );

		return list.innerHTML;
	}, html );
}

test( 'the file loads on its own and adds only C54Formulas to the page', async () => {
	assert.deepEqual( await page.evaluate( () => Object.keys( window.C54Formulas ).sort() ), [ 'showFormulas', 'watchFormulas' ] );
	assert.equal( await page.evaluate( () => typeof window.ClassicEditor ), 'undefined' );
	assert.deepEqual( errors, [] );
} );

test( 'a saved formula is drawn the way the editor draws it, and only once', async () => {
	const html = await show( `<p>Solve <math ${ NS }><mfenced><mn>1</mn><mn>2</mn></mfenced></math> now.</p>` );

	assert.match( html, /^<p>Solve <span class="c54-math__rendering"><math><mrow><mo fence="true" form="prefix">\(<\/mo><mn>1<\/mn><mo separator="true">,<\/mo><mn>2<\/mn><mo fence="true" form="postfix">\)<\/mo><\/mrow><\/math><\/span> now\.<\/p>$/ );
	assert.equal( await page.evaluate( () => {
		window.C54Formulas.showFormulas( document.getElementById( 'list' ) );

		return document.querySelectorAll( '#list .c54-math__rendering' ).length;
	} ), 1 );
} );

test( 'the drawing rules apply outside the editor', async () => {
	await show( `<p><math ${ NS }><mover><mrow><mi>X</mi><mi>Y</mi></mrow><mo>¯</mo></mover></math></p>` );

	const bar = await page.evaluate( () => {
		const enclose = document.querySelector( '#list menclose' );
		const style = getComputedStyle( enclose );

		return { notation: enclose.getAttribute( 'notation' ), border: style.borderTopStyle };
	} );

	assert.deepEqual( bar, { notation: 'top', border: 'solid' } );
} );

test( 'only MathML is kept from a formula: no handlers, no other elements', async () => {
	const html = await show(
		`<p><math ${ NS } onmouseover="window.ran = 1"><mi onclick="window.ran = 1">x</mi>` +
		'<mtext><img src="x" onerror="window.ran = 1"></mtext></math></p>'
	);

	assert.doesNotMatch( html, /onmouseover|onclick|<img/ );
} );

test( 'formulas inside an editor are left to the editor', async () => {
	const html = await show( `<div class="ck ck-content"><p><math ${ NS }><mfenced><mn>1</mn></mfenced></math></p></div>` );

	assert.match( html, /<mfenced>/ );
	assert.doesNotMatch( html, /c54-math__rendering/ );
} );

test( 'watching shows formulas added later, until it is stopped', async () => {
	const drawn = await page.evaluate( async ns => {
		const list = document.getElementById( 'list' );
		const nextChange = () => new Promise( resolve => setTimeout( resolve, 50 ) );

		list.innerHTML = `<p><math ${ ns }><mi>a</mi></math></p>`;

		const stop = window.C54Formulas.watchFormulas( list );
		const counts = [ list.querySelectorAll( '.c54-math__rendering' ).length ];

		list.insertAdjacentHTML( 'beforeend', `<p><math ${ ns }><mi>b</mi></math></p>` );
		await nextChange();
		counts.push( list.querySelectorAll( '.c54-math__rendering' ).length );

		list.innerHTML = `<p><math ${ ns }><mi>c</mi></math><math ${ ns }><mi>d</mi></math></p>`;
		await nextChange();
		counts.push( list.querySelectorAll( '.c54-math__rendering' ).length );

		stop();
		list.insertAdjacentHTML( 'beforeend', `<p><math ${ ns }><mi>e</mi></math></p>` );
		await nextChange();
		counts.push( list.querySelectorAll( '.c54-math__rendering' ).length );

		return counts;
	}, NS );

	assert.deepEqual( drawn, [ 1, 2, 2, 2 ] );
} );
