// Opens every saved field in this editor and saves it back, the way an admin opening a question and pressing save
// would. With --live it does the same in the editor the admin uses today and reports where the two save different HTML.
//
//   node tools/roundtrip/fields.mjs [--input <file.jsonl>] [--limit <n>] [--live <ckeditor.js>] [--examples <n>]
//
// --live takes build/ckeditor.js from github.com/Richy8/mathtype_editor. Its MathType plugin asks wiris.net for its
// settings and for a picture of every formula; the pages here answer every request themselves, so nothing leaves the
// machine. The report goes to tools/roundtrip/reports/, which git ignores: it quotes question content.

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import puppeteer from 'puppeteer-core';

import { findChrome } from '../../tests/support/browser.mjs';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const { values: args } = parseArgs( {
	options: {
		input: { type: 'string', default: path.join( here, 'data', 'formula-fields.jsonl' ) },
		limit: { type: 'string' },
		live: { type: 'string' },
		examples: { type: 'string', default: '3' }
	}
} );

const ORIGIN = 'https://editor.test';
const BATCH = 100;
// A fresh page every few thousand fields keeps one long run from wearing a tab out.
const RESTART_AFTER = 5000;

// Same config the admin's text-entry.vue passes today.
const ADMIN_CONFIG = {
	height: '300px',
	autoGrow_minHeight: '80',
	fontSize_sizes: '11px',
	toolbar: [
		'heading', '|', 'bold', 'italic', 'underline', '|',
		'numberedList', 'bulletedList', 'superscript', 'subscript', 'indent', 'outdent', '|',
		'blockQuote', 'link', 'insertTable', 'imageUpload', 'sourceEditing', '|',
		'undo', 'redo', '|', 'mathType', 'chemType'
	],
	removePlugins: [ 'EasyImage', 'mediaEmbed', 'indent', 'outdent' ],
	ckfinder: { uploadUrl: 'https://example.invalid/upload' }
};

// What wiris.net/demo/plugins/app/configurationjs answered on 2026-12-22. saveMode "xml" is what makes the live
// editor save formulas as MathML.
const WIRIS_CONFIGURATION = {
	versionPlatform: 'unknown', editorParameters: {}, imageFormat: 'svg', CASEnabled: false, customHeaders: '',
	parseModes: [ 'latex' ], editorToolbar: '', editorAttributes: 'width=570, height=450, scroll=no, resizable=yes',
	base64savemode: 'default', modalWindow: true, version: '8.15.4.1507', enableAccessibility: true, saveMode: 'xml',
	saveHandTraces: false, editorUrl: 'http://www.wiris.net/demo/editor/editor', editorEnabled: true, chemEnabled: true,
	CASMathmlAttribute: 'alt', CASAttributes: 'width=640, height=480, scroll=no, resizable=yes',
	modalWindowFullScreen: false, imageMathmlAttribute: 'data-mathml', hostPlatform: 'unknown', wirisPluginPerformance: true
};

const FORMULA_PICTURE = {
	status: 'ok',
	result: {
		format: 'svg',
		alt: 'formula',
		content: '<svg xmlns="http://www.w3.org/2000/svg" xmlns:wrs="http://www.wiris.com/xml/mathml-extension" ' +
			'width="20" height="20" wrs:baseline="15"></svg>'
	}
};

