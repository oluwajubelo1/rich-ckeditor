import { test } from 'node:test';
import assert from 'node:assert/strict';

import { latexToMathml } from '../src/math/mathml/from-latex.js';
import { mathmlToLatex } from '../src/math/mathml/to-latex.js';
import { normaliseMathml } from '../src/math/mathml/normalise.js';
import { document, parseMath } from './support/dom.mjs';
import { tagsThePhoneSkips } from './support/phone.mjs';

const NS = 'xmlns="http://www.w3.org/1998/Math/MathML"';
const parseHtml = html => {
	const holder = document.createElement( 'div' );

	holder.innerHTML = html;

	return holder;
};
const save = ( latex, options = {} ) => latexToMathml( latex, { parseHtml, ...options } );
const wiris = ( inner, attributes = '' ) => `<math ${ NS }${ attributes }>${ inner }</math>`;

// Each saved shape is what WIRIS itself saved for the same formula.
const cases = [
	[ 'spaces typed between terms', 'x\\ =\\ 2', '<mi>x</mi><mo>&nbsp;</mo><mo>=</mo><mo>&nbsp;</mo><mn>2</mn>' ],
	[ 'fraction', '\\frac{a+b}{2}', '<mfrac><mrow><mi>a</mi><mo>+</mo><mi>b</mi></mrow><mn>2</mn></mfrac>' ],
	[ 'minus sign is a plain hyphen', 'x-y', '<mi>x</mi><mo>-</mo><mi>y</mi>' ],
	[ 'function names lose the invisible apply-function', '\\sin x+2\\cos\\theta',
		'<mi>sin</mi><mi>x</mi><mo>+</mo><mn>2</mn><mi>cos</mi><mi>θ</mi>' ],
	[ 'limit', '\\lim\\limits_{x\\rightarrow0}', '<munder><mi>lim</mi><mrow><mi>x</mi><mo>→</mo><mn>0</mn></mrow></munder>' ],
	[ 'growing brackets', '\\left(27\\right)^{\\frac{1}{3}}',
		'<msup><mrow><mo>(</mo><mn>27</mn><mo>)</mo></mrow><mfrac><mn>1</mn><mn>3</mn></mfrac></msup>' ],
	[ 'keyboard brackets do not grow', '(x)', '<mo stretchy="false">(</mo><mi>x</mi><mo stretchy="false">)</mo>' ],
	[ 'chemistry words stay whole', '2\\mathrm{SO}_{2}', '<mn>2</mn><msub><mi>SO</mi><mn>2</mn></msub>' ],
	[ 'upright single letter', '\\mathrm{O}_{2}', '<msub><mi mathvariant="normal">O</mi><mn>2</mn></msub>' ],
	[ 'isotope', '{}_{15}^{31}\\mathrm{P}', '<mmultiscripts><mi mathvariant="normal">P</mi><mprescripts/><mn>15</mn><mn>31</mn></mmultiscripts>' ],
	[ 'combinations', '{}^{n}C_{r}', '<mmultiscripts><mi>C</mi><mi>r</mi><none/><mprescripts/><none/><mi>n</mi></mmultiscripts>' ],
	[ 'reaction condition under the arrow', '\\xrightarrow[\\mathrm{heat}]{}', '<munder><mo>→</mo><mi>heat</mi></munder>' ],
	[ 'reaction conditions under and over', '\\xrightleftharpoons[\\mathrm{Fe}]{450\\degree}',
		'<munderover><mo>⇌</mo><mi>Fe</mi><mrow><mn>450</mn><mo>°</mo></mrow></munderover>' ],
	[ 'x bar', '\\bar{x}', '<mover><mi>x</mi><mo>¯</mo></mover>' ],
	[ 'line segment', '\\overline{AB}', '<mover><mrow><mi>A</mi><mi>B</mi></mrow><mo>¯</mo></mover>' ],
	[ 'hat', '\\hat{x}', '<mover><mi>x</mi><mo>^</mo></mover>' ],
	[ 'arc', '\\overgroup{AB}', '<mover><mrow><mi>A</mi><mi>B</mi></mrow><mo>⏜</mo></mover>' ],
	[ 'anything over anything', '\\overset{a}{AB}', '<mover><mrow><mi>A</mi><mi>B</mi></mrow><mi>a</mi></mover>' ],
	[ 'degree, percent and hash are operators', '90\\degree+5\\%\\#', '<mn>90</mn><mo>°</mo><mo>+</mo><mn>5</mn><mo>%</mo><mo>#</mo>' ],
	[ 'bold letters', '\\mathbf{F}=m\\boldsymbol{a}', '<mi mathvariant="bold">F</mi><mo>=</mo><mi>m</mi><mi mathvariant="bold-italic">a</mi>' ],
	[ 'text becomes the tokens WIRIS wrote for words', '\\text{Total (kg)}',
		'<mi>Total</mi><mo>&nbsp;</mo><mo stretchy="false">(</mo><mi>kg</mi><mo stretchy="false">)</mo>' ],
	[ 'line breaks', '\\begin{array}{l}x=1\\\\y=2\\end{array}',
		'<mi>x</mi><mo>=</mo><mn>1</mn><mspace linebreak="newline"/><mi>y</mi><mo>=</mo><mn>2</mn>' ],
	[ 'matrix', '\\left(\\begin{matrix}1&2\\\\3&4\\end{matrix}\\right)',
		'<mo>(</mo><mtable><mtr><mtd><mn>1</mn></mtd><mtd><mn>2</mn></mtd></mtr><mtr><mtd><mn>3</mn></mtd><mtd><mn>4</mn></mtd></mtr></mtable><mo>)</mo>' ],
	[ 'growing brackets keep their row when something follows', '\\left(x\\right)+1',
		'<mrow><mo>(</mo><mi>x</mi><mo>)</mo></mrow><mo>+</mo><mn>1</mn>' ],
	[ 'table with lines', '\\begin{array}{c|c}a&b\\\\\\hline c&d\\end{array}',
		'<mtable columnlines="solid" rowlines="solid"><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr><mtr><mtd><mi>c</mi></mtd><mtd><mi>d</mi></mtd></mtr></mtable>' ],
	[ 'slanted fraction', '\\nicefrac{1}{2}', '<mfrac bevelled="true"><mn>1</mn><mn>2</mn></mfrac>' ],
	[ 'boxed', '\\boxed{x}', '<menclose notation="box"><mi>x</mi></menclose>' ],
	[ 'struck through', '\\enclose{horizontalstrike}{x}', '<menclose notation="horizontalstrike"><mi>x</mi></menclose>' ],
	[ 'cancelled', '\\cancel{x}', '<menclose notation="updiagonalstrike"><mi>x</mi></menclose>' ],
	[ 'nested fractions lose the display style the phone app cannot draw', '\\frac{\\displaystyle\\frac{1}{2}}{3}',
		'<mfrac><mfrac><mn>1</mn><mn>2</mn></mfrac><mn>3</mn></mfrac>' ],
	[ 'differential d', '\\int x\\mathop{d}x', '<mo>∫</mo><mi>x</mi><mo>d</mo><mi>x</mi>' ],
	[ 'increment sign as typed', '∆H', '<mo>∆</mo><mi>H</mi>' ],
	[ 'colour is dropped', '\\color{red}{x}', '<mi>x</mi>' ],
	[ 'empty slots from the formula window', '\\frac{\\placeholder{}}{2}', '<mfrac><mrow></mrow><mn>2</mn></mfrac>' ]
];

