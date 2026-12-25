// MathLive 0.111 hangs an `array` from its first row, so a bracket around one stands above its rows in the formula
// window. LaTeX and the saved formula centre it, as MathLive does every other kind of table; this makes it do the same.
// In MathLive's drawing code, the height above the line (the offset) becomes the centred one for arrays too, and the
// size it then gives the array uses that offset instead of the height of the first row.
const HANGING_OFFSET = /([\w$]+)\s*=\s*this\.environmentName\s*===\s*"array"\s*&&\s*!this\.isMultiline\s*\?\s*([\w$]+)\[0\]\.height\s*:/;
const END_OF_DRAWING = 'attachSupsub';

module.exports = function( source ) {
	const [ hanging, offset, rows ] = source.match( HANGING_OFFSET ) || [];
	const start = source.indexOf( hanging );
	const end = source.indexOf( END_OF_DRAWING, start );
	const drawing = hanging && source.slice( start + hanging.length, end ).split( `${ rows }[0].height` );

	if ( !drawing || drawing.length !== 3 ) {
		throw new Error( 'MathLive draws its arrays another way now: see whether centre-arrays-loader.cjs is still needed.' );
	}

	return `${ source.slice( 0, start ) }${ offset }=${ drawing.join( offset ) }${ source.slice( end ) }`;
};
