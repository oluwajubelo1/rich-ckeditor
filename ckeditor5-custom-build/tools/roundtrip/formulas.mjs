// Opens every saved formula the way the new editor will and saves it back, then reports what changed.
//
//   node tools/roundtrip/formulas.mjs [--input <file.jsonl>] [--limit <n>] [--examples <n>]
//
// The input has one JSON object per line: { "source": "...", "id": ..., "html": "<p>...<math>...</math></p>" }.
// The report goes to tools/roundtrip/reports/, which git ignores: it quotes question content.

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { JSDOM } from 'jsdom';
import temml from 'temml';

import { mathmlToLatex } from '../../src/math/mathml/to-latex.js';
import { latexToMathml } from '../../src/math/mathml/from-latex.js';
import { normaliseMathml } from '../../src/math/mathml/normalise.js';
import { phoneLatex, withoutSkippedOnPurpose } from '../../tests/support/phone.mjs';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const { values: args } = parseArgs( {
	options: {
		input: { type: 'string', default: path.join( here, 'data', 'formula-fields.jsonl' ) },
		limit: { type: 'string' },
		examples: { type: 'string', default: '3' }
	}
} );

const PHONE_TAGS = new Set( [
	'math', 'mrow', 'mtr', 'msup', 'msub', 'munder', 'mover', 'msubsup', 'munderover', 'mfrac', 'mlongdiv', 'msqrt',
	'mroot', 'mfenced', 'mi', 'mn', 'mo', 'mtable', 'mtd', 'mmultiscripts', 'mprescripts'
] );

const { window } = new JSDOM( '<!DOCTYPE html><body></body>' );
const originalHolder = window.document.createElement( 'div' );
const savedHolder = window.document.createElement( 'div' );

function parseInto( holder, html ) {
	holder.innerHTML = html;

	return holder.querySelector( 'math' );
}

const parseHtml = html => {
	savedHolder.innerHTML = html;

	return savedHolder;
};

async function readFormulas( file ) {
	const formulas = new Map();
	let fields = 0;
	const lines = readline.createInterface( { input: fs.createReadStream( file ) } );

	for await ( const line of lines ) {
		if ( !line.trim() ) {
			continue;
		}

		const { source, id, html } = JSON.parse( line );

		fields++;

		for ( const [ markup ] of html.matchAll( /<math\b[\s\S]*?<\/math>/gi ) ) {
			const entry = formulas.get( markup );

			if ( entry ) {
				entry.count++;
			} else {
				formulas.set( markup, { count: 1, where: `${ source }:${ id }` } );
			}
		}
	}

	return { fields, formulas };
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

	const window = list => list.slice( index, index + 3 ).join( '' );

	return { signature: `${ window( a ) }  ⟶  ${ window( b ) }`, index };
}

function addTo( map, key, entry, examples ) {
	const bucket = map.get( key ) || { formulas: 0, occurrences: 0, examples: [] };

	bucket.formulas++;
	bucket.occurrences += entry.count;

	if ( bucket.examples.length < examples ) {
		bucket.examples.push( entry.example );
	}

	map.set( key, bucket );
}

function ranked( map, top = 40 ) {
	return [ ...map ].sort( ( x, y ) => y[ 1 ].occurrences - x[ 1 ].occurrences ).slice( 0, top )
		.map( ( [ key, bucket ] ) => ( { key, ...bucket } ) );
}

const started = Date.now();
const { fields, formulas } = await readFormulas( args.input );
const limit = args.limit ? Number( args.limit ) : Infinity;
const examples = Number( args.examples );
const totals = { formulas: 0, occurrences: 0, same: 0, sameOccurrences: 0, unstable: 0, errors: 0, lossy: 0, phoneUnread: 0, phoneUnreadBefore: 0 };
const differences = new Map();
const errors = new Map();
const lossy = new Map();
const unstable = new Map();
const phoneGaps = new Map();

