// WIRIS drew each formula as an SVG picture and wrote the formula's MathML into it as a comment. About 140 saved
// fields have such pictures, pasted in from WIRIS-drawn pages; this finds the formula inside one.
const MATHML_COMMENT = /<!--MathML:\s*(<math\b[\s\S]*?<\/math>)\s*-->/i;

/**
 * The MathML inside a WIRIS formula picture, or null when the image isn't one.
 *
 * @param {unknown} src The image's src.
 * @returns {string | null}
 */
export function pictureMathml( src ) {
	if ( typeof src !== 'string' || !/^data:image\/svg\+xml[;,]/i.test( src ) ) {
		return null;
	}

	const comma = src.indexOf( ',' );
	const body = src.slice( comma + 1 );
	let svg;

	try {
		svg = /;base64$/i.test( src.slice( 0, comma ) ) ?
			new TextDecoder().decode( Uint8Array.from( atob( body ), char => char.charCodeAt( 0 ) ) ) :
			decodeURIComponent( body );
	} catch ( error ) {
		return null;
	}

	const match = MATHML_COMMENT.exec( svg );

	return match ? match[ 1 ] : null;
}
