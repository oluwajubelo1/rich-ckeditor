import { test } from 'node:test';
import assert from 'node:assert/strict';

import { mathmlToLatex } from '../src/math/mathml/to-latex.js';
import { parseMath } from './support/dom.mjs';

const NS = 'xmlns="http://www.w3.org/1998/Math/MathML"';
const math = ( inner, attributes = '' ) => parseMath( `<math ${ NS }${ attributes }>${ inner }</math>` );
const latexOf = ( inner, attributes ) => mathmlToLatex( math( inner, attributes ) ).latex;

const cases = [
	[ 'WIRIS spaces, fractions and powers',
		'<mi>x</mi><mo>&nbsp;</mo><mo>=</mo><mo>&nbsp;</mo><mfrac><mrow><mi>A</mi><msup><mn>1</mn><mn>2</mn></msup><mo>+</mo><mo>&nbsp;</mo><mi>B</mi><msup><mn>1</mn><mrow><mn>1</mn><mo>/</mo><mn>2</mn></mrow></msup></mrow><mn>100</mn></mfrac>',
		'x\\ =\\ \\frac{A1^{2}+\\ B1^{1/2}}{100}' ],
	[ 'bracketed base with a fraction power inside mstyle',
		'<msup><mrow><mo>(</mo><mn>27</mn><mo>)</mo></mrow><mstyle displaystyle="true"><mfrac><mn>1</mn><mn>3</mn></mfrac></mstyle></msup>',
		'\\left(27\\right)^{\\frac{1}{3}}' ],
	[ 'multi-digit base needs braces', '<msup><mn>27</mn><mn>2</mn></msup>', '{27}^{2}' ],
	[ 'number with a thousands comma', '<mn>1,000</mn>', '1{,}000' ],
	[ 'functions', '<mi>sin</mi><mi>x</mi><mo>+</mo><mi>log</mi><mn>2</mn>', '\\sin x+\\log2' ],
	[ 'Greek letters', '<mi>π</mi><msup><mi>r</mi><mn>2</mn></msup>', '\\pi r^{2}' ],
	[ 'capital Greek letters', '<mi>Δ</mi><mi>H</mi><mo>+</mo><mi>&#x3A9;</mi><mo>+</mo><mi>&#x2126;</mi><mo>+</mo><mi>Γ</mi><mi>Ψ</mi>',
		'\\Delta H+\\Omega+\\Omega+\\Gamma\\Psi' ],
	[ 'multi-letter identifier keeps upright letters', '<mi>πr</mi>', '\\mathrm{\\pi r}' ],
	[ 'cube root', '<mroot><mn>8</mn><mn>3</mn></mroot>', '\\sqrt[3]{8}' ],
	[ 'square root of a sum', '<msqrt><msup><mi>b</mi><mn>2</mn></msup><mo>-</mo><mn>4</mn><mi>a</mi><mi>c</mi></msqrt>', '\\sqrt{b^{2}-4ac}' ],
	[ 'invisible operators vanish', '<mi>f</mi><mo>&#x2061;</mo><mi>x</mi><mo>&#x2062;</mo><mi>y</mi>', 'fxy' ],
	[ 'degree, percent and hash', '<mn>90</mn><mo>°</mo><mo>,</mo><mn>5</mn><mo>%</mo><mo>#</mo>', '90\\degree, 5\\%\\#' ],
	[ 'percent as saved for the phone app', '<mn>5</mn><mstyle><mo>%</mo></mstyle><mo>+</mo><mn>1</mn>', '5\\%+1' ],
	[ 'Unicode maths letters pasted from Word', '<mo>𝑥</mo><mo>+</mo><mi>𝐅</mi>', 'x+\\mathbf{F}' ],
	[ 'bold identifier', '<mi mathvariant="bold">F</mi><mo>=</mo><mi>m</mi><mi mathvariant="bold">a</mi>', '\\mathbf{F}=m\\mathbf{a}' ],
	[ 'default mfenced', '<mfenced><mn>1</mn><mn>2</mn></mfenced>', '\\left(1, 2\\right)' ],
	[ 'absolute value mfenced', '<mfenced open="|" close="|"><mi>x</mi></mfenced>', '\\left|x\\right|' ],
	[ 'square bracket mfenced', '<mfenced open="[" close="]"><mi>x</mi><mi>y</mi></mfenced>', '\\left[x,y\\right]' ],
	[ 'one-sided mfenced', '<mfenced open="" close="|"><mi>x</mi></mfenced>', '\\left.x\\right|' ],
	[ 'curly brace mfenced', '<mfenced open="{" close=""><mi>x</mi></mfenced>', '\\left\\{x\\right.' ],
	[ 'line breaks become rows',
		'<mi>x</mi><mo>=</mo><mn>1</mn><mspace linebreak="newline"/><mi>y</mi><mo>=</mo><mn>2</mn>',
		'\\begin{array}{l}x=1\\\\y=2\\end{array}' ],
	[ 'x bar', '<mover><mi>x</mi><mo>¯</mo></mover>', '\\bar{x}' ],
	[ 'line segment bar', '<mover><mrow><mi>P</mi><mi>Q</mi></mrow><mo>¯</mo></mover>', '\\overline{PQ}' ],
	[ 'vector over two letters', '<mover><mrow><mi>P</mi><mi>Q</mi></mrow><mo>→</mo></mover>', '\\overrightarrow{PQ}' ],
	[ 'vector over one letter', '<mover><mi>v</mi><mo>→</mo></mover>', '\\vec{v}' ],
	[ 'recurring decimal dot', '<mover><mn>3</mn><mo>˙</mo></mover>', '\\dot{3}' ],
	[ 'sum with limits under and over',
		'<munderover><mo>∑</mo><mrow><mi>i</mi><mo>=</mo><mn>1</mn></mrow><mi>n</mi></munderover><mi>i</mi>',
		'\\sum\\limits_{i=1}^{n}i' ],
	[ 'limit', '<munder><mi>lim</mi><mrow><mi>x</mi><mo>→</mo><mn>0</mn></mrow></munder>', '\\lim\\limits_{x\\rightarrow0}' ],
	[ 'integral with sub and sup', '<msubsup><mo>∫</mo><mn>0</mn><mn>1</mn></msubsup><mi>x</mi><mo>d</mo><mi>x</mi>', '\\int_{0}^{1}x\\mathop{d}x' ],
	[ 'text', '<mtext>₦</mtext><mn>500</mn><mtext> per day</mtext>', '\\text{₦}500\\text{ per day}' ],
	[ 'space-only text', '<mi>a</mi><mtext>&nbsp;</mtext><mi>b</mi>', 'a\\ b' ],
	[ 'semantics keeps the maths, drops the annotation',
		'<semantics><msup><mi>x</mi><mn>2</mn></msup><annotation encoding="LaTeX">x^2</annotation></semantics>', 'x^{2}' ],
	[ 'boxed', '<menclose notation="box"><mi>x</mi></menclose>', '\\boxed{x}' ],
	[ 'box as the editor saves it for the phone app', '<mi>y</mi><mo>+</mo><mrow style="border:1px solid;padding:0.1em 0.2em"><mi>x</mi></mrow>', 'y+\\boxed{x}' ],
	[ 'box as the whole formula', '<mrow style="border:1px solid;padding:0.1em 0.2em"><mi>x</mi></mrow>', '\\boxed{x}' ],
	[ 'growing round brackets as the editor saves them for the phone app',
		'<msup><mfenced open="" close=""><mrow><mstyle><mo>(</mo></mstyle><mfrac><mn>1</mn><mn>2</mn></mfrac><mstyle><mo>)</mo></mstyle></mrow></mfenced><mn>8</mn></msup>',
		'\\left(\\frac{1}{2}\\right)^{8}' ],
	[ 'isotope as the editor saves it for the phone app', '<mo>\u2062</mo><msubsup><mrow></mrow><mn>17</mn><mn>35</mn></msubsup><mi>Cl</mi>',
		'{}_{17}^{35}\\mathrm{Cl}' ],
	[ 'function name with the apply-function mark', '<mi>sin</mi><mo>\u2061</mo><mi>x</mi>', '\\sin x' ],
	[ 'cosec as WIRIS saved it', '<mi>cos</mi><mi>e</mi><msup><mi>c</mi><mn>2</mn></msup><mi>x</mi>', '\\cosec^{2}x' ],
	[ 'cosec as this editor saves it', '<mi>cos</mi><mi>ec</mi><mo>\u2061</mo><mi>x</mi><mo>+</mo><msup><mrow><mi>cos</mi><mi>ec</mi></mrow><mn>2</mn></msup><mi>x</mi>',
		'\\cosec x+\\cosec^{2}x' ],
	[ 'the cosine of an angle ECB is not cosec', '<mi>cos</mi><mi>E</mi><mi>C</mi><mi>B</mi>', '\\cos ECB' ],
	[ 'overline enclosure', '<menclose notation="top"><mi>x</mi></menclose>', '\\overline{x}' ],
	[ 'cancel', '<menclose notation="updiagonalstrike"><mi>x</mi></menclose>', '\\cancel{x}' ],
	[ 'matrix', '<mfenced><mtable><mtr><mtd><mn>1</mn></mtd><mtd><mn>2</mn></mtd></mtr><mtr><mtd><mn>3</mn></mtd><mtd><mn>4</mn></mtd></mtr></mtable></mfenced>',
		'\\left(\\begin{matrix}1&2\\\\3&4\\end{matrix}\\right)' ],
	[ 'left-aligned table', '<mtable columnalign="left"><mtr><mtd><mi>a</mi></mtd></mtr><mtr><mtd><mi>b</mi></mtd></mtr></mtable>',
		'\\begin{array}{l}a\\\\b\\end{array}' ],
	[ 'binomial-style fraction without a line', '<mfrac linethickness="0px"><mi>n</mi><mi>r</mi></mfrac>', '\\genfrac{}{}{0pt}{}{n}{r}' ],
	[ 'thick space', '<mi>a</mi><mspace width="thickmathspace"/><mi>b</mi>', 'a\\;b' ],
	[ 'one em space', '<mi>a</mi><mspace width="1em"/><mi>b</mi>', 'a\\quad b' ],
	[ 'operator words', '<mo>lim</mo><mo>sin</mo>', '\\lim\\sin' ],
	[ 'paired braces stretch, as MathML draws them', '<mo>{</mo><mi>x</mi><mo>}</mo>', '\\left\\{x\\right\\}' ],
	[ 'a bracket with no partner still grows', '<mo>{</mo><mi>x</mi>', '\\left\\{x\\right.' ],
	[ 'brackets pair up anywhere in a row', '<mi>a</mi><mo>(</mo><mi>x</mi><mo>)</mo><mo>+</mo><mo>[</mo><mi>y</mi><mo>)</mo>',
		'a\\left(x\\right)+\\left[y\\right)' ],
	[ 'keyboard brackets stay plain', '<mo stretchy="false">(</mo><mi>x</mi><mo stretchy="false">)</mo>', '(x)' ],
	[ 'a bar inside brackets is a plain bar', '<mo>(</mo><mi>A</mi><mo>|</mo><mi>B</mi><mo>)</mo>', '\\left(A\\left|B\\right.\\right)' ],
	[ 'absolute values inside brackets', '<mo>(</mo><mo>|</mo><mi>x</mi><mo>|</mo><mo>)</mo>', '\\left(\\left|x\\right|\\right)' ],
	[ 'increment sign stays as typed', '<mo>∆</mo><mi>H</mi>', '∆H' ],
	[ 'ohm sign written as an italic operator', '<mn>8</mn><mo mathvariant="italic">&#x2126;</mo>', '8\\Omega' ],
	[ 'bold d written as an operator', '<mstyle mathvariant="bold"><mo>d</mo><mi>y</mi></mstyle>', '\\mathop{\\mathbf{d}}\\mathbf{y}' ],
	[ 'bold italic pi pasted as an operator', '<mn>2</mn><mo>&#x1D745;</mo><mi>f</mi>', '2\\mathop{\\boldsymbol{\\pi}}f' ],
	[ 'a caret before a digit stays a caret', '<mi>X</mi><mo>^</mo><mn>2</mn>', 'X{\\char"5E}2' ],
	[ 'a space typed as an identifier stays a space', '<mi>&nbsp;</mi><mi>T</mi>', '\\ T' ]
];

