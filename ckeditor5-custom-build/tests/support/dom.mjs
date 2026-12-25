import { JSDOM } from 'jsdom';

const { window } = new JSDOM( '<!DOCTYPE html><body></body>' );

export const document = window.document;

// Parses like a browser does when it meets <math> inside HTML: &nbsp; and other entities decode, tags lower-case.
export function parseMath( html ) {
	return parseHtml( html ).querySelector( 'math' );
}

export function parseHtml( html ) {
	const holder = document.createElement( 'div' );

	holder.innerHTML = html;

	return holder;
}
