import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import { displayMathml } from '../src/math/mathml/display.js';

const { window } = new JSDOM( '<!DOCTYPE html><body></body>' );
const NS = 'xmlns="http://www.w3.org/1998/Math/MathML"';

const parseHtml = html => new window.DOMParser().parseFromString( html, 'text/html' );
const shown = inner => displayMathml( `<math ${ NS }>${ inner }</math>`, { document: window.document, parseHtml } ).outerHTML;
const math = inner => `<math>${ inner }</math>`;

test( 'mfenced becomes brackets and separators Chrome draws', () => {
	assert.equal(
		shown( '<mfenced><mn>1</mn><mn>2</mn></mfenced>' ),
		math( '<mrow><mo fence="true" form="prefix">(</mo><mn>1</mn><mo separator="true">,</mo><mn>2</mn><mo fence="true" form="postfix">)</mo></mrow>' )
	);
} );

test( 'mfenced keeps its own brackets, an empty one and its separators, the last repeating', () => {
	assert.equal(
		shown( '<mfenced open="[" close="" separators="; |"><mi>a</mi><mi>b</mi><mi>c</mi><mi>d</mi></mfenced>' ),
		math( '<mrow><mo fence="true" form="prefix">[</mo><mi>a</mi><mo separator="true">;</mo><mi>b</mi>' +
			'<mo separator="true">|</mo><mi>c</mi><mo separator="true">|</mo><mi>d</mi></mrow>' )
	);
	assert.equal(
		shown( '<mfenced separators=""><mi>a</mi><mi>b</mi></mfenced>' ),
		math( '<mrow><mo fence="true" form="prefix">(</mo><mi>a</mi><mi>b</mi><mo fence="true" form="postfix">)</mo></mrow>' )
	);
} );

test( 'line breaks split the formula into left-aligned lines, also inside mstyle', () => {
	const lines = math( '<mtable class="c54-math__lines"><mtr><mtd><mi>a</mi></mtd></mtr><mtr><mtd><mi>b</mi></mtd></mtr></mtable>' );

	assert.equal( shown( '<mi>a</mi><mspace linebreak="newline">&nbsp;</mspace><mi>b</mi>' ), lines );
	assert.equal(
		shown( '<mstyle displaystyle="true"><mi>a</mi><mspace linebreak="newline"/><mi>b</mi></mstyle>' ),
		math( '<mstyle displaystyle="true"><mtable class="c54-math__lines"><mtr><mtd><mi>a</mi></mtd></mtr><mtr><mtd><mi>b</mi></mtd></mtr></mtable></mstyle>' )
	);
} );

test( 'a space that is not a line break stays a space, and named spaces get a length', () => {
	assert.equal(
		shown( '<mi>a</mi><mspace linebreak="goodbreak" width="thickmathspace"/><mo lspace="negativethinmathspace">b</mo>' ),
		math( '<mi>a</mi><mspace width="0.2778em"></mspace><mo lspace="-0.1667em">b</mo>' )
	);
} );

test( 'table lines and column alignment become cell borders, one value per gap with the last repeating', () => {
	assert.equal(
		shown( '<mtable rowlines="solid none" columnlines="dashed" columnalign="left right">' +
			'<mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr>' +
			'<mtr><mtd><mi>c</mi></mtd><mtd><mi>d</mi></mtd></mtr>' +
			'<mtr><mtd><mi>e</mi></mtd><mtd><mi>f</mi></mtd></mtr></mtable>' ),
		math( '<mtable style="border-collapse: collapse">' +
			'<mtr><mtd style="border-bottom: 1px solid; border-right: 1px dashed; text-align: -webkit-left"><mi>a</mi></mtd>' +
			'<mtd style="border-bottom: 1px solid; text-align: -webkit-right"><mi>b</mi></mtd></mtr>' +
			'<mtr><mtd style="border-right: 1px dashed; text-align: -webkit-left"><mi>c</mi></mtd><mtd style="text-align: -webkit-right"><mi>d</mi></mtd></mtr>' +
			'<mtr><mtd style="border-right: 1px dashed; text-align: -webkit-left"><mi>e</mi></mtd><mtd style="text-align: -webkit-right"><mi>f</mi></mtd></mtr></mtable>' )
	);
} );

