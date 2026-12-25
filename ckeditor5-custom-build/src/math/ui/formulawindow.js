import { MathfieldElement, convertLatexToMarkup } from './mathlive.js';
import { MATH_PALETTES, CHEMISTRY_PALETTE, MATH_SHORTCUTS, CHEMISTRY_SHORTCUTS, faceLatex } from './palettes.js';
import { toFieldLatex, fromFieldLatex } from './fieldlatex.js';
import { endsConditionOverBareArrow, followsSuperscript, makeRoomForColumn } from './fieldmodel.js';
import SizeChooser from './sizechooser.js';

import '../theme/formulawindow.css';

const INSERT_OPTIONS = {
	format: 'latex',
	insertionMode: 'replaceSelection',
	selectionMode: 'placeholder',
	focus: true,
	feedback: false,
	scrollIntoView: true
};

// Without the mode, MathLive reads new LaTeX in whatever mode the field was left in, so after typing words it
// would load a whole formula as words.
const LOAD_OPTIONS = { mode: 'math', silenceNotifications: true };

// LaTeX the field can't draw but must keep. Tables in saved formulas use \hline, which MathLive doesn't know: as
// a macro it keeps it in the LaTeX, drawn as nothing, instead of marking it as a mistake.
export const FIELD_MACROS = { hline: '' };

let windowCount = 0;

/**
 * The window where a formula is built or changed. One per editor; it lives in the page body while open.
 */
export default class FormulaWindow {
	constructor() {
		this._id = `c54-formula-window-${ ++windowCount }`;
		this._element = null;
		this._session = null;
	}

	get isOpen() {
		return Boolean( this._session );
	}

	/**
	 * Opens the window.
	 *
	 * `submit` gets the LaTeX and whether the person changed anything. It returns an error message to show, or
	 * nothing to close the window.
	 *
	 * @param {{ chemistry: boolean, latex: string, editing: boolean, notice?: string,
	 *   submit: (latex: string, changed: boolean) => string | void }} options
	 * @returns {Promise<void>} Settles when the window closes.
	 */
	open( { chemistry, latex, editing, notice, submit } ) {
		if ( this._session ) {
			this.close();
		}

		const element = this._render();

		this._returnFocus = document.activeElement;
		this._session = { chemistry, submit, editedInLatexView: false };
		this._palettes = chemistry ? [ CHEMISTRY_PALETTE, ...MATH_PALETTES ] : MATH_PALETTES;

		element.querySelector( '.c54-formula-window__title' ).textContent = chemistry ? 'Chemistry formula' : 'Math formula';
		element.querySelector( '.c54-formula-window__submit' ).textContent = editing ? 'Update' : 'Insert';
		element.classList.toggle( 'c54-formula-window_chemistry', chemistry );

		this._renderTabs();
		this._showPalette( this._palettes[ 0 ].id );
		this._showLatexView( false );
		this._setMessage( notice || '', 'notice' );

		document.body.appendChild( element );
		this._configureField( chemistry );
		this._field.setValue( toFieldLatex( latex ), LOAD_OPTIONS );
		this._field.executeCommand( 'moveToMathfieldEnd' );
		// MathLive writes the LaTeX its own way; comparing with this tells whether the person changed anything.
		this._session.baseline = this._fieldLatex();
		this._latexInput.value = this._session.baseline;
		this._field.focus();

		// A toolbar's "more" menu gives the focus back to its own button as it closes, right after this. MathLive
		// takes the focus 60 ms after focus() and gives up if something else took it meanwhile, so ask again later.
		const session = this._session;

		setTimeout( () => {
			if ( this._session === session && !this._element.contains( document.activeElement ) ) {
				this._field.focus();
			}
		}, 100 );

		return new Promise( resolve => {
			this._session.resolve = resolve;
		} );
	}

	close() {
		if ( !this._session ) {
			return;
		}

		const { resolve } = this._session;

		this._session = null;
		this._sizes.close();
		this._element.remove();

		if ( this._returnFocus && this._returnFocus.isConnected && typeof this._returnFocus.focus === 'function' ) {
			this._returnFocus.focus();
		}

		resolve();
	}