for ( const [ name, latex, inner ] of cases ) {
	test( `saving: ${ name }`, () => {
		assert.equal( save( latex ), wiris( inner ) );
	} );
}

test( 'saving: only tags the phone app draws, plus the empty ones WIRIS writes too', () => {
	const extra = [ '\\text{mass (g)}', '\\displaystyle\\frac{1}{2}', '\\mathrm{SO}_{4}^{2-}', '\\sin x\\,\\cos y',
		'\\xrightarrow[\\Delta]{\\mathrm{Pt}}', 'a\\ b\\quad c', '\\sqrt[3]{x}', '\\color{blue}{y}', '\\mathbb{R}' ];

	for ( const latex of [ ...cases.map( ( [ , source ] ) => source ), ...extra ] ) {
		assert.deepEqual( tagsThePhoneSkips( save( latex ) ), [], latex );
	}
} );

test( 'saving: chemistry formulas keep the ChemType class', () => {
	assert.equal( save( '\\mathrm{H}_{2}\\mathrm{O}', { chemistry: true } ),
		wiris( '<msub><mi mathvariant="normal">H</mi><mn>2</mn></msub><mi mathvariant="normal">O</mi>', ' class="wrs_chemistry"' ) );
} );

test( 'saving: letters typed in a chemistry formula stay upright and join up, as ChemType saved them', () => {
	assert.equal( save( '2H_2SO_4+NaCl_{(aq)}\\rightarrow Na_2SO_4', { chemistry: true } ), wiris(
		'<mn>2</mn><msub><mi mathvariant="normal">H</mi><mn>2</mn></msub><msub><mi>SO</mi><mn>4</mn></msub><mo>+</mo>' +
		'<msub><mi>NaCl</mi><mrow><mo stretchy="false">(</mo><mi>aq</mi><mo stretchy="false">)</mo></mrow></msub><mo>→</mo>' +
		'<msub><mi>Na</mi><mn>2</mn></msub><msub><mi>SO</mi><mn>4</mn></msub>', ' class="wrs_chemistry"' ) );
} );

