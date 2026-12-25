import { test } from 'node:test';
import assert from 'node:assert/strict';

import { latexToMathml } from '../src/math/mathml/from-latex.js';
import { mathmlToLatex } from '../src/math/mathml/to-latex.js';
import { normaliseMathml } from '../src/math/mathml/normalise.js';
import { document, parseMath } from './support/dom.mjs';
import temml from 'temml';

import { partsMissing, phoneLatex, tagsThePhoneSkips } from './support/phone.mjs';

const NS = 'xmlns="http://www.w3.org/1998/Math/MathML"';
const parseHtml = html => {
	const holder = document.createElement( 'div' );

	holder.innerHTML = html;

	return holder;
};
const save = ( latex, options = {} ) => latexToMathml( latex, { parseHtml, ...options } );
const wiris = ( inner, attributes = '' ) => `<math ${ NS }${ attributes }>${ inner }</math>`;
const letters = word => Array.from( word, letter => `<mi>${ letter }</mi>` ).join( '' );
const round = inner => `<mfenced open="" close=""><mrow><mstyle><mo>(</mo></mstyle>${ inner }<mstyle><mo>)</mo></mstyle></mrow></mfenced>`;

// Each saved shape is what WIRIS itself saved for the same formula, except the few written for the phone app
// (forPhones in normalise.js): growing round brackets, isotopes, lines, boxes, the mark after a function name, the marks
// around a blank between words, and % $ & _ full width.
const cases = [
	[ 'spaces typed between terms', 'x\\ =\\ 2', '<mi>x</mi><mo>&nbsp;</mo><mo>=</mo><mo>&nbsp;</mo><mn>2</mn>' ],
	[ 'fraction', '\\frac{a+b}{2}', '<mfrac><mrow><mi>a</mi><mo>+</mo><mi>b</mi></mrow><mn>2</mn></mfrac>' ],
	[ 'minus sign is a plain hyphen', 'x-y', '<mi>x</mi><mo>-</mo><mi>y</mi>' ],
	[ 'function names keep the invisible apply-function, so the phone does not read sin x as \\sinx', '\\sin x+2\\cos\\theta',
		'<mi>sin</mi><mo>\u2061</mo><mi>x</mi><mo>+</mo><mn>2</mn><mi>cos</mi><mo>\u2061</mo><mi>θ</mi>' ],
	[ 'a function name inside a word goes back to letters', 'Dis\\tan ce+cons\\tan t', `${ letters( 'Distance' ) }<mo>+</mo>${ letters( 'constant' ) }` ],
	[ 'cosec, in two parts the phone reads as its own \\cosec', '\\cosec x+\\cosec^{2}x', '<mi>cos</mi><mi>ec</mi><mo>\u2061</mo><mi>x</mi><mo>+</mo>' +
		'<msup><mrow><mi>cos</mi><mi>ec</mi></mrow><mn>2</mn></msup><mi>x</mi>' ],
	[ 'cost beside a word it is saved with', 'Total\\ \\cos t', `${ letters( 'Total' ) }<mo>\u2062&nbsp;\u2062</mo>${ letters( 'cost' ) }` ],
	[ 'a function of a letter stays a function', 'u\\sin a+x\\ \\cos t+\\log ar',
		'<mi>u</mi><mi>sin</mi><mo>\u2061</mo><mi>a</mi><mo>+</mo><mi>x</mi><mo>&nbsp;</mo><mi>cos</mi><mo>\u2061</mo><mi>t</mi>' +
		'<mo>+</mo><mi>log</mi><mo>\u2061</mo><mi>a</mi><mi>r</mi>' ],
	[ 'an angle after a function stays an angle', '\\sin CED=\\tan KS', `<mi>sin</mi><mo>\u2061</mo>${ letters( 'CED' ) }<mo>=</mo><mi>tan</mi><mo>\u2061</mo>${ letters( 'KS' ) }` ],
	[ 'a blank the phone would lose, between words and before a unit', 'of\\ load=5\\ \\ cm',
		`${ letters( 'of' ) }<mo>\u2062&nbsp;\u2062</mo>${ letters( 'load' ) }<mo>=</mo><mn>5</mn><mo>\u2062&nbsp;\u2062</mo><mo>&nbsp;</mo>${ letters( 'cm' ) }` ],
	[ 'limit', '\\lim\\limits_{x\\rightarrow0}', '<munder><mi>lim</mi><mrow><mi>x</mi><mo>→</mo><mn>0</mn></mrow></munder>' ],
	[ 'growing brackets', '\\left(27\\right)^{\\frac{1}{3}}',
		`<msup>${ round( '<mn>27</mn>' ) }<mfrac><mn>1</mn><mn>3</mn></mfrac></msup>` ],
	[ 'keyboard brackets do not grow', '(x)', '<mo stretchy="false">(</mo><mi>x</mi><mo stretchy="false">)</mo>' ],
	[ 'chemistry words stay whole', '2\\mathrm{SO}_{2}', '<mn>2</mn><msub><mi>SO</mi><mn>2</mn></msub>' ],
	[ 'upright single letter', '\\mathrm{O}_{2}', '<msub><mi mathvariant="normal">O</mi><mn>2</mn></msub>' ],
	[ 'isotope with two-digit numbers', '{}_{15}^{31}\\mathrm{P}',
		'<mo>\u2062</mo><msubsup><mrow></mrow><mn>15</mn><mn>31</mn></msubsup><mi mathvariant="normal">P</mi>' ],
	[ 'isotope with one-digit numbers', '{}_{2}^{4}\\mathrm{He}', '<mmultiscripts><mi>He</mi><mprescripts/><mn>2</mn><mn>4</mn></mmultiscripts>' ],
	[ 'combinations', '{}^{n}C_{r}', '<mmultiscripts><mi>C</mi><mi>r</mi><none/><mprescripts/><none/><mi>n</mi></mmultiscripts>' ],
	[ 'reaction condition under the arrow', '\\xrightarrow[\\mathrm{heat}]{}', '<munder><mo>→</mo><mi>heat</mi></munder>' ],
	[ 'reaction conditions under and over', '\\xrightleftharpoons[\\mathrm{Fe}]{450\\degree}',
		'<munderover><mo>⇌</mo><mi>Fe</mi><mrow><mn>450</mn><mo>°</mo></mrow></munderover>' ],
	[ 'x bar', '\\bar{x}', '<mover><mi>x</mi><mo>¯</mo></mover>' ],
	[ 'line segment', '\\overline{AB}', '<mover><mrow><mi>A</mi><mi>B</mi></mrow><mo>¯</mo></mover>' ],
	[ 'hat, with the circumflex the phone can read', '\\hat{x}', '<mover><mi>x</mi><mo>\u02c6</mo></mover>' ],
	[ 'tilde, with the small tilde the phone draws (~ is a space in its LaTeX)', '\\tilde{x}', '<mover><mi>x</mi><mo>\u02dc</mo></mover>' ],
	[ 'line under, with the macron the phone can read', '\\underline{x}', '<munder><mi>x</mi><mo>\u00af</mo></munder>' ],
	[ 'arc', '\\overgroup{AB}', '<mover><mrow><mi>A</mi><mi>B</mi></mrow><mo>⏜</mo></mover>' ],
	[ 'anything over anything', '\\overset{a}{AB}', '<mover><mrow><mi>A</mi><mi>B</mi></mrow><mi>a</mi></mover>' ],
	[ 'degree, percent and hash are operators', '90\\degree+5\\%\\#', '<mn>90</mn><mo>°</mo><mo>+</mo><mn>5</mn><mi>％</mi><mo>#</mo>' ],
	[ 'percent, full width for the phone (in its LaTeX % hides the rest)', '\\frac{40\\%}{20\\%}=2',
		'<mfrac><mrow><mn>40</mn><mi>％</mi></mrow><mrow><mn>20</mn><mi>％</mi></mrow></mfrac><mo>=</mo><mn>2</mn>' ],
	[ 'dollar, ampersand and a blank to fill in, full width for the phone', '\\$1=₦A\\&\\_\\_',
		'<mi>＄</mi><mn>1</mn><mo>=</mo><mo>₦</mo><mi>A</mi><mi>＆</mi><mi>＿</mi><mi>＿</mi>' ],
	[ 'bold letters', '\\mathbf{F}=m\\boldsymbol{a}', '<mi mathvariant="bold">F</mi><mo>=</mo><mi>m</mi><mi mathvariant="bold-italic">a</mi>' ],
	[ 'text becomes the tokens WIRIS wrote for words', '\\text{Total (kg)}',
		'<mi>Total</mi><mo>\u2062&nbsp;\u2062</mo><mo stretchy="false">(</mo><mi>kg</mi><mo stretchy="false">)</mo>' ],
	[ 'line breaks', '\\begin{array}{l}x=1\\\\y=2\\end{array}',
		'<mtable columnalign="left"><mtr><mtd><mi>x</mi><mo>=</mo><mn>1</mn></mtd></mtr><mtr><mtd><mi>y</mi><mo>=</mo><mn>2</mn></mtd></mtr></mtable>' ],
	[ 'empty lines at either end are dropped', '\\begin{array}{l}\\\\x=1\\\\\\end{array}', '<mi>x</mi><mo>=</mo><mn>1</mn>' ],
	[ 'cases', 'f(x)=\\left\\{\\begin{array}{l}x,\\ x>0\\\\-x,\\ x\\le0\\end{array}\\right.',
		'<mi>f</mi><mo stretchy="false">(</mo><mi>x</mi><mo stretchy="false">)</mo><mo>=</mo><mo>{</mo><mtable columnalign="left">' +
		'<mtr><mtd><mi>x</mi><mo>,</mo><mo>&nbsp;</mo><mi>x</mi><mo>&gt;</mo><mn>0</mn></mtd></mtr>' +
		'<mtr><mtd><mo>-</mo><mi>x</mi><mo>,</mo><mo>&nbsp;</mo><mi>x</mi><mo>≤</mo><mn>0</mn></mtd></mtr></mtable>' ],
	[ 'matrix', '\\left(\\begin{matrix}1&2\\\\3&4\\end{matrix}\\right)',
		round( '<mtable><mtr><mtd><mn>1</mn></mtd><mtd><mn>2</mn></mtd></mtr><mtr><mtd><mn>3</mn></mtd><mtd><mn>4</mn></mtd></mtr></mtable>' ) ],
	[ 'determinant bars stay bars', '\\left|\\begin{matrix}1&2\\\\3&4\\end{matrix}\\right|',
		'<mo>|</mo><mtable><mtr><mtd><mn>1</mn></mtd><mtd><mn>2</mn></mtd></mtr><mtr><mtd><mn>3</mn></mtd><mtd><mn>4</mn></mtd></mtr></mtable><mo>|</mo>' ],
	[ 'growing brackets keep their row when something follows', '\\left(x\\right)+1',
		`${ round( '<mi>x</mi>' ) }<mo>+</mo><mn>1</mn>` ],
	[ 'table with lines', '\\begin{array}{c|c}a&b\\\\\\hline c&d\\end{array}',
		'<mtable columnlines="solid" rowlines="solid"><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr><mtr><mtd><mi>c</mi></mtd><mtd><mi>d</mi></mtd></mtr></mtable>' ],
	[ 'slanted fraction', '\\nicefrac{1}{2}', '<mfrac bevelled="true"><mn>1</mn><mn>2</mn></mfrac>' ],
	[ 'boxed', '\\boxed{x}', '<mrow style="border:1px solid;padding:0.1em 0.2em"><mi>x</mi></mrow>' ],
	[ 'boxed inside a formula', 'y+\\boxed{x=4}', '<mi>y</mi><mo>+</mo><mrow style="border:1px solid;padding:0.1em 0.2em"><mi>x</mi><mo>=</mo><mn>4</mn></mrow>' ],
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

test( 'saving: letters in a chemistry subscript, power or fraction stay in their own part', () => {
	const chemistry = latex => save( latex, { chemistry: true } );
	const upright = letter => `<mi mathvariant="normal">${ letter }</mi>`;

	assert.equal( chemistry( 'K_{c}' ), wiris( `<msub>${ upright( 'K' ) }${ upright( 'c' ) }</msub>`, ' class="wrs_chemistry"' ) );
	assert.equal( chemistry( 'E^{o}' ), wiris( `<msup>${ upright( 'E' ) }${ upright( 'o' ) }</msup>`, ' class="wrs_chemistry"' ) );
	assert.equal( chemistry( '\\frac{P}{T}' ), wiris( `<mfrac>${ upright( 'P' ) }${ upright( 'T' ) }</mfrac>`, ' class="wrs_chemistry"' ) );
	assert.equal( chemistry( 'pK_{a}' ), wiris( `<msub><mi>pK</mi>${ upright( 'a' ) }</msub>`, ' class="wrs_chemistry"' ) );

	for ( const latex of [ 'C_{n}H_{2n+2}', '\\Delta H^{o}', 'K_{sp}', '{}_{x}^{x}X', 'x_{x}^{x}', '\\sqrt[n]{x}' ] ) {
		assert.deepEqual( partsMissing( chemistry( latex ) ), [], latex );
	}
} );

test( 'saving: a marked italic letter stays italic in a chemistry formula, and maths letters stay italic', () => {
	assert.equal( save( '\\mathit{x}+\\mathit{sin}y', { chemistry: true } ),
		wiris( '<mi>x</mi><mo>+</mo><mi mathvariant="italic">sin</mi><mo>\u2061</mo><mi mathvariant="normal">y</mi>', ' class="wrs_chemistry"' ) );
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
		wiris( '<mi mathvariant="normal">a</mi><mo>&lt;</mo><mi mathvariant="normal">b</mi><mo>\u2062&nbsp;\u2062</mo><mi>＆</mi><mo>\u2062&nbsp;\u2062</mo>' +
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
	[ 'italic word in a chemistry formula', '<msub><mi>I</mi><mi mathvariant="italic">TOTAL</mi></msub><mo>+</mo><mi mathvariant="italic">sin</mi><mi>θ</mi>', ' class="wrs_chemistry"' ],
	[ 'WIRIS matrix in round brackets', '<mfenced><mtable><mtr><mtd><mn>1</mn></mtd><mtd><mn>2</mn></mtd></mtr><mtr><mtd><mn>3</mn></mtd><mtd><mn>4</mn></mtd></mtr></mtable></mfenced>' ],
	[ 'WIRIS determinant', '<mfenced open="|" close="|"><mtable><mtr><mtd><mn>1</mn></mtd><mtd><mn>2</mn></mtd></mtr><mtr><mtd><mn>3</mn></mtd><mtd><mn>4</mn></mtd></mtr></mtable></mfenced>' ],
	[ 'WIRIS cases', '<mi>f</mi><mo>=</mo><mfenced open="{" close=""><mtable columnalign="left"><mtr><mtd><mi>x</mi></mtd></mtr><mtr><mtd><mo>-</mo><mi>x</mi></mtd></mtr></mtable></mfenced>' ],
	[ 'power on growing brackets', '<msup><mfenced><mfrac><mn>1</mn><mn>2</mn></mfrac></mfenced><mn>8</mn></msup>' ],
	[ 'boxed answer', '<menclose notation="box"><mi>x</mi><mo>=</mo><mn>4</mn></menclose>' ],
	[ 'sine with the apply-function mark', '<mi>sin</mi><mo>\u2061</mo><mi>x</mi>' ],
	[ 'isotope after a subscript', '<msub><mi mathvariant="normal">H</mi><mn>2</mn></msub><mmultiscripts><mi>Cl</mi><mprescripts/><mn>17</mn><mn>35</mn></mmultiscripts>', ' class="wrs_chemistry"' ],
	[ 'WIRIS line break at the end', '<mi>x</mi><mo>=</mo><mn>1</mn><mspace linebreak="newline"/><mi>y</mi><mspace linebreak="newline"/>' ],
	[ 'WIRIS line under', '<munder><mi>x</mi><mo>_</mo></munder>' ],
	[ 'WIRIS hat', '<mover><mi>x</mi><mo>^</mo></mover>' ],
	[ 'WIRIS tilde', '<mover><mi>x</mi><mo>~</mo></mover>' ],
	[ 'WIRIS word with a function name inside', `${ letters( 'Dis' ) }<mi>tan</mi>${ letters( 'ce' ) }<mo>&nbsp;</mo>${ letters( 'moved' ) }` ],
	[ 'WIRIS cosec as one word', '<mi>cosec</mi><mi>x</mi><mo>+</mo><msup><mi>cosec</mi><mn>2</mn></msup><mi>x</mi>' ],
	[ 'cosec saved by this editor', '<mi>cos</mi><mi>ec</mi><mo>\u2061</mo><mi>x</mi><mo>+</mo><msup><mrow><mi>cos</mi><mi>ec</mi></mrow><mn>2</mn></msup><mi>x</mi>' ],
	[ 'WIRIS cost beside a word', `<mi>cos</mi><mi>t</mi><mo>&nbsp;</mo>${ letters( 'of' ) }<mo>&nbsp;</mo>${ letters( 'asset' ) }` ],
	[ 'a word saved by this editor', `${ letters( 'of' ) }<mo>\u2062&nbsp;\u2062</mo>${ letters( 'load' ) }` ],
	[ 'signs saved by this editor', '<mi>＄</mi><mn>1</mn><mo>+</mo><mn>5</mn><mi>％</mi><mi>＆</mi><mi>＿</mi>' ],
	[ 'percent as this editor saved it at first', '<mn>40</mn><mstyle><mo>%</mo></mstyle><mo>=</mo><mn>2</mn>' ],
	[ 'WIRIS percent in a fraction', '<mfrac><mrow><mn>40</mn><mo>%</mo></mrow><mrow><mn>20</mn><mo>%</mo></mrow></mfrac><mo>=</mo><mn>2</mn>' ],
	[ 'WIRIS percent in words', '<mo>=</mo><mfrac><mtext>%&nbsp;Change&nbsp;in&nbsp;Price</mtext><mn>2</mn></mfrac>' ],
	[ 'equilibrium constant in a chemistry formula', '<msub><mi mathvariant="normal">K</mi><mi mathvariant="normal">c</mi></msub>', ' class="wrs_chemistry"' ],
	[ 'isotope with a charge', '<mmultiscripts><mi mathvariant="normal">U</mi><none/><mrow><mn>2</mn><mo>+</mo></mrow><mprescripts/><mn>92</mn><mn>238</mn></mmultiscripts>', ' class="wrs_chemistry"' ]
];

// If the phone's LaTeX doesn't parse, the app falls back on a converter that loses some shapes (see phoneLatex).
const phoneReads = ( mathml, name = '' ) => assert.doesNotThrow( () => temml.renderToString( phoneLatex( mathml ), { throwOnError: true } ),
	`${ name }\n${ mathml }\n${ phoneLatex( mathml ) }` );

// A # is left as it is: the app's fallback draws it.
const PHONE_CANNOT_READ = new Set( [ 'degree, percent and hash are operators' ] );

test( 'saving: the phone app can read every saved formula', () => {
	for ( const [ name, latex ] of cases.filter( ( [ name ] ) => !PHONE_CANNOT_READ.has( name ) ) ) {
		phoneReads( save( latex ), name );
		assert.deepEqual( partsMissing( save( latex ) ), [], name );
	}

	for ( const [ , inner, attributes ] of roundTrips ) {
		const { latex, chemistry } = mathmlToLatex( parseMath( wiris( inner, attributes ) ) );

		phoneReads( save( latex, { chemistry } ) );
	}
} );

test( 'saving: what the phone app draws', () => {
	const phone = latex => phoneLatex( save( latex ) );

	assert.equal( phone( '\\left(\\frac{1}{2}\\right)^{8}' ), '\\left(\\frac{1}{2}\\right)^{8}', 'round brackets grow' );
	assert.equal( phone( '\\sin x' ), '\\sin\u2061x' );
	assert.equal( phone( '{}_{17}^{35}\\mathrm{Cl}' ), '\u2062_{17}^{35}Cl', 'both digits low, both high' );
	assert.equal( phone( '\\begin{array}{l}x=1\\\\y=2\\end{array}' ), '\\begin{matrix}x=1 &  \\\\y=2 & \\end{matrix}', 'two lines' );
	assert.equal( phone( '\\boxed{x=4}' ), 'x=4', 'the answer shows, without the box' );
	assert.equal( phone( '\\hat{x}+\\underline{y}' ), 'x^{\u02c6}+y_{\u00af}' );
	assert.equal( phone( '\\frac{40\\%}{20\\%}=2' ), '\\frac{40％}{20％}=2' );
	assert.equal( phone( '\\$1=₦1{,}500' ), '＄1=₦1,500' );
	assert.equal( phone( 'Dis\\tan ce\\ moved\\ by\\ load' ), 'Distance\u2062\u00a0\u2062moved\u2062\u00a0\u2062by\u2062\u00a0\u2062load', 'words stay whole and apart' );
	assert.equal( phone( 'x\\ =\\ 2,\\ y\\ =\\ \\sin\\ x' ), 'x=2,y=\\sin\u2061x', 'no blanks where the phone leaves space itself' );
	assert.equal( phone( '\\arcsin\\ x' ), 'arcsin\u2061\u2062\u00a0\u2062x', 'a blank after a name the phone does not know' );
	assert.equal( phone( '\\cosec\\ x+\\cosec^{2}\\ x' ), '\\cosec\u2061x+\\cosec^{2}x' );
} );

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