	destroy() {
		this.close();
		this._element = null;
	}

	/**
	 * The formula's LaTeX as it stands, for tests and the editor.
	 *
	 * @returns {string}
	 */
	getLatex() {
		return this._session && this._session.editedInLatexView ? this._latexInput.value : this._fieldLatex();
	}

	_fieldLatex() {
		return fromFieldLatex( this._field.getValue( 'latex' ) );
	}

	_submit() {
		const latex = this.getLatex();
		const changed = latex !== this._session.baseline;
		const error = this._session.submit( latex, changed );

		if ( error ) {
			this._setMessage( error, 'error' );
		} else {
			this.close();
		}
	}

	_configureField( chemistry ) {
		const field = this._field;

		field.macros = { ...field.macros, ...FIELD_MACROS };
		field.mathVirtualKeyboardPolicy = 'manual';
		field.menuItems = [];
		// A space typed between terms is kept, as WIRIS kept it.
		field.mathModeSpace = '\\ ';
		field.letterShapeStyle = chemistry ? 'upright' : 'tex';
		field.inlineShortcuts = chemistry ? CHEMISTRY_SHORTCUTS : MATH_SHORTCUTS;
		// MathLive would leave a power after its first digit, saving x^12 as x¹2.
		field.smartSuperscript = false;
	}

	_render() {
		if ( this._element ) {
			return this._element;
		}

		const element = document.createElement( 'div' );

		element.className = 'c54-formula-window';
		element.innerHTML = `
			<div class="c54-formula-window__dialog" role="dialog" aria-modal="true" aria-labelledby="${ this._id }-title">
				<div class="c54-formula-window__header">
					<h2 class="c54-formula-window__title" id="${ this._id }-title"></h2>
					<button type="button" class="c54-formula-window__close" aria-label="Close without saving">&times;</button>
				</div>
				<div class="c54-formula-window__tabs" role="tablist" aria-label="Palettes"></div>
				<div class="c54-formula-window__palette" role="tabpanel" id="${ this._id }-palette"></div>
				<div class="c54-formula-window__field-holder"></div>
				<div class="c54-formula-window__latex" hidden>
					<label for="${ this._id }-latex">LaTeX</label>
					<textarea id="${ this._id }-latex" rows="3" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
				</div>
				<p class="c54-formula-window__message" role="status" hidden></p>
				<div class="c54-formula-window__footer">
					<button type="button" class="c54-formula-window__latex-toggle" aria-pressed="false">LaTeX</button>
					<span class="c54-formula-window__hint">Enter to save · Esc to close</span>
					<button type="button" class="c54-formula-window__cancel">Cancel</button>
					<button type="button" class="c54-formula-window__submit"></button>
				</div>
			</div>`;

		const field = new MathfieldElement();

		field.className = 'c54-formula-window__field';
		field.setAttribute( 'aria-label', 'Formula' );
		element.querySelector( '.c54-formula-window__field-holder' ).appendChild( field );

		this._sizes = new SizeChooser();
		element.querySelector( '.c54-formula-window__dialog' ).appendChild( this._sizes.element );

		this._element = element;
		this._field = field;
		this._latexInput = element.querySelector( 'textarea' );
		this._tabs = element.querySelector( '.c54-formula-window__tabs' );
		this._palette = element.querySelector( '.c54-formula-window__palette' );
		this._message = element.querySelector( '.c54-formula-window__message' );

		element.querySelector( '.c54-formula-window__close' ).addEventListener( 'click', () => this.close() );
		element.querySelector( '.c54-formula-window__cancel' ).addEventListener( 'click', () => this.close() );
		element.querySelector( '.c54-formula-window__submit' ).addEventListener( 'click', () => this._submit() );
		element.querySelector( '.c54-formula-window__latex-toggle' ).addEventListener( 'click', () => {
			this._showLatexView( this._latexHolder().hidden );
		} );

		field.addEventListener( 'input', () => {
			this._session.editedInLatexView = false;
			this._latexInput.value = this._fieldLatex();
			this._clearError();
		} );

		this._latexInput.addEventListener( 'input', () => {
			this._session.editedInLatexView = true;
			field.setValue( toFieldLatex( this._latexInput.value ), LOAD_OPTIONS );
			this._clearError();
		} );

		// Palette buttons must not take the focus away from the formula, or the insertion point would be lost.
		this._palette.addEventListener( 'mousedown', event => {
			if ( event.target.closest( '.c54-formula-window__item' ) ) {
				event.preventDefault();
			}
		} );
		this._palette.addEventListener( 'click', event => {
			const button = event.target.closest( '.c54-formula-window__item' );

			if ( button ) {
				this._usePaletteItem( this._currentPalette.items[ Number( button.dataset.index ) ], button );
			}
		} );

		this._tabs.addEventListener( 'click', event => {
			const tab = event.target.closest( '[role="tab"]' );

			if ( tab ) {
				this._showPalette( tab.dataset.palette );
			}
		} );
		this._tabs.addEventListener( 'keydown', event => this._moveBetweenTabs( event ) );

		element.addEventListener( 'keydown', event => this._onKeydown( event ), true );
		// MathLive cancels the mousedown of a press inside the field.
		element.addEventListener( 'pointerdown', event => {
			if ( !this._sizes.owns( event.target ) ) {
				this._closeSizes();
			}
		}, true );

		return element;
	}

