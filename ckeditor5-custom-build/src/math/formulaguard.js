import Plugin from '@ckeditor/ckeditor5-core/src/plugin';
import Notification from '@ckeditor/ckeditor5-ui/src/notification/notification';

import { MATH_MODEL_ELEMENT } from './mathediting.js';

const READ_ONLY_LOCK = 'class54-formula-guard';
const HAS_MATH = /<math[\s>/]/i;

/**
 * Makes sure saving never deletes a formula.
 *
 * When loaded text holds a formula the editor can't open, editing is switched off with a message saying why, and
 * the editor hands back the text exactly as it was loaded, so a save keeps every formula. A paste that would lose
 * formulas is refused.
 *
 * `keptFormulas` counts the formulas that couldn't be opened (0 when all is well), for the admin to check.
 */
export default class FormulaGuard extends Plugin {
	static get pluginName() {
		return 'Class54FormulaGuard';
	}

	static get requires() {
		return [ Notification ];
	}

	init() {
		const editor = this.editor;

		this.set( 'keptFormulas', 0 );
		this._keptData = null;

		// Checked before the data goes in: the admin reads the editor's data as soon as it changes.
		const check = ( evt, [ data ] ) => this._check( data );

		this.listenTo( editor.data, 'init', check, { priority: 'high' } );
		this.listenTo( editor.data, 'set', check, { priority: 'high' } );

		this.listenTo( editor.data, 'get', ( evt, [ options ] ) => {
			if ( this._keptData !== null && ( !options || !options.rootName || options.rootName === 'main' ) ) {
				evt.return = this._keptData;
				evt.stop();
			}
		}, { priority: 'high' } );

		this.listenTo( editor.ui, 'ready', () => {
			if ( editor.plugins.has( 'ClipboardPipeline' ) ) {
				this.listenTo( editor.plugins.get( 'ClipboardPipeline' ), 'contentInsertion', ( evt, data ) => {
					this._checkPaste( evt, data );
				}, { priority: 'high' } );
			}
		} );
	}

	destroy() {
		this._message = null;

		super.destroy();
	}

	_check( data ) {
		const html = typeof data === 'string' ? data : data && data.main;

		if ( typeof html !== 'string' || !HAS_MATH.test( html ) ) {
			this._release();

			return;
		}

		const expected = countMathElements( html );
		const found = countFormulas( this.editor.model, this.editor.data.parse( html, this.editor.model.document.getRoot() ) );

		if ( found < expected ) {
			this._protect( html, expected - found );
		} else {
			this._release();
		}
	}

	_checkPaste( evt, data ) {
		const html = data.dataTransfer && data.dataTransfer.getData( 'text/html' );

		if ( !html || !HAS_MATH.test( html ) ) {
			return;
		}

		const expected = countMathElements( html );
		const found = countFormulas( this.editor.model, data.content );

		if ( found < expected ) {
			evt.stop();
			this.editor.plugins.get( Notification ).showWarning(
				`Nothing was pasted: ${ formulaCount( expected - found ) } in it couldn't be opened here and would have been lost.`,
				{ namespace: 'class54Formula' }
			);
		}
	}

	_protect( html, missing ) {
		const editor = this.editor;

		this._keptData = html;
		this.keptFormulas = missing;

		if ( !this._locked ) {
			editor.enableReadOnlyMode( READ_ONLY_LOCK );
			this._locked = true;
		}

		this._showMessage(
			`This text has ${ formulaCount( missing ) } the editor can't open, so editing is switched off to keep ` +
			`${ missing === 1 ? 'it' : 'them' } safe. Saving now keeps the text exactly as it was. ` +
			'Please tell the tech team which question this is.'
		);
	}

	_release() {
		if ( this._keptData === null ) {
			return;
		}

		this._keptData = null;
		this.keptFormulas = 0;

		if ( this._locked ) {
			this.editor.disableReadOnlyMode( READ_ONLY_LOCK );
			this._locked = false;
		}

		this._showMessage( '' );
	}

	_showMessage( text ) {
		const editorElement = this.editor.ui.view && this.editor.ui.view.element;

		if ( !editorElement ) {
			return;
		}

		if ( !this._message ) {
			this._message = document.createElement( 'div' );
			this._message.className = 'c54-formula-guard';
			this._message.setAttribute( 'role', 'alert' );

			const main = editorElement.querySelector( '.ck-editor__main' );

			editorElement.insertBefore( this._message, main && main.parentNode === editorElement ? main : null );
		}

		this._message.textContent = text;
		this._message.hidden = !text;
	}
}

function countMathElements( html ) {
	return new DOMParser().parseFromString( html, 'text/html' ).getElementsByTagName( 'math' ).length;
}

function countFormulas( model, fragment ) {
	let count = 0;

	for ( const item of model.createRangeIn( fragment ).getItems() ) {
		if ( item.is( 'element', MATH_MODEL_ELEMENT ) ) {
			count++;
		}
	}

	return count;
}

function formulaCount( count ) {
	return count === 1 ? 'a formula' : `${ count } formulas`;
}
