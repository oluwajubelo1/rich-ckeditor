// The tags the phone app's formula renderer draws. It skips any other tag together with everything inside it.
export const PHONE_TAGS = [
	'math', 'mrow', 'mtr', 'msup', 'msub', 'munder', 'mover', 'msubsup', 'munderover', 'mfrac', 'mlongdiv', 'msqrt',
	'mroot', 'mfenced', 'mi', 'mn', 'mo', 'mtable', 'mtd', 'mmultiscripts', 'mprescripts'
];

// WIRIS saves these three as well, so the phone shows them exactly as it shows WIRIS formulas today: mspace and none
// hold nothing, and the phone has no tag that draws a box or a strike.
export const SAME_AS_WIRIS = [ 'mspace', 'none', 'menclose' ];

/**
 * The tags in saved MathML that the phone app would skip.
 *
 * @param {string} mathml
 * @returns {string[]}
 */
export function tagsThePhoneSkips( mathml ) {
	return ( mathml.match( /(?<=<)[a-z]+/g ) || [] ).filter( tag => !PHONE_TAGS.includes( tag ) && !SAME_AS_WIRIS.includes( tag ) );
}