test( 'letter styles use Unicode letters, including the ones Unicode placed elsewhere', () => {
	assert.equal(
		shown( '<mi mathvariant="double-struck">R</mi><mi mathvariant="double-struck">x</mi><mi mathvariant="script">B</mi>' +
			'<mi mathvariant="fraktur">g</mi><mi mathvariant="bold">AB1</mi><mi mathvariant="italic">sin</mi><mi mathvariant="normal">H</mi>' ),
		math( '<mi>ℝ</mi><mi>𝕩</mi><mi>ℬ</mi><mi>𝔤</mi><mi>𝐀𝐁𝟏</mi><mi>𝑠𝑖𝑛</mi><mi mathvariant="normal">H</mi>' )
	);
} );

test( 'a bold or italic letter Unicode has no character for keeps the attribute for the CSS', () => {
	assert.equal( shown( '<mi mathvariant="bold">α</mi><mn mathvariant="italic">2</mn>' ), math( '<mi mathvariant="bold">α</mi><mn mathvariant="italic">2</mn>' ) );
} );

test( 'a bevelled fraction becomes a raised numerator, a slash and a lowered denominator', () => {
	assert.equal(
		shown( '<mfrac bevelled="true"><mn>1</mn><mn>2</mn></mfrac><mfrac bevelled="false"><mn>3</mn><mn>4</mn></mfrac>' ),
		math( '<mrow><mpadded voffset="0.2em"><mn>1</mn></mpadded><mo stretchy="false" lspace="0.05em" rspace="0.05em">/</mo>' +
			'<mpadded voffset="-0.2em"><mn>2</mn></mpadded></mrow><mfrac><mn>3</mn><mn>4</mn></mfrac>' )
	);
} );

test( 'a written sum (mstack) becomes right-aligned rows with its line', () => {
	assert.equal(
		shown( '<mstack stackalign="right"><mn>11</mn><msrow><mo>+</mo><mn>10</mn></msrow><msline>&nbsp;</msline><mn>101</mn></mstack>' ),
		math( '<mtable class="c54-math__stack"><mtr><mtd><mn>11</mn></mtd></mtr>' +
			'<mtr><mtd style="border-bottom: 1px solid"><mrow><mo>+</mo><mn>10</mn></mrow></mtd></mtr>' +
			'<mtr><mtd><mn>101</mn></mtd></mtr></mtable>' )
	);
} );

test( 'boxes keep their notation for the CSS; unknown MathML shows its content as a row', () => {
	assert.equal(
		shown( '<menclose notation="box"><mi>x</mi></menclose><mlongdiv><mn>4</mn></mlongdiv>' ),
		math( '<menclose notation="box"><mi>x</mi></menclose><mrow><mn>4</mn></mrow>' )
	);
} );

test( 'only MathML and display attributes are copied: no HTML, pictures, handlers, links, styles or classes', () => {
	assert.equal(
		shown( '<semantics><mrow><mtext><img src="x" onerror="alert(1)"><b>bold</b>text</mtext>' +
			'<mi onclick="alert(1)" href="javascript:alert(1)" style="color:red" class="c54-formula-window" mathcolor="red">a</mi>' +
			'<mglyph src="x.png"/></mrow><annotation-xml encoding="text/html"><img src="x" onerror="alert(1)"></annotation-xml>' +
			'<annotation encoding="LaTeX">a</annotation></semantics>' ),
		math( '<semantics><mrow><mtext>text</mtext><mi mathcolor="red">a</mi></mrow></semantics>' )
	);
} );

test( 'the root keeps display attributes and drops the rest', () => {
	assert.equal(
		displayMathml( `<math ${ NS } class="wrs_chemistry" display="block" style="font-family:x" onload="alert(1)"><mi>x</mi></math>`, { document: window.document, parseHtml } ).outerHTML,
		'<math display="block"><mi>x</mi></math>'
	);
} );

test( 'text in a token is kept as written, spaces included', () => {
	assert.equal( shown( '<mo>&nbsp;</mo><mtext>a  b</mtext>' ), math( '<mo>&nbsp;</mo><mtext>a  b</mtext>' ) );
} );
