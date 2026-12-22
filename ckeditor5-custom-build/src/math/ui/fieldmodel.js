// What the formula window reads from MathLive's own model of the formula, for the few things its public API can't
// tell. These are MathLive 0.111 internals, pinned in package.json; without them, MathLive behaves as it would alone.

function modelOf( field ) {
	return field._mathfield && field._mathfield.model;
}

function atomBeforeCursor( field ) {
	const model = modelOf( field );

	return model && field.selectionIsCollapsed ? model.at( model.position ) : null;
}

/**
 * Whether the cursor ends the condition above an arrow (\xrightarrow) with nothing below it. MathLive keeps an empty
 * box below such an arrow, and the right arrow key would go into it instead of past the arrow.
 *
 * @param {HTMLElement} field
 * @returns {boolean}
 */
export function endsConditionOverBareArrow( field ) {
	const atom = atomBeforeCursor( field );
	const arrow = atom && atom.parent;

	return Boolean( arrow && atom.parentBranch === 'above' && atom.isLastSibling &&
		typeof arrow.command === 'string' && arrow.command.startsWith( '\\x' ) && arrow.hasEmptyBranch( 'below' ) );
}

/**
 * Whether what sits before the cursor has a superscript, such as an ion's charge.
 *
 * @param {HTMLElement} field
 * @returns {boolean}
 */
export function followsSuperscript( field ) {
	const atom = atomBeforeCursor( field );

	return Boolean( atom && typeof atom.hasEmptyBranch === 'function' && !atom.hasEmptyBranch( 'superscript' ) );
}

/**
 * Widens the column layout of the table around the cursor when it is full, as in {c|c}: MathLive adds no column
 * beyond it. The new column copies the last one, with the same line before it.
 *
 * @param {HTMLElement} field
 */
export function makeRoomForColumn( field ) {
	const model = modelOf( field );
	let cell = model && model.at( model.position );

	while ( cell && !( cell.parent && cell.parent.type === 'array' ) ) {
		cell = cell.parent;
	}

	const table = cell && cell.parent;

	if ( !table || !Array.isArray( table.colFormat ) || table.maxColumns > table.colCount ) {
		return;
	}

	const columns = table.colFormat;
	const last = columns.map( column => 'align' in column ).lastIndexOf( true );

	if ( last < 0 ) {
		return;
	}

	const before = columns[ last - 1 ];
	const added = before && 'separator' in before ? [ { separator: before.separator }, { align: columns[ last ].align } ] :
		[ { align: columns[ last ].align } ];

	table.colFormat = [ ...columns.slice( 0, last + 1 ), ...added, ...columns.slice( last + 1 ) ];
}
