export const MATHML_NAMESPACE = 'http://www.w3.org/1998/Math/MathML';

// WIRIS ChemType marked chemistry formulas with this class; saved questions depend on it, so we keep using it.
export const CHEMISTRY_CLASS = 'wrs_chemistry';

const OUTER_MATH = /^\s*<math\b([^>]*)>([\s\S]*)<\/math>\s*$/i;
const ATTRIBUTE = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const NAMED_ENTITIES = { amp: '&', quot: '"', apos: '\'', lt: '<', gt: '>', nbsp: '\u00a0' };

export function decodeEntities( text ) {
	return text.replace( /&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, ( whole, code ) => {
		if ( code[ 0 ] === '#' ) {
			const point = code[ 1 ] === 'x' || code[ 1 ] === 'X' ? parseInt( code.slice( 2 ), 16 ) : parseInt( code.slice( 1 ), 10 );

			return Number.isFinite( point ) ? String.fromCodePoint( point ) : whole;
		}

		return NAMED_ENTITIES[ code.toLowerCase() ] ?? whole;
	} );
}

export function escapeAttribute( value ) {
	return String( value )
		.replace( /&/g, '&amp;' )
		.replace( /"/g, '&quot;' )
		.replace( /\u00a0/g, '&nbsp;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' );
}

export function buildMathml( attributes, inner ) {
	const serialised = Object.entries( attributes )
		.map( ( [ name, value ] ) => ` ${ name }="${ escapeAttribute( value ) }"` )
		.join( '' );

	return `<math${ serialised }>${ inner }</math>`;
}

export function splitMathml( mathml ) {
	const match = OUTER_MATH.exec( mathml || '' );

	if ( !match ) {
		return { attributes: { xmlns: MATHML_NAMESPACE }, inner: '' };
	}

	const attributes = {};

	for ( const [ , name, doubleQuoted, singleQuoted, bare ] of match[ 1 ].matchAll( ATTRIBUTE ) ) {
		attributes[ name.toLowerCase() ] = decodeEntities( doubleQuoted ?? singleQuoted ?? bare ?? '' );
	}

	return { attributes, inner: match[ 2 ] };
}

export function isChemistry( mathml ) {
	const classes = splitMathml( mathml ).attributes.class || '';

	return classes.split( /\s+/ ).includes( CHEMISTRY_CLASS );
}
