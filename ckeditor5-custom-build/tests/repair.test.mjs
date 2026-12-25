import { test } from 'node:test';
import assert from 'node:assert/strict';

import { repairForPhones } from '../src/math/mathml/repair.js';
import { parseHtml } from './support/dom.mjs';
import { phoneLatex, tagsThePhoneSkips } from './support/phone.mjs';

const NS = 'xmlns="http://www.w3.org/1998/Math/MathML"';
const math = ( inner, attributes = '' ) => `<math ${ NS }${ attributes }>${ inner }</math>`;
const repair = mathml => repairForPhones( mathml, { parseHtml } );
const letters = word => Array.from( word, letter => `<mi>${ letter }</mi>` ).join( '' );
const round = inner => `<mfenced open="" close=""><mrow><mstyle><mo>(</mo></mstyle>${ inner }<mstyle><mo>)</mo></mstyle></mrow></mfenced>`;
const row = ( ...cells ) => `<mtr>${ cells.map( cell => `<mtd>${ cell }</mtd>` ).join( '' ) }</mtr>`;

// What the phone app shows of each one as it was saved, the saved formula, and the repaired one.
const repaired = [
	[ 'nothing of a formula pasted from a web page', '',
		`<semantics><mrow>${ letters( 'F' ) }<mo>=</mo>${ letters( 'ma' ) }</mrow><annotation encoding="application/x-tex">F = ma</annotation></semantics>`,
		`<mi>F</mi><mo>=</mo>${ letters( 'ma' ) }` ],
	[ 'no words from <mtext>', '=5', '<mtext>Rate</mtext><mo>=</mo><mn>5</mn>', '<mi>Rate</mi><mo>=</mo><mn>5</mn>' ],
	[ 'no fraction inside <mstyle>', 'x=', '<mi>x</mi><mo>=</mo><mstyle displaystyle="true"><mfrac><mn>1</mn><mn>2</mn></mfrac></mstyle>',
		'<mi>x</mi><mo>=</mo><mfrac><mn>1</mn><mn>2</mn></mfrac>' ],
	[ 'no words over an arrow', 'A→^{}B',
		'<mi>A</mi><mover><mo stretchy="true" minsize="3.0em">→</mo><mpadded width="+0.6em" lspace="0.3em"><mtext>heat</mtext></mpadded></mover><mi>B</mi>',
		'<mi>A</mi><mover><mo>→</mo><mi>heat</mi></mover><mi>B</mi>' ],
	[ 'no letter under a bar', '=2', '<menclose notation="top"><mi>B</mi></menclose><mo>=</mo><mn>2</mn>',
		'<mover><mi>B</mi><mo>¯</mo></mover><mo>=</mo><mn>2</mn>' ],
	[ 'two lines run into one', 'x=1y=2', '<mi>x</mi><mo>=</mo><mn>1</mn><mspace linebreak="newline"></mspace><mi>y</mi><mo>=</mo><mn>2</mn>',
		`<mtable columnalign="left">${ row( '<mi>x</mi><mo>=</mo><mn>1</mn>' ) }${ row( '<mi>y</mi><mo>=</mo><mn>2</mn>' ) }</mtable>` ],
	[ 'a percent sign that hides what follows', '40%x', '<mn>40</mn><mo>%</mo><mi>x</mi>', '<mn>40</mn><mi>％</mi><mi>x</mi>' ],
	[ 'an accent it can\'t read', 'B^{^}', '<mover><mi>B</mi><mo>^</mo></mover>', '<mover><mi>B</mi><mo>ˆ</mo></mover>' ],
	[ 'round brackets for bars', '\\left(x-y\\right)=3', '<mfenced open="|" close="|"><mrow><mi>x</mi><mo>-</mo><mi>y</mi></mrow></mfenced><mo>=</mo><mn>3</mn>',
		'<mrow><mo>|</mo><mi>x</mi><mo>-</mo><mi>y</mi><mo>|</mo></mrow><mo>=</mo><mn>3</mn>' ],
	[ 'words run together', 'loadof5', `${ letters( 'load' ) }<mo>&nbsp;</mo>${ letters( 'of' ) }<mo>&nbsp;</mo><mn>5</mn>`,
		`${ letters( 'load' ) }<mo>\u2062&nbsp;\u2062</mo>${ letters( 'of' ) }<mo>\u2062&nbsp;\u2062</mo><mn>5</mn>` ]
];

for ( const [ name, onPhone, saved, expected ] of repaired ) {
	test( `repairs a formula where the phone shows ${ name }`, () => {
		const result = repair( math( saved ) );

		assert.equal( phoneLatex( math( saved ) ), onPhone );
		assert.equal( result, math( expected ) );
		assert.deepEqual( tagsThePhoneSkips( result ), [] );
		assert.equal( repair( result ), result, 'a second time changes nothing' );
	} );
}

test( 'keeps a repaired formula on its own line, and a chemistry formula chemistry', () => {
	assert.equal(
		repair( math( '<semantics><mrow><msub><mi mathvariant="normal">H</mi><mn>2</mn></msub></mrow></semantics>', ' class="wrs_chemistry" display="block"' ) ),
		math( '<msub><mi mathvariant="normal">H</mi><mn>2</mn></msub>', ' class="wrs_chemistry" display="block"' )
	);
} );

const kept = {
	'blanks beside signs the phone spaces itself': '<mi>x</mi><mo>&nbsp;</mo><mo>=</mo><mo>&nbsp;</mo><mfenced><mn>1</mn><mn>2</mn></mfenced>',
	'a determinant, where our bars would be too short': `<mfenced open="|" close="|"><mtable>${ row( '<mn>1</mn>', '<mn>2</mn>' ) }${ row( '<mn>3</mn>', '<mn>4</mn>' ) }</mtable></mfenced>`,
	'# and function names, which the app\'s second converter draws': '<mo>#</mo><mn>500</mn><mo>=</mo><mi>sin</mi><mi>x</mi>',
	'round brackets saved by this editor': `${ round( '<mi>x</mi><mo>+</mo><mn>1</mn>' ) }`,
	'attributes and spacing of a formula the phone shows': '<mrow><mi mathcolor="#ff0000">x</mi>\n  <mspace width="1em"></mspace><mn>2</mn></mrow>',
	'a long addition, which would not come back the same': '<mstack><mn>121</mn><msrow><mo>+</mo><mn>11</mn></msrow></mstack>'
};

for ( const [ name, inner ] of Object.entries( kept ) ) {
	test( `leaves exactly as saved: ${ name }`, () => {
		const saved = math( inner, ' style="font-family:Arial"' );

		assert.equal( repair( saved ), saved );
	} );
}