test( 'saving: a marked italic letter stays italic in a chemistry formula, and maths letters stay italic', () => {
	assert.equal( save( '\\mathit{x}+\\mathit{sin}y', { chemistry: true } ),
		wiris( '<mi>x</mi><mo>+</mo><mi mathvariant="italic">sin</mi><mi mathvariant="normal">y</mi>', ' class="wrs_chemistry"' ) );
	assert.equal( save( 'H_2O' ), wiris( '<msub><mi>H</mi><mn>2</mn></msub><mi>O</mi>' ) );
} );

test( 'saving: block formulas stay blocks', () => {
	assert.equal( save( 'x', { display: true } ), wiris( '<mi>x</mi>', ' display="block"' ) );
} );

test( 'saving: LaTeX that cannot be drawn throws instead of saving something broken', () => {
	assert.throws( () => save( '\\frac{1}{' ) );
	assert.throws( () => save( '\\href{https://example.com}{x}' ) );
	assert.throws( () => save( '\\class{other}{x}' ) );
} );

test( 'saving: only the attributes that change the drawing are written', () => {
	const saved = save( '\\left(\\frac{a}{b}\\right)\\sum\\limits_{i}^{n}\\xrightarrow{x}' );

	assert.doesNotMatch( saved, /\b(style|class|stretchy="true"|form|fence|lspace|rspace|movablelimits|separator|scriptlevel)=/ );
} );

test( 'saving: two or three primes typed in the field save as one mark', () => {
	assert.equal( save( 'f^{\\doubleprime}' ), wiris( '<msup><mi>f</mi><mo>″</mo></msup>' ) );
	assert.equal( save( 'f^{\\tripleprime}' ), wiris( '<msup><mi>f</mi><mo>‴</mo></msup>' ) );
} );

test( 'saving: an enclosure saves without the drawing options MathLive writes for it', () => {
	assert.equal( save( '\\enclose{horizontalstrike}[shadow="none",solid currentColor]{II}' ),
		wiris( '<menclose notation="horizontalstrike"><mi>I</mi><mi>I</mi></menclose>' ) );
} );

test( 'saving: text is escaped, and its single letters stay upright', () => {
	assert.equal( save( '\\text{a<b \\& c>d}' ),
		wiris( '<mi mathvariant="normal">a</mi><mo>&lt;</mo><mi mathvariant="normal">b</mi><mo>&nbsp;</mo><mo>&amp;</mo><mo>&nbsp;</mo>' +
			'<mi mathvariant="normal">c</mi><mo>&gt;</mo><mi mathvariant="normal">d</mi>' ) );
} );

