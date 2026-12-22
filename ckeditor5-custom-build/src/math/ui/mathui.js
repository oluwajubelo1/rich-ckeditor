import Plugin from '@ckeditor/ckeditor5-core/src/plugin';
import ButtonView from '@ckeditor/ckeditor5-ui/src/button/buttonview';
import DomEventObserver from '@ckeditor/ckeditor5-engine/src/view/observer/domeventobserver';

import { MATH_MODEL_ELEMENT } from '../mathediting.js';
import { latexToMathml } from '../mathml/from-latex.js';
import { mathmlToLatex } from '../mathml/to-latex.js';
import { splitMathml } from '../mathml/markup.js';
import FormulaCommand from './formulacommand.js';
import FormulaWindow from './formulawindow.js';
import { pictureMathml } from './wirispicture.js';

import mathIcon from '../icons/math.svg';
import chemistryIcon from '../icons/chemistry.svg';

// The admin's toolbar config names the buttons mathType and chemType, as the WIRIS buttons were called.
const BUTTONS = [
	[ 'math', false ],
	[ 'mathType', false ],
	[ 'chemistry', true ],
	[ 'chemType', true ]
];

const WINDOW_OPEN = 'class54-formula-window';

class DoubleClickObserver extends DomEventObserver {
	constructor( view ) {
		super( view );

		this.domEventType = 'dblclick';
	}

	onDomEvent( domEvent ) {
		this.fire( domEvent.type, domEvent );
	}
}

/**
 * The Math and Chemistry buttons, and the formula window they open. Double-clicking a formula opens it again.
 */
export default class MathUI extends Plugin {
	static get pluginName() {
		return 'Class54MathUI';
	}

	init() {
		const editor = this.editor;

		editor.commands.add( 'formula', new FormulaCommand( editor ) );

		for ( const [ name, chemistry ] of BUTTONS ) {
			editor.ui.componentFactory.add( name, locale => this._createButton( locale, chemistry ) );
		}

		editor.editing.view.addObserver( DoubleClickObserver );

		this.listenTo( editor.editing.view.document, 'dblclick', ( evt, data ) => {
			const formula = this._formulaAt( data.domTarget );

			if ( !formula || editor.isReadOnly ) {
				return;
			}

			editor.model.change( writer => writer.setSelection( formula, 'on' ) );
			data.preventDefault();
			evt.stop();
			this.open();
		} );
	}

	/**
	 * Opens the formula window for the selected formula, or for a new one.
	 *
	 * @param {{ chemistry?: boolean }} [options] The kind of new formula; a selected formula keeps its own kind.
	 * @returns {Promise<void>} Settles when the window closes.
	 */
	open( { chemistry = false } = {} ) {
		const editor = this.editor;
		const command = editor.commands.get( 'formula' );

		if ( !command.isEnabled ) {
			return Promise.resolve();
		}

		const current = command.value;
		const start = current ? readFormula( current.mathml ) : { latex: '', chemistry, display: false, lossy: [] };

		if ( !this.formulaWindow ) {
			this.formulaWindow = new FormulaWindow();
		}

		// Nothing behind the window may change while it is open: a key pressed before the window has the focus
		// would otherwise reach the text, and Enter would replace the selected formula.
		editor.enableReadOnlyMode( WINDOW_OPEN );

		return this.formulaWindow.open( {
			chemistry: start.chemistry,
			latex: start.latex,
			editing: Boolean( current ),
			notice: start.lossy.length ?
				`Some parts of this formula (${ start.lossy.join( ', ' ) }) can't be shown here exactly. ` +
				'Leave it unchanged to keep it as it is; saving a change writes those parts in a simpler form.' : '',
			submit: ( latex, changed ) => {
				// An unchanged formula, or WIRIS picture, stays exactly as it was saved.
				if ( current && !changed ) {
					return;
				}

				let mathml = null;

				if ( latex.trim() ) {
					try {
						mathml = latexToMathml( latex, { chemistry: start.chemistry, display: start.display } );
					} catch ( error ) {
						return `This formula can't be saved yet: ${ String( error.message || error ).replace( /^\w+ parse error: /, '' ) }`;
					}
				}

				editor.disableReadOnlyMode( WINDOW_OPEN );
				editor.execute( 'formula', { mathml } );
			}
		} ).then( () => {
			editor.disableReadOnlyMode( WINDOW_OPEN );
			editor.editing.view.focus();
		} );
	}

	destroy() {
		super.destroy();

		if ( this.formulaWindow ) {
			this.formulaWindow.destroy();
		}
	}

	_createButton( locale, chemistry ) {
		const command = this.editor.commands.get( 'formula' );
		const button = new ButtonView( locale );

		button.set( {
			label: chemistry ? 'Chemistry formula' : 'Math formula',
			icon: chemistry ? chemistryIcon : mathIcon,
			tooltip: true
		} );
		button.bind( 'isEnabled' ).to( command, 'isEnabled' );
		this.listenTo( button, 'execute', () => this.open( { chemistry } ) );

		return button;
	}

	_formulaAt( domTarget ) {
		const domWidget = domTarget && typeof domTarget.closest === 'function' && domTarget.closest( '.c54-math, .image-inline' );
		const viewElement = domWidget && this.editor.editing.view.domConverter.mapDomToView( domWidget );
		const modelElement = viewElement && this.editor.editing.mapper.toModelElement( viewElement );

		if ( !modelElement ) {
			return null;
		}

		return modelElement.is( 'element', MATH_MODEL_ELEMENT ) || pictureMathml( modelElement.getAttribute( 'src' ) ) ? modelElement : null;
	}
}

// A DOMParser document runs no scripts and loads nothing, whatever the saved MathML holds.
function readFormula( mathml ) {
	const math = new DOMParser().parseFromString( mathml, 'text/html' ).querySelector( 'math' );

	if ( !math ) {
		return { latex: '', chemistry: false, lossy: [], display: false };
	}

	const { latex, chemistry, lossy } = mathmlToLatex( math );

	return { latex, chemistry, lossy, display: splitMathml( mathml ).attributes.display === 'block' };
}
