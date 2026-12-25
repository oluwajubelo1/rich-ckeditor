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
	assert.equal( shown( '<mo>&nbsp;</mo><mtext>a  b</mtext>' ), math( '<mo lspace="0" rspace="0">&nbsp;</mo><mtext>a  b</mtext>' ) );
} );

test( 'the limits of a sum stay above and below it, unless the formula says otherwise', () => {
	assert.equal(
		shown( '<munderover><mo>∑</mo><mi>i</mi><mi>n</mi></munderover><munder><mo movablelimits="true">lim</mo><mi>x</mi></munder>' ),
		math( '<munderover><mo movablelimits="false">∑</mo><mi>i</mi><mi>n</mi></munderover><munder><mo movablelimits="true">lim</mo><mi>x</mi></munder>' )
	);
} );

test( 'a bar over letters and a line under them become borders as wide as the letters', () => {
	assert.equal(
		shown( '<mover><mrow><mi>X</mi><mi>Y</mi></mrow><mo accent="false">¯</mo></mover><munder><mi>x</mi><mo>_</mo></munder>' ),
		math( '<menclose notation="top"><mrow><mi>X</mi><mi>Y</mi></mrow></menclose><menclose notation="bottom"><mi>x</mi></menclose>' )
	);
} );

test( 'an accent saved as a combining character becomes the character Chrome draws over the letter', () => {
	assert.equal(
		shown( '<mover accent="true"><mi>a</mi><mo>\u20D7</mo></mover><mover accent="true"><mi>i</mi><mo>^</mo></mover>' ),
		math( '<mover accent="true"><mi>a</mi><mo>→</mo></mover><mover accent="true"><mi>i</mi><mo>^</mo></mover>' )
	);
} );

