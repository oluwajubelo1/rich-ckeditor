// Checks what the formula window does to real formulas: each saved formula is opened as LaTeX, loaded into the
// window's MathLive field, read back, and saved. A formula passes when that saves the same as saving the
// opened LaTeX directly, so changing one part of a formula leaves the rest alone.
//
//   node tools/roundtrip/mathlive.mjs [--input <file.jsonl>] [--limit <n>] [--examples <n>]
//
// Needs `npm run build` first. Reads the git-ignored data export, writes a git-ignored report.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { mathmlToLatex } from '../../src/math/mathml/to-latex.js';
import { latexToMathml } from '../../src/math/mathml/from-latex.js';
import { normaliseMathml } from '../../src/math/mathml/normalise.js';
import { document, parseMath } from '../../tests/support/dom.mjs';
import { openEditorPage } from '../../tests/support/browser.mjs';

const HERE = new URL( '.', import.meta.url );
const { values } = parseArgs( { options: {
	input: { type: 'string', default: fileURLToPath( new URL( 'data/formula-fields.jsonl', HERE ) ) },
	limit: { type: 'string' },
	examples: { type: 'string', default: '3' }
} } );

const parseHtml = html => {
	const holder = document.createElement( 'div' );

	holder.innerHTML = html;

	return holder;
};
const canonical = mathml => normaliseMathml( parseMath( mathml ), { canonical: true } );
const save = ( latex, chemistry ) => latexToMathml( latex, { chemistry, parseHtml } );

const formulas = new Map();

for ( const line of readFileSync( values.input, 'utf8' ).split( '\n' ) ) {
	if ( !line ) {
		continue;
	}

	const { html, source, id } = JSON.parse( line );

	for ( const [ mathml ] of html.matchAll( /<math\b[\s\S]*?<\/math>/gi ) ) {
		if ( !formulas.has( mathml ) ) {
			formulas.set( mathml, `${ source }:${ id }` );
		}
	}
}

let entries = [ ...formulas.entries() ];

if ( values.limit ) {
	entries = entries.slice( 0, Number( values.limit ) );
}

const opened = [];

for ( const [ mathml, where ] of entries ) {
	const element = parseMath( mathml );

	if ( element ) {
		const { latex, chemistry } = mathmlToLatex( element );

		opened.push( { mathml, where, latex, chemistry } );
	}
}

const started = Date.now();
const editor = await openEditorPage();

await editor.page.evaluate( () => {
	const Field = customElements.get( 'math-field' );
	const field = new Field();

	document.body.appendChild( field );
	// The same as FIELD_MACROS in src/math/ui/formulawindow.js.
	field.macros = { ...field.macros, hline: '' };
	window.throughField = latexes => latexes.map( latex => {
		field.setValue( latex, { mode: 'math', silenceNotifications: true } );

		return { latex: field.getValue( 'latex' ), errors: field.errors.map( error => `${ error.code } ${ error.arg || '' }`.trim() ) };
	} );
} );

const BATCH = 400;
const results = { same: 0, changed: [], unsaveable: [], directFailed: 0, withErrors: 0 };
// MathLive keeps LaTeX it can't draw, but marks it in red in the field.
const shownAsErrors = new Map();
const commandCounts = new Map();

for ( let start = 0; start < opened.length; start += BATCH ) {
	const batch = opened.slice( start, start + BATCH );
	const back = await editor.page.evaluate( latexes => window.throughField( latexes ), batch.map( entry => entry.latex ) );

	batch.forEach( ( entry, index ) => {
		let direct;

		try {
			direct = canonical( save( entry.latex, entry.chemistry ) );
		} catch ( error ) {
			results.directFailed++;

			return;
		}

		const fieldLatex = back[ index ].latex;

		for ( const error of back[ index ].errors ) {
			const seen = shownAsErrors.get( error ) || { formulas: 0, example: entry };

			seen.formulas++;
			shownAsErrors.set( error, seen );
		}

		if ( back[ index ].errors.length ) {
			results.withErrors++;
		}
		let viaField;

		try {
			viaField = canonical( save( fieldLatex, entry.chemistry ) );
		} catch ( error ) {
			results.unsaveable.push( { ...entry, fieldLatex, error: error.message } );
			countCommands( entry.latex, fieldLatex );

			return;
		}

		if ( viaField === direct ) {
			results.same++;
		} else {
			results.changed.push( { ...entry, fieldLatex } );
			countCommands( entry.latex, fieldLatex );
		}
	} );
}

await editor.close();

// Commands in the opened LaTeX that the field's LaTeX no longer has point at what MathLive rewrites.
function countCommands( before, after ) {
	const lost = new Set( before.match( /\\[a-zA-Z]+/g ) || [] );

	for ( const command of after.match( /\\[a-zA-Z]+/g ) || [] ) {
		lost.delete( command );
	}

	const key = lost.size ? [ ...lost ].sort().join( ' ' ) : '(same commands)';

	commandCounts.set( key, ( commandCounts.get( key ) || 0 ) + 1 );
}

const checked = opened.length - results.directFailed;
const percent = value => ( 100 * value / checked ).toFixed( 2 );
const examples = Number( values.examples );

console.log( `${ checked } formulas through the formula window in ${ ( ( Date.now() - started ) / 1000 ).toFixed( 1 ) }s` );
console.log( `save the same: ${ results.same } (${ percent( results.same ) }%)` );
console.log( `save differently: ${ results.changed.length }; can't save after the field: ${ results.unsaveable.length }` );
console.log( `shown with a red mark in the field: ${ results.withErrors } (${ percent( results.withErrors ) }%)` );

for ( const [ error, { formulas: count, example } ] of [ ...shownAsErrors.entries() ].sort( ( a, b ) => b[ 1 ].formulas - a[ 1 ].formulas ) ) {
	console.log( `${ String( count ).padStart( 7 ) }  ${ error }   e.g. ${ example.where } ${ example.latex.slice( 0, 120 ) }` );
}

console.log( '\nby commands the field dropped or rewrote:' );

for ( const [ key, count ] of [ ...commandCounts.entries() ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] ).slice( 0, 25 ) ) {
	console.log( `${ String( count ).padStart( 7 ) }  ${ key }` );
}

for ( const [ label, list ] of [ [ 'changed', results.changed ], [ 'unsaveable', results.unsaveable ] ] ) {
	for ( const entry of list.slice( 0, examples ) ) {
		console.log( `\n${ label } ${ entry.where }\n  opened: ${ entry.latex }\n  field:  ${ entry.fieldLatex }${ entry.error ? `\n  error:  ${ entry.error }` : '' }` );
	}
}

const reports = new URL( 'reports/', HERE );

mkdirSync( reports, { recursive: true } );

const file = new URL( `mathlive-${ new Date().toISOString().replace( /[:.]/g, '-' ) }.json`, reports );

writeFileSync( file, JSON.stringify( { checked, same: results.same, withErrors: results.withErrors,
	shownAsErrors: Object.fromEntries( [ ...shownAsErrors ].map( ( [ error, { formulas: count } ] ) => [ error, count ] ) ),
	commandCounts: Object.fromEntries( commandCounts ),
	changed: results.changed, unsaveable: results.unsaveable }, null, 1 ) );
console.log( `\nreport: ${ fileURLToPath( file ) }` );
