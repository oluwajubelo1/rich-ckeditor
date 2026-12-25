const GRID_SIZE = 6;
// MathLive holds ten columns in a matrix and moves what comes after them to new rows.
const LARGEST = 10;
const FIRST_SIZE = 2;
const GAP = 4;

/**
 * Where the rows and columns of a matrix are picked, as in WIRIS: point at the grid and click, or type the numbers.
 */
export default class SizeChooser {
	constructor() {
		this._button = null;
		this._pick = null;
		this._place = this._place.bind( this );
		this.element = this._render();
	}

	get isOpen() {
		return Boolean( this._button );
	}

	/**
	 * Whether a click there belongs to the chooser: on it, or on the button it was opened with.
	 *
	 * @param {Node} target
	 * @returns {boolean}
	 */
	owns( target ) {
		return this.element.contains( target ) || Boolean( this._button && this._button.contains( target ) );
	}

	/**
	 * @param {HTMLElement} button The palette button to open under.
	 * @param {(rows: number, columns: number) => void} pick
	 */
	open( button, pick ) {
		this.close();
		this._button = button;
		this._pick = pick;

		button.setAttribute( 'aria-expanded', 'true' );
		this.element.hidden = false;
		this._place();
		// The window's box may scroll or move under the chooser, which is placed on the screen so the box can't cut it off.
		window.addEventListener( 'resize', this._place );
		window.addEventListener( 'scroll', this._place, true );

		this._rows.focus();
		this._show( FIRST_SIZE, FIRST_SIZE );
	}

	close() {
		if ( !this._button ) {
			return;
		}

		window.removeEventListener( 'resize', this._place );
		window.removeEventListener( 'scroll', this._place, true );
		this._button.setAttribute( 'aria-expanded', 'false' );

		// MathLive takes the focus back a moment after it is asked to, unless the focus moves meanwhile, as it does when
		// the number box holding it is hidden.
		if ( this.element.contains( document.activeElement ) ) {
			document.activeElement.blur();
		}

		this.element.hidden = true;
		this._button = null;
		this._pick = null;
	}

	_render() {
		const element = document.createElement( 'div' );
		const cells = Array.from( { length: GRID_SIZE * GRID_SIZE }, ( _, index ) => {
			const rows = Math.floor( index / GRID_SIZE ) + 1;
			const columns = index % GRID_SIZE + 1;

			return `<button type="button" class="c54-formula-window__size-cell" tabindex="-1" data-rows="${ rows }"
				data-columns="${ columns }" aria-label="${ rows } by ${ columns }"></button>`;
		} );

		element.className = 'c54-formula-window__sizes';
		element.hidden = true;
		element.setAttribute( 'role', 'dialog' );
		element.setAttribute( 'aria-label', 'Rows and columns' );
		element.innerHTML = `
			<div class="c54-formula-window__size-grid" style="grid-template-columns: repeat(${ GRID_SIZE }, 1fr)">${ cells.join( '' ) }</div>
			<form class="c54-formula-window__size-numbers">
				<label>Rows <input type="number" name="rows" min="1" max="${ LARGEST }" required></label>
				<label>Columns <input type="number" name="columns" min="1" max="${ LARGEST }" required></label>
				<button type="submit" class="c54-formula-window__size-add">Add</button>
			</form>`;

		this._grid = element.querySelector( '.c54-formula-window__size-grid' );
		this._rows = element.querySelector( '[name="rows"]' );
		this._columns = element.querySelector( '[name="columns"]' );

		this._grid.addEventListener( 'mouseover', event => {
			const cell = event.target.closest( '.c54-formula-window__size-cell' );

			if ( cell ) {
				this._show( Number( cell.dataset.rows ), Number( cell.dataset.columns ) );
			}
		} );
		this._grid.addEventListener( 'click', event => {
			const cell = event.target.closest( '.c54-formula-window__size-cell' );

			if ( cell ) {
				this._pick( Number( cell.dataset.rows ), Number( cell.dataset.columns ) );
			}
		} );
		element.addEventListener( 'input', () => this._markCells() );
		element.addEventListener( 'submit', event => {
			event.preventDefault();
			this._pick( Number( this._rows.value ), Number( this._columns.value ) );
		} );

		return element;
	}

	_show( rows, columns ) {
		this._rows.value = String( rows );
		this._columns.value = String( columns );
		this._markCells();

		// What is typed next replaces the number the cursor is in.
		if ( document.activeElement === this._rows || document.activeElement === this._columns ) {
			document.activeElement.select();
		}
	}

	_markCells() {
		const rows = Number( this._rows.value );
		const columns = Number( this._columns.value );

		for ( const cell of this._grid.children ) {
			cell.classList.toggle( 'c54-formula-window__size-cell_picked',
				Number( cell.dataset.rows ) <= rows && Number( cell.dataset.columns ) <= columns );
		}
	}

	_place() {
		const button = this._button.getBoundingClientRect();
		const { offsetWidth: width, offsetHeight: height } = this.element;
		const below = button.bottom + GAP;
		const top = below + height + GAP <= window.innerHeight ? below : Math.max( GAP, button.top - GAP - height );
		const left = Math.max( GAP, Math.min( button.left, window.innerWidth - width - GAP ) );

		this.element.style.top = `${ top }px`;
		this.element.style.left = `${ left }px`;
	}
}