for ( const [ name, inner, expected ] of cases ) {
	test( `importer: ${ name }`, () => {
		assert.equal( latexOf( inner ), expected );
	} );
}

test( 'importer: chemistry equation with equilibrium arrow', () => {
	const result = mathmlToLatex( math(
		'<mn>2</mn><msub><mi>SO</mi><mn>2</mn></msub><mo>&nbsp;</mo><mo>+</mo><mo>&nbsp;</mo><msub><mi mathvariant="normal">O</mi><mn>2</mn></msub><mo>&nbsp;</mo><mo>⇌</mo><mo>&nbsp;</mo><mn>2</mn><msub><mi>SO</mi><mn>3</mn></msub>',
		' class="wrs_chemistry"'
	) );

	assert.equal( result.latex, '2\\mathrm{SO}_{2}\\ +\\ \\mathrm{O}_{2}\\ \\rightleftharpoons\\ 2\\mathrm{SO}_{3}' );
	assert.equal( result.chemistry, true );
	assert.deepEqual( result.lossy, [] );
} );

test( 'importer: italic letters in a chemistry formula are marked, because bare letters save upright there', () => {
	assert.equal(
		latexOf( '<mfrac><mi>PV</mi><mi mathvariant="normal">T</mi></mfrac><mo>=</mo><mi>K</mi><mo>+</mo><mi mathvariant="italic">sin</mi><mi>x</mi>', ' class="wrs_chemistry"' ),
		'\\frac{\\mathrm{PV}}{\\mathrm{T}}=\\mathit{K}+\\mathit{sin}\\mathit{x}'
	);
} );