const roundTrips = [
	[ 'quadratic formula', '<mi>x</mi><mo>=</mo><mfrac><mrow><mo>-</mo><mi>b</mi><mo>±</mo><msqrt><msup><mi>b</mi><mn>2</mn></msup><mo>-</mo><mn>4</mn><mi>a</mi><mi>c</mi></msqrt></mrow><mrow><mn>2</mn><mi>a</mi></mrow></mfrac>' ],
	[ 'WIRIS isotope with a space in mprescripts', '<mmultiscripts><mi mathvariant="normal">P</mi><mprescripts>&nbsp;</mprescripts><mn>15</mn><mn>31</mn></mmultiscripts>' ],
	[ 'power on the closing bracket', '<mo>(</mo><mfrac><mi>I</mi><mi>g</mi></mfrac><msup><mo>)</mo><mfrac><mn>1</mn><mn>2</mn></mfrac></msup>' ],
	[ 'nested fraction in mstyle', '<mfrac><mstyle displaystyle="true"><mfrac><mn>1</mn><mn>2</mn></mfrac></mstyle><mn>3</mn></mfrac>' ],
	[ 'mfenced', '<mfenced open="[" close="]"><mi>x</mi><mi>y</mi></mfenced>' ],
	[ 'overline as an enclosure', '<menclose notation="top"><mi>x</mi></menclose>' ],
	[ 'chemistry equation', '<mn>2</mn><msub><mi>H</mi><mn>2</mn></msub><mo>&nbsp;</mo><mo>+</mo><mo>&nbsp;</mo><msub><mi mathvariant="normal">O</mi><mn>2</mn></msub><mo>&nbsp;</mo><munder><mo>→</mo><mi>spark</mi></munder><mo>&nbsp;</mo><mn>2</mn><msub><mi mathvariant="normal">H</mi><mn>2</mn></msub><mi mathvariant="normal">O</mi>' ],
	[ 'line breaks', '<mi>x</mi><mo>=</mo><mn>1</mn><mspace linebreak="newline"/><mi>y</mi><mo>=</mo><mn>2</mn>' ],
	[ 'upright pi', '<mn>2</mn><mi mathvariant="normal">π</mi><mi>r</mi>' ],
	[ 'decimal split by WIRIS', '<mn>0</mn><mo>.</mo><mn>21</mn>' ],
	[ 'list of numbers', '<mn>1</mn><mo>,</mo><mn>2</mn>' ],
	[ 'slanted fraction', '<mfrac bevelled="true"><mn>1</mn><mn>2</mn></mfrac>' ],
	[ 'struck through', '<menclose notation="horizontalstrike"><mi>x</mi></menclose>' ],
	[ 'unpaired bracket in a subscript', '<msub><mi>PCl</mi><mrow><mn>5</mn><mo>(</mo><mi mathvariant="normal">g</mi></mrow></msub>' ],
	[ 'superscript digits pasted as text', '<mn>10</mn><mo>⁻</mo><mn>³⁴</mn>' ],
	[ 'accented letter', '<mi>Ö</mi>' ],
	[ 'combining macron', '<mi>x̄</mi>' ],
	[ 'ohm sign', '<mn>8</mn><mo mathvariant="italic">&#x2126;</mo><mo>+</mo><mn>3</mn><mo>&#x2126;</mo>' ],
	[ 'bold d of dy', '<mfrac><mstyle mathvariant="bold"><mo>d</mo><mi>y</mi></mstyle><mrow><mo>d</mo><mi>x</mi></mrow></mfrac>' ],
	[ 'ChemType equation', '<mn>2</mn><msub><mi>SO</mi><mn>2</mn></msub><mo>+</mo><msub><mi mathvariant="normal">O</mi><mn>2</mn></msub><mo>⇌</mo><mn>2</mn><msub><mi>SO</mi><mn>3</mn></msub>', ' class="wrs_chemistry"' ],
	[ 'italic letters in a chemistry formula', '<mfrac><mi>PV</mi><mi mathvariant="normal">T</mi></mfrac><mo>=</mo><mi>K</mi>', ' class="wrs_chemistry"' ],
	[ 'italic word in a chemistry formula', '<msub><mi>I</mi><mi mathvariant="italic">TOTAL</mi></msub><mo>+</mo><mi mathvariant="italic">sin</mi><mi>θ</mi>', ' class="wrs_chemistry"' ]
];

for ( const [ name, inner, attributes ] of roundTrips ) {
	test( `open and save draws the same: ${ name }`, () => {
		const original = parseMath( wiris( inner, attributes ) );
		const { latex, chemistry } = mathmlToLatex( original );
		const saved = save( latex, { chemistry } );

		assert.equal( normaliseMathml( parseMath( saved ), { canonical: true } ), normaliseMathml( original, { canonical: true } ), latex );

		const again = mathmlToLatex( parseMath( saved ) );

		assert.equal( save( again.latex, { chemistry: again.chemistry } ), saved, 'a second save changes nothing' );
	} );
}