for ( const [ markup, entry ] of formulas ) {
	if ( totals.formulas >= limit ) {
		break;
	}

	totals.formulas++;
	totals.occurrences += entry.count;

	const original = parseInto( originalHolder, markup );

	if ( !original ) {
		addTo( errors, 'could not parse the saved MathML', { ...entry, example: { where: entry.where, markup } }, examples );
		totals.errors++;
		continue;
	}

	const before = normaliseMathml( original, { canonical: true } );
	const display = original.getAttribute( 'display' ) === 'block';
	const imported = mathmlToLatex( original );
	let saved;

	if ( imported.lossy.length ) {
		totals.lossy++;

		for ( const reason of imported.lossy ) {
			addTo( lossy, reason, { ...entry, example: { where: entry.where, latex: imported.latex } }, examples );
		}
	}

	try {
		saved = latexToMathml( imported.latex, { chemistry: imported.chemistry, display, parseHtml } );
	} catch ( error ) {
		totals.errors++;
		addTo( errors, error.message.split( ' at position' )[ 0 ].trim(), { ...entry, example: { where: entry.where, latex: imported.latex } }, examples );
		continue;
	}

	const after = normaliseMathml( parseInto( savedHolder, saved ), { canonical: true } );

	// The phone app draws a formula whose LaTeX it can't read with a simpler converter (see phoneLatex).
	const phoneReads = mathml => {
		try {
			temml.renderToString( phoneLatex( mathml ), { throwOnError: true } );

			return true;
		} catch {
			return false;
		}
	};

	if ( !phoneReads( markup ) ) {
		totals.phoneUnreadBefore++;
	}

	if ( !phoneReads( saved ) ) {
		totals.phoneUnread++;
	}

	for ( const [ , tag ] of withoutSkippedOnPurpose( saved ).matchAll( /<([a-z]+)[\s/>]/g ) ) {
		if ( !PHONE_TAGS.has( tag ) ) {
			addTo( phoneGaps, tag, { ...entry, example: { where: entry.where, latex: imported.latex } }, examples );
		}
	}

	if ( before === after ) {
		totals.same++;
		totals.sameOccurrences += entry.count;
	} else {
		const { signature } = firstDifference( before, after );

		addTo( differences, signature, { ...entry, example: { where: entry.where, latex: imported.latex, before, after } }, examples );
	}

	const reimported = mathmlToLatex( parseInto( savedHolder, saved ) );
	let again;

	try {
		again = latexToMathml( reimported.latex, { chemistry: reimported.chemistry, display, parseHtml } );
	} catch ( error ) {
		again = `error: ${ error.message }`;
	}

	if ( again !== saved ) {
		totals.unstable++;

		const { signature } = firstDifference( saved, again );

		addTo( unstable, signature, { ...entry, example: { where: entry.where, latex: imported.latex, second: reimported.latex } }, examples );
	}
}

const percent = ( part, whole ) => `${ ( 100 * part / Math.max( whole, 1 ) ).toFixed( 2 ) }%`;
const report = {
	input: path.basename( args.input ),
	fields,
	uniqueFormulas: formulas.size,
	checked: totals,
	seconds: ( Date.now() - started ) / 1000,
	differences: ranked( differences ),
	errors: ranked( errors ),
	unstable: ranked( unstable ),
	lossy: ranked( lossy ),
	phoneGaps: ranked( phoneGaps )
};
const reportDir = path.join( here, 'reports' );

fs.mkdirSync( reportDir, { recursive: true } );

const reportFile = path.join( reportDir, `formulas-${ new Date().toISOString().replace( /[:.]/g, '-' ) }.json` );

fs.writeFileSync( reportFile, JSON.stringify( report, null, '\t' ) );

console.log( `${ fields } fields, ${ formulas.size } different formulas; checked ${ totals.formulas } (${ totals.occurrences } uses) in ${ report.seconds }s` );
console.log( `same after open and save: ${ totals.same } (${ percent( totals.same, totals.formulas ) }), by uses ${ percent( totals.sameOccurrences, totals.occurrences ) }` );
console.log( `could not save: ${ totals.errors }; changes again on a second save: ${ totals.unstable }; importer named a loss: ${ totals.lossy }` );
console.log( `phone app can't read: ${ totals.phoneUnreadBefore } as stored, ${ totals.phoneUnread } after open and save` );
console.log( `report: ${ path.relative( process.cwd(), reportFile ) }` );

for ( const [ title, list, kinds ] of [ [ 'differences', report.differences, differences.size ], [ 'errors', report.errors, errors.size ],
	[ 'unstable', report.unstable, unstable.size ], [ 'lossy', report.lossy, lossy.size ], [ 'phone gaps', report.phoneGaps, phoneGaps.size ] ] ) {
	if ( list.length ) {
		console.log( `\n${ title } (${ kinds } kinds${ kinds > 25 ? ', top 25' : '' }):` );

		for ( const item of list.slice( 0, 25 ) ) {
			console.log( `  ${ String( item.formulas ).padStart( 5 ) } / ${ String( item.occurrences ).padStart( 5 ) }  ${ item.key.slice( 0, 160 ) }` );
		}
	}
}