test( 'importer: isotope with prescripts (WIRIS leaves &nbsp; inside mprescripts)', () => {
	assert.equal(
		latexOf( '<mmultiscripts><mi mathvariant="normal">P</mi><mprescripts>&nbsp;</mprescripts><mn>15</mn><mn>31</mn></mmultiscripts>' ),
		'{}_{15}^{31}\\mathrm{P}'
	);
} );

test( 'importer: reaction condition under the arrow', () => {
	assert.equal(
		latexOf( '<mi>Starch</mi><mo>&nbsp;</mo><munder><mo>→</mo><mi>Amylase</mi></munder><mo>&nbsp;</mo><mi>Sugar</mi>' ),
		'\\mathrm{Starch}\\ \\xrightarrow[\\mathrm{Amylase}]{}\\ \\mathrm{Sugar}'
	);
} );

test( 'importer: reaction conditions under and over the arrow', () => {
	assert.equal(
		latexOf( '<munderover><mo>→</mo><mrow><mi>liq</mi><mo>&nbsp;</mo><msub><mi>NH</mi><mn>3</mn></msub></mrow><mi>Na</mi></munderover>' ),
		'\\xrightarrow[\\mathrm{liq}\\ \\mathrm{NH}_{3}]{\\mathrm{Na}}'
	);
} );

test( 'importer: keeps slanted fractions and strike-through', () => {
	const result = mathmlToLatex( math( '<mfrac bevelled="true"><mn>1</mn><mn>2</mn></mfrac><menclose notation="horizontalstrike"><mi>x</mi></menclose>' ) );

	assert.equal( result.latex, '\\nicefrac{1}{2}\\enclose{horizontalstrike}{x}' );
	assert.deepEqual( result.lossy, [] );
	assert.equal( result.chemistry, false );
} );