const PAGE = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Editor</title><script src="ckeditor.js"></script></head>
<body>
<script>
	window.warnings = {};
	console.warn = ( ...args ) => {
		const key = String( args[ 0 ] ).slice( 0, 120 );
		window.warnings[ key ] = ( window.warnings[ key ] || 0 ) + 1;
	};
	const createEditor = () => {
		const holder = document.createElement( 'div' );

		document.body.appendChild( holder );

		return ClassicEditor.create( holder, ${ JSON.stringify( ADMIN_CONFIG ) } ).then( editor => {
			window.editor = editor;
			return Array.from( editor.ui.view.toolbar.items ).filter( item => item.label ).map( item => item.label );
		} );
	};
	window.editorReady = createEditor();
	window.roundTripMany = async inputs => {
		const results = [];

		for ( const input of inputs ) {
			try {
				window.editor.setData( input );

				// The guard keeps a field exactly as loaded when it has a formula the editor can't place.
				const guard = window.editor.plugins.has( 'Class54FormulaGuard' ) && window.editor.plugins.get( 'Class54FormulaGuard' );

				results.push( { output: window.editor.getData(), kept: guard ? guard.keptFormulas : 0 } );
			} catch ( error ) {
				results.push( { error: String( error && error.message || error ) } );

				// An error can leave the editor unusable, so later fields would come back empty. Reloading the admin
				// page gives a fresh editor; so does this.
				try {
					await window.editor.destroy();
				} catch ( ignored ) {}

				await createEditor();
			}
		}

		return results;
	};
