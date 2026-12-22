import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const CHROME_PATHS = [
	process.env.CHROME_PATH,
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'/usr/bin/google-chrome',
	'/usr/bin/chromium'
].filter( Boolean );

const EDITOR_PAGE = pathToFileURL( fileURLToPath( new URL( './editor.html', import.meta.url ) ) ).href;

export function findChrome() {
	return CHROME_PATHS.find( path => existsSync( path ) );
}

export async function openEditorPage() {
	const executablePath = findChrome();

	if ( !executablePath ) {
		throw new Error( 'Chrome not found. Set CHROME_PATH to a Chrome or Chromium binary.' );
	}

	// Desktop size, like the admin: narrower, the toolbar tucks its last buttons into a "more" menu.
	const browser = await puppeteer.launch( {
		executablePath,
		headless: true,
		defaultViewport: { width: 1280, height: 900 },
		args: [ '--allow-file-access-from-files' ]
	} );
	const page = await browser.newPage();
	const errors = [];

	page.on( 'pageerror', error => errors.push( error.message ) );
	await page.goto( EDITOR_PAGE );
	await page.evaluate( () => window.editorReady );

	return {
		browser,
		page,
		errors,
		roundTrip: html => page.evaluate( input => window.roundTrip( input ), html ),
		roundTripMany: htmls => page.evaluate( inputs => inputs.map( input => {
			try {
				return { output: window.roundTrip( input ) };
			} catch ( error ) {
				return { error: String( error && error.message || error ) };
			}
		} ), htmls ),
		warnings: () => page.evaluate( () => window.warnings ),
		close: () => browser.close()
	};
}