	_onKeydown( event ) {
		const choosingSize = this._sizes.element.contains( event.target );

		if ( event.key === 'Escape' && this._sizes.isOpen ) {
			event.preventDefault();
			event.stopPropagation();
			this._closeSizes();
		} else if ( event.key === 'Escape' ) {
			// In MathLive's LaTeX-typing mode Escape belongs to the field.
			if ( event.target === this._field && this._field.mode === 'latex' ) {
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			this.close();
		} else if ( event.key === 'Enter' && !event.shiftKey && !event.altKey && !choosingSize &&
			( event.target === this._field || event.ctrlKey || event.metaKey ) ) {
			event.preventDefault();
			event.stopPropagation();
			this._submit();
		} else if ( event.key === 'Tab' ) {
			this._keepFocusInside( event, choosingSize ? this._sizes.element : this._element );
		} else if ( event.key === 'ArrowRight' && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey &&
			event.target === this._field && endsConditionOverBareArrow( this._field ) ) {
			event.preventDefault();
			event.stopPropagation();
			this._field.executeCommand( 'moveAfterParent' );
		}
	}

	_keepFocusInside( event, holder ) {
		const focusable = Array.from( holder.querySelectorAll( 'button, input, textarea, math-field' ) )
			.filter( element => !element.closest( '[hidden]' ) && element.getAttribute( 'tabindex' ) !== '-1' );
		const first = focusable[ 0 ];
		const last = focusable[ focusable.length - 1 ];
		const active = document.activeElement;

		if ( event.shiftKey && active === first ) {
			event.preventDefault();
			last.focus();
		} else if ( !event.shiftKey && active === last ) {
			event.preventDefault();
			first.focus();
		}
	}

	_usePaletteItem( paletteItem, button ) {
		const field = this._field;

		if ( paletteItem.insertSized ) {
			this._chooseSize( paletteItem, button );
			return;
		}

		if ( paletteItem.command === 'text' ) {
			field.executeCommand( [ 'switchMode', field.mode === 'text' ? 'math' : 'text' ] );
		} else if ( paletteItem.command ) {
			if ( paletteItem.command === 'addColumnAfter' || paletteItem.command === 'addColumnBefore' ) {
				makeRoomForColumn( field );
			}

			field.executeCommand( paletteItem.command );
		} else {
			field.insert( toFieldLatex( this._attached( paletteItem.insert ) ), INSERT_OPTIONS );
		}

		field.focus();
	}

	_chooseSize( paletteItem, button ) {
		if ( this._sizes.owns( button ) ) {
			this._closeSizes();
			return;
		}

		this._sizes.open( button, ( rows, columns ) => {
			this._closeSizes();
			this._field.insert( toFieldLatex( paletteItem.insertSized( rows, columns ) ), INSERT_OPTIONS );
			this._field.focus();
		} );
	}

	_closeSizes() {
		if ( this._sizes.isOpen ) {
			this._sizes.close();
			this._field.focus();
		}
	}

	// An item placed after what is before the cursor, such as a state, goes after a charge as WIRIS put it,
	// {Cu^{2+}}_{(aq)}, instead of under it.
	_attached( latex ) {
		return latex.startsWith( '#@_' ) && followsSuperscript( this._field ) ? `{#@}${ latex.slice( 2 ) }` : latex;
	}

	_renderTabs() {
		this._tabs.innerHTML = '';

		for ( const palette of this._palettes ) {
			const tab = document.createElement( 'button' );

			tab.type = 'button';
			tab.setAttribute( 'role', 'tab' );
			tab.setAttribute( 'aria-controls', `${ this._id }-palette` );
			tab.dataset.palette = palette.id;
			tab.textContent = palette.label;
			this._tabs.appendChild( tab );
		}
	}

	_showPalette( id ) {
		const palette = this._palettes.find( candidate => candidate.id === id ) || this._palettes[ 0 ];

		this._sizes.close();
		this._currentPalette = palette;

		for ( const tab of this._tabs.children ) {
			const selected = tab.dataset.palette === palette.id;

			tab.setAttribute( 'aria-selected', String( selected ) );
			tab.tabIndex = selected ? 0 : -1;
		}

		this._palette.setAttribute( 'aria-label', palette.label );
		this._palette.innerHTML = palette.items.map( ( paletteItem, index ) => `
			<button type="button" class="c54-formula-window__item" data-index="${ index }" tabindex="-1"
				title="${ escapeHtml( paletteItem.title ) }" aria-label="${ escapeHtml( paletteItem.title ) }"
				${ paletteItem.insertSized ? 'aria-haspopup="dialog" aria-expanded="false"' : '' }>
				${ drawFace( paletteItem ) }
			</button>` ).join( '' );

		fitFaces( this._palette );
	}

	_moveBetweenTabs( event ) {
		const tabs = Array.from( this._tabs.children );
		const index = tabs.indexOf( document.activeElement );
		const step = { ArrowRight: 1, ArrowLeft: -1 }[ event.key ];

		if ( index < 0 || !step ) {
			return;
		}

		event.preventDefault();

		const next = tabs[ ( index + step + tabs.length ) % tabs.length ];

		this._showPalette( next.dataset.palette );
		next.focus();
	}

	_latexHolder() {
		return this._element.querySelector( '.c54-formula-window__latex' );
	}

	_showLatexView( visible ) {
		this._latexHolder().hidden = !visible;
		this._element.querySelector( '.c54-formula-window__latex-toggle' ).setAttribute( 'aria-pressed', String( visible ) );

		if ( visible ) {
			this._latexInput.focus();
		}
	}

	_setMessage( text, kind ) {
		this._message.textContent = text;
		this._message.hidden = !text;
		this._message.dataset.kind = kind;
	}

	_clearError() {
		if ( this._message.dataset.kind === 'error' ) {
			this._setMessage( '', 'notice' );
		}
	}
}

// Shrinks a face that is wider or taller than its button, such as a 3 by 3 matrix.
function fitFaces( palette ) {
	for ( const button of palette.children ) {
		const face = button.firstElementChild;

		if ( !face ) {
			continue;
		}

		const { paddingLeft, paddingRight } = getComputedStyle( button );
		const width = button.clientWidth - parseFloat( paddingLeft ) - parseFloat( paddingRight ) - 2;
		const scale = Math.min( 1, width / face.scrollWidth, ( button.clientHeight - 4 ) / face.scrollHeight );

		if ( scale < 1 ) {
			face.style.transform = `scale(${ scale.toFixed( 3 ) })`;
		}
	}
}

const drawnFaces = new Map();

function drawFace( paletteItem ) {
	const latex = faceLatex( paletteItem );

	if ( !drawnFaces.has( latex ) ) {
		let markup;

		try {
			markup = convertLatexToMarkup( latex );
		} catch ( error ) {
			markup = escapeHtml( paletteItem.title );
		}

		drawnFaces.set( latex, markup );
	}

	return drawnFaces.get( latex );
}

function escapeHtml( text ) {
	return String( text ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' ).replace( /"/g, '&quot;' );
}