function arrowParts( inner ) {
	const holder = window.document.createElement( 'div' );

	holder.innerHTML = shown( inner );

	const table = holder.querySelector( 'mtable' );
	const [ over, arrow, under ] = [ ...table.children ].map( row => row.firstElementChild );

	return {
		table: table.getAttribute( 'class' ),
		over: over.innerHTML,
		arrow: arrow.getAttribute( 'class' ),
		picture: /^background-image: url\("data:image\/svg\+xml,%3Csvg/.test( arrow.getAttribute( 'style' ) ),
		space: arrow.innerHTML,
		under: under.innerHTML
	};
}

test( 'an arrow with a condition becomes a table: the condition, an arrow drawn across the cell, a phantom below', () => {
	assert.deepEqual( arrowParts( '<mover><mo>→</mo><msub><mi>MnO</mi><mn>2</mn></msub></mover>' ), {
		table: 'c54-math__arrow-with-conditions',
		over: '<mstyle scriptlevel="+1"><msub><mi>MnO</mi><mn>2</mn></msub></mstyle>',
		arrow: 'c54-math__arrow c54-math__arrow_right',
		picture: true,
		space: '<mspace width="1.8em" height="0.5em" depth="0.2em"></mspace>',
		under: '<mphantom><mstyle scriptlevel="+1"><msub><mi>MnO</mi><mn>2</mn></msub></mstyle></mphantom>'
	} );
} );

test( 'conditions above and below an arrow, and below only, keep their places', () => {
	const both = arrowParts( '<munderover><mo>⇌</mo><mi>heat</mi><mi>catalyst</mi></munderover>' );
	const below = arrowParts( '<munder><mo>←</mo><mi>heat</mi></munder>' );

	assert.deepEqual( [ both.over, both.arrow, both.under ], [
		'<mstyle scriptlevel="+1"><mi>catalyst</mi></mstyle>', 'c54-math__arrow c54-math__arrow_equilibrium', '<mstyle scriptlevel="+1"><mi>heat</mi></mstyle>'
	] );
	assert.deepEqual( [ below.over, below.arrow, below.under ], [
		'<mphantom><mstyle scriptlevel="+1"><mi>heat</mi></mstyle></mphantom>', 'c54-math__arrow c54-math__arrow_left', '<mstyle scriptlevel="+1"><mi>heat</mi></mstyle>'
	] );
} );

test( 'a blank operator WIRIS used as a space gets no operator spacing around it', () => {
	assert.equal(
		shown( '<mi>x</mi><mo>&nbsp;</mo><mo>=</mo><mo lspace="1em">&nbsp;</mo><mn>1</mn>' ),
		math( '<mi>x</mi><mo lspace="0" rspace="0">&nbsp;</mo><mo>=</mo><mo lspace="1em" rspace="0">&nbsp;</mo><mn>1</mn>' )
	);
	assert.equal(
		shown( '<mi>x</mi><mo>\u2062&nbsp;\u2062</mo><mi>sin</mi><mo>\u2061</mo><mi>y</mi>' ),
		math( '<mi>x</mi><mo lspace="0" rspace="0">\u2062&nbsp;\u2062</mo><mi>sin</mi><mo>\u2061</mo><mi>y</mi>' ),
		'also with the marks saved for the phone app'
	);
} );

test( 'signs saved full width for the phone app are drawn as WIRIS saved them', () => {
	assert.equal( shown( '<mi>＄</mi><mn>5</mn><mi>％</mi><mi>＆</mi><mi>＿</mi>' ), math( '<mo>$</mo><mn>5</mn><mo>%</mo><mo>&amp;</mo><mo>_</mo>' ) );
	assert.equal( shown( '<mi>constructor</mi>' ), math( '<mi>constructor</mi>' ), 'a word that JavaScript objects have as a name' );
} );

test( 'each pair of bars or brackets gets a row of its own, so Chrome stretches it to its own content only', () => {
	assert.equal(
		shown( '<mo>|</mo><mi>A</mi><mo>|</mo><mo>=</mo><mn>2</mn><mo>(</mo><mo>-</mo><mn>1</mn><mo>)</mo>' ),
		math( '<mrow><mo>|</mo><mi>A</mi><mo>|</mo></mrow><mo>=</mo><mn>2</mn><mrow><mo>(</mo><mo>-</mo><mn>1</mn><mo>)</mo></mrow>' )
	);
	assert.equal(
		shown( '<mo>|</mo><mo>|</mo><mi>v</mi><mo>|</mo><mo>|</mo>' ),
		math( '<mrow><mo>|</mo><mrow><mo>|</mo><mi>v</mi><mo>|</mo></mrow><mo>|</mo></mrow>' )
	);
} );

test( 'a lone bar or bracket stays as it is, and brackets around a lone bar still pair', () => {
	assert.equal(
		shown( '<mi>P</mi><mo>(</mo><mi>A</mi><mo>|</mo><mi>B</mi><mo>)</mo><mo>+</mo><mo>|</mo><mi>x</mi><mo>]</mo>' ),
		math( '<mi>P</mi><mrow><mo>(</mo><mi>A</mi><mo>|</mo><mi>B</mi><mo>)</mo></mrow><mo>+</mo><mo>|</mo><mi>x</mi><mo>]</mo>' )
	);
} );

test( 'the base of a root sits in a row, so the root clears a power in it', () => {
	assert.equal(
		shown( '<mroot><msup><mi>x</mi><mn>3</mn></msup><mn>3</mn></mroot>' ),
		math( '<mroot><mrow><msup><mi>x</mi><mn>3</mn></msup></mrow><mn>3</mn></mroot>' )
	);
} );

test( 'a power on a closing bracket or bar becomes a power on the whole bracket', () => {
	assert.equal(
		shown( '<mo>(</mo><mi>a</mi><mo>-</mo><mi>b</mi><msup><mo>)</mo><mn>2</mn></msup>' ),
		math( '<msup><mrow><mo>(</mo><mi>a</mi><mo>-</mo><mi>b</mi><mo>)</mo></mrow><mn>2</mn></msup>' )
	);
	assert.equal(
		shown( '<mo>|</mo><mn>3</mn><msup><mo>|</mo><mn>2</mn></msup><mo>+</mo><mo>|</mo><mn>5</mn><msub><mo>|</mo><mi>n</mi></msub>' ),
		math( '<msup><mrow><mo>|</mo><mn>3</mn><mo>|</mo></mrow><mn>2</mn></msup><mo>+</mo><msub><mrow><mo>|</mo><mn>5</mn><mo>|</mo></mrow><mi>n</mi></msub>' )
	);
} );

test( 'a closing bar that WIRIS put in a row with what follows it still pairs with its opening bar', () => {
	assert.equal(
		shown( '<mo>|</mo><mn>9</mn><mrow><msup><mo>|</mo><mn>2</mn></msup><mo>+</mo></mrow><mo>|</mo><mn>1</mn><msup><mo>|</mo><mn>2</mn></msup>' ),
		math( '<msup><mrow><mo>|</mo><mn>9</mn><mo>|</mo></mrow><mn>2</mn></msup><mo>+</mo><msup><mrow><mo>|</mo><mn>1</mn><mo>|</mo></mrow><mn>2</mn></msup>' )
	);
} );

test( 'a power on a bracket with nothing to pair, and a row opening with one, are left as they are', () => {
	assert.equal(
		shown( '<mi>x</mi><msup><mo>)</mo><mn>2</mn></msup><mrow><mo>]</mo><mi>y</mi></mrow>' ),
		math( '<mi>x</mi><msup><mo>)</mo><mn>2</mn></msup><mrow><mo>]</mo><mi>y</mi></mrow>' )
	);
} );

test( 'a bracket pair that WIRIS split into two one-sided <mfenced> becomes one pair again', () => {
	assert.equal(
		shown( '<mfenced open="{" close=""><mi>a</mi></mfenced><mo>,</mo><mfenced open="" close="}"><mi>b</mi></mfenced>' ),
		math( '<mrow><mo fence="true" form="prefix">{</mo><mi>a</mi><mo>,</mo><mi>b</mi><mo fence="true" form="postfix">}</mo></mrow>' )
	);
	assert.equal(
		shown( '<mfenced open="{" close=""><mrow><mi>a</mi><mo>,</mo><mfenced open="" close="}"><mi>b</mi></mfenced></mrow></mfenced>' ),
		math( '<mrow><mo fence="true" form="prefix">{</mo><mi>a</mi><mo>,</mo><mi>b</mi><mo fence="true" form="postfix">}</mo></mrow>' )
	);
} );

test( 'a one-sided bracket with no partner, as for cases, keeps its own row', () => {
	assert.equal(
		shown( '<mi>f</mi><mo>=</mo><mfenced open="{" close=""><mtable><mtr><mtd><mn>1</mn></mtd></mtr></mtable></mfenced>' ),
		math( '<mi>f</mi><mo>=</mo><mrow><mo fence="true" form="prefix">{</mo><mtable><mtr><mtd><mn>1</mn></mtd></mtr></mtable></mrow>' )
	);
} );

test( 'growing round brackets saved for the phone app draw from the row inside, as before', () => {
	const saved = '<mfenced open="" close=""><mrow><mstyle><mo>(</mo></mstyle><mfrac><mn>1</mn><mn>2</mn></mfrac><mstyle><mo>)</mo></mstyle></mrow></mfenced>';
	const before = '<mrow><mo>(</mo><mfrac><mn>1</mn><mn>2</mn></mfrac><mo>)</mo></mrow>';

	assert.equal( shown( saved ), shown( before ) );
	assert.equal( shown( `<msup>${ saved }<mn>8</mn></msup>` ), shown( `<msup>${ before }<mn>8</mn></msup>` ) );
} );

test( 'a box saved for the phone app draws as the box the editor CSS draws', () => {
	assert.equal(
		shown( '<mi>y</mi><mo>=</mo><mrow style="border:1px solid;padding:0.1em 0.2em"><mi>x</mi><mo>=</mo><mn>4</mn></mrow>' ),
		shown( '<mi>y</mi><mo>=</mo><menclose notation="box"><mi>x</mi><mo>=</mo><mn>4</mn></menclose>' )
	);
} );

test( 'a percent saved for the phone app draws as before', () => {
	assert.equal( shown( '<mn>40</mn><mstyle><mo>%</mo></mstyle>' ), shown( '<mn>40</mn><mo>%</mo>' ) );
} );

test( 'mstyle with settings, and mfenced with brackets, are not taken for the phone shapes', () => {
	assert.match( shown( '<mstyle mathcolor="red"><mo>(</mo></mstyle>' ), /<mstyle mathcolor="red">/ );
	assert.match( shown( '<mfenced open="" close="]"><mi>x</mi></mfenced>' ), /<mo fence="true" form="postfix">]<\/mo>/ );
} );