</script>
</body>
</html>`;

async function readFields( file, limit ) {
	const fields = [];
	const lines = readline.createInterface( { input: fs.createReadStream( file ) } );

	for await ( const line of lines ) {
		if ( fields.length >= limit ) {
			break;
		}

		if ( line.trim() ) {
			const { source, id, html } = JSON.parse( line );

			fields.push( { where: `${ source }:${ id }`, html } );
		}
	}

	return fields;
}

const browsers = new Set();
let stopping = false;

// Puppeteer's own signal handling only closes Chrome, which the crash recovery below would undo; stop for real.
for ( const signal of [ 'SIGINT', 'SIGTERM', 'SIGHUP' ] ) {
	process.on( signal, async () => {
		stopping = true;
		await Promise.all( [ ...browsers ].map( browser => browser.close().catch( () => {} ) ) );
		process.exit( 130 );
	} );
}

async function openEditor( buildFile ) {
	const script = fs.readFileSync( buildFile );
	const refused = new Map();
	const errors = [];
	const warnings = {};
	let browser;
	let page;
	let toolbar;
	let sinceStart = 0;

	const answer = request => {
		const url = request.url();
		const headers = {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Headers': '*',
			'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
		};
		const respond = ( contentType, body ) => request.respond( { status: 200, contentType, body, headers } );

		if ( request.method() === 'OPTIONS' && /\/(configurationjs|showimage)/.test( url ) ) {
			return request.respond( { status: 204, headers, body: '' } );
		}

		if ( url === `${ ORIGIN }/` ) {
			return respond( 'text/html', PAGE );
		}

		if ( url === `${ ORIGIN }/ckeditor.js` ) {
			return respond( 'application/javascript', script );
		}

		if ( url.includes( '/configurationjs' ) ) {
			return respond( 'application/json', JSON.stringify( WIRIS_CONFIGURATION ) );
		}

		if ( url.includes( '/showimage' ) ) {
			return respond( 'application/json', JSON.stringify( FORMULA_PICTURE ) );
		}

		const where = /^[a-z]+:\/\/[^/]+(\/[^/?#]*)?/i.exec( url );
		const key = url.startsWith( 'data:' ) ? 'data:' : where ? where[ 0 ].replace( /^[a-z]+:\/\//i, '' ) : url.slice( 0, 40 );

		refused.set( key, ( refused.get( key ) || 0 ) + 1 );

		return url.startsWith( 'data:' ) ? request.continue() : request.abort();
	};

	const start = async () => {
		browser = await puppeteer.launch( {
			executablePath: findChrome(), headless: true, handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false
		} );
		browsers.add( browser );
		page = await browser.newPage();
		page.on( 'pageerror', error => errors.push( error.message ) );
		await page.setRequestInterception( true );
		page.on( 'request', answer );
		await page.goto( `${ ORIGIN }/` );
		toolbar = await page.evaluate( () => window.editorReady );
		sinceStart = 0;
	};

	const restart = async () => {
		try {
			for ( const [ key, count ] of Object.entries( await page.evaluate( () => window.warnings ) ) ) {
				warnings[ key ] = ( warnings[ key ] || 0 ) + count;
			}
		} catch ( closed ) {}

		browsers.delete( browser );
		await browser.close().catch( () => {} );
		await start();
	};

	const evaluate = inputs => page.evaluate( list => window.roundTripMany( list ), inputs );

	await start();

	return {
		toolbar: () => toolbar,
		refused,
		errors,
		async roundTripMany( inputs ) {
			if ( sinceStart >= RESTART_AFTER ) {
				await restart();
			}

			sinceStart += inputs.length;

			try {
				return await evaluate( inputs );
			} catch ( crash ) {
				if ( stopping ) {
					throw crash;
				}

				// Chrome closed the page, which it does when a tab runs out of memory. Start again and go one field at a
				// time, so only a field that crashes it again is lost.
				await restart();

				const results = [];

				for ( const input of inputs ) {
					try {
						results.push( ...await evaluate( [ input ] ) );
					} catch ( again ) {
						if ( stopping ) {
							throw again;
						}

						results.push( { error: `the page crashed: ${ again.message }` } );
						await restart();
					}
				}

				return results;
			}
		},
		async warnings() {
			await restart();

			return warnings;
		},
		close: () => {
			browsers.delete( browser );

			return browser.close();
		}
	};
}

function tags( markup ) {
	return markup.match( /<[^>]+>|[^<]+/g ) || [];
}

function firstDifference( before, after ) {
	const a = tags( before );
	const b = tags( after );
	let index = 0;

	while ( index < a.length && index < b.length && a[ index ] === b[ index ] ) {
		index++;
	}

	const window = list => list.slice( index, index + 3 ).join( '' ).slice( 0, 160 );

	return `${ window( a ) }  ⟶  ${ window( b ) }`;
}

function snippet( before, after ) {
	let index = 0;

	while ( index < before.length && before[ index ] === after[ index ] ) {
		index++;
	}

	const from = Math.max( 0, index - 80 );

	return { before: before.slice( from, index + 160 ), after: after.slice( from, index + 160 ) };
}

function addTo( map, key, example, examples ) {
	const bucket = map.get( key ) || { fields: 0, examples: [] };

	bucket.fields++;

	if ( bucket.examples.length < examples ) {
		bucket.examples.push( example );
	}

	map.set( key, bucket );
}

function ranked( map, top = 60 ) {
	return [ ...map ].sort( ( x, y ) => y[ 1 ].fields - x[ 1 ].fields ).slice( 0, top ).map( ( [ key, bucket ] ) => ( { key, ...bucket } ) );
}

async function runAll( editor, fields, label ) {
	const outputs = [];

	for ( let start = 0; start < fields.length; start += BATCH ) {
		outputs.push( ...await editor.roundTripMany( fields.slice( start, start + BATCH ).map( field => field.html ) ) );

		if ( process.stderr.isTTY ) {
			process.stderr.write( `\r${ label }: ${ Math.min( start + BATCH, fields.length ) } / ${ fields.length }` );
		}
	}

	if ( process.stderr.isTTY ) {
		process.stderr.write( '\n' );
	}

	return outputs;
}

const started = Date.now();
const examples = Number( args.examples );
const fields = await readFields( args.input, args.limit ? Number( args.limit ) : Infinity );
const ours = await openEditor( path.join( here, '..', '..', 'build', 'ckeditor.js' ) );
const live = args.live ? await openEditor( args.live ) : null;

const [ ourOutputs, liveOutputs ] = await Promise.all( [
	runAll( ours, fields, 'this editor' ),
	live ? runAll( live, fields, 'live editor' ) : null
] );

const totals = { fields: fields.length, unchanged: 0, errors: 0, keptByGuard: 0, liveUnchanged: 0, liveErrors: 0, sameAsLive: 0 };
const keptByGuard = [];
const changes = new Map();
const againstLive = new Map();
const errors = new Map();
const liveErrors = new Map();

fields.forEach( ( field, index ) => {
	const mine = ourOutputs[ index ];
	const theirs = liveOutputs && liveOutputs[ index ];

	if ( mine.kept ) {
		totals.keptByGuard++;
		keptByGuard.push( { where: field.where, formulas: mine.kept } );
	}

	if ( mine.error ) {
		totals.errors++;
		addTo( errors, mine.error.slice( 0, 160 ), { where: field.where }, examples );
	} else if ( mine.output === field.html ) {
		totals.unchanged++;
	} else {
		addTo( changes, firstDifference( field.html, mine.output ), { where: field.where, ...snippet( field.html, mine.output ) }, examples );
	}

	if ( !theirs ) {
		return;
	}

	if ( theirs.error ) {
		totals.liveErrors++;
		addTo( liveErrors, theirs.error.slice( 0, 160 ), { where: field.where }, examples );
	} else if ( theirs.output === field.html ) {
		totals.liveUnchanged++;
	}

	if ( !mine.error && !theirs.error && mine.output === theirs.output ) {
		totals.sameAsLive++;
	} else if ( !mine.error && !theirs.error ) {
		addTo( againstLive, firstDifference( theirs.output, mine.output ), { where: field.where, ...snippet( theirs.output, mine.output ) }, examples );
	}
} );

const percent = ( part, whole ) => `${ ( 100 * part / Math.max( whole, 1 ) ).toFixed( 2 ) }%`;
const report = {
	input: path.basename( args.input ),
	totals,
	seconds: ( Date.now() - started ) / 1000,
	toolbar: { ours: ours.toolbar(), live: live && live.toolbar() },
	warnings: { ours: await ours.warnings(), live: live && await live.warnings() },
	pageErrors: { ours: ours.errors.slice( 0, 20 ), live: live && live.errors.slice( 0, 20 ) },
	requestsAnsweredLocally: { ours: Object.fromEntries( ours.refused ), live: live && Object.fromEntries( live.refused ) },
	keptByGuard: keptByGuard.slice( 0, 100 ),
	againstLive: ranked( againstLive ),
	changes: ranked( changes ),
	errors: ranked( errors ),
	liveErrors: ranked( liveErrors )
};

await ours.close();
await ( live && live.close() );

const reportDir = path.join( here, 'reports' );

fs.mkdirSync( reportDir, { recursive: true } );

const reportFile = path.join( reportDir, `fields-${ new Date().toISOString().replace( /[:.]/g, '-' ) }.json` );

fs.writeFileSync( reportFile, JSON.stringify( report, null, '\t' ) );

console.log( `${ totals.fields } fields in ${ report.seconds }s` );
console.log( `this editor saves them unchanged: ${ totals.unchanged } (${ percent( totals.unchanged, totals.fields ) }); errors: ${ totals.errors }` );
console.log( `kept as loaded by the formula guard (opened read-only): ${ totals.keptByGuard }` );

if ( live ) {
	console.log( `live editor saves them unchanged: ${ totals.liveUnchanged } (${ percent( totals.liveUnchanged, totals.fields ) }); errors: ${ totals.liveErrors }` );
	console.log( `this editor saves the same HTML as the live editor: ${ totals.sameAsLive } (${ percent( totals.sameAsLive, totals.fields ) })` );
}

console.log( `report: ${ path.relative( process.cwd(), reportFile ) }` );

for ( const [ title, list, kinds ] of [ [ 'differences from the live editor', report.againstLive, againstLive.size ],
	[ 'changes from the saved HTML', report.changes, changes.size ], [ 'errors', report.errors, errors.size ],
	[ 'live editor errors', report.liveErrors, liveErrors.size ] ] ) {
	if ( list.length ) {
		console.log( `\n${ title } (${ kinds } kinds${ kinds > 25 ? ', top 25' : '' }):` );

		for ( const item of list.slice( 0, 25 ) ) {
			console.log( `  ${ String( item.fields ).padStart( 6 ) }  ${ item.key }` );
		}
	}
}
