import Command from '@ckeditor/ckeditor5-core/src/command';

import { MATH_MODEL_ELEMENT } from '../mathediting.js';
import { pictureMathml } from './wirispicture.js';

/**
 * Inserts a formula where the selection is, or replaces the selected formula or WIRIS formula picture.
 *
 * Its value describes the selected formula, `{ mathml, picture }`, or is null when none is selected.
 */
export default class FormulaCommand extends Command {
	refresh() {
		const model = this.editor.model;
		const selection = model.document.selection;
		const position = selection.getFirstPosition();

		this.value = selectedFormula( selection.getSelectedElement() );
		this.isEnabled = Boolean( this.value ) || Boolean( position && model.schema.checkChild( position, MATH_MODEL_ELEMENT ) );
	}

	/**
	 * @param {{ mathml: string | null }} options With no MathML the selected formula is removed.
	 */
	execute( { mathml } ) {
		const model = this.editor.model;

		model.change( writer => {
			const selected = model.document.selection.getSelectedElement();

			if ( !mathml ) {
				if ( selectedFormula( selected ) ) {
					writer.remove( selected );
				}

				return;
			}

			if ( selected && selected.is( 'element', MATH_MODEL_ELEMENT ) ) {
				writer.setAttribute( 'mathml', mathml, selected );

				return;
			}

			// A selected WIRIS picture is replaced by the formula it showed.
			model.insertObject( writer.createElement( MATH_MODEL_ELEMENT, { mathml } ), null, null, { setSelection: 'after' } );
		} );
	}
}

function selectedFormula( element ) {
	if ( !element ) {
		return null;
	}

	if ( element.is( 'element', MATH_MODEL_ELEMENT ) ) {
		return { mathml: element.getAttribute( 'mathml' ), picture: false };
	}

	const mathml = element.is( 'element', 'imageInline' ) && pictureMathml( element.getAttribute( 'src' ) );

	return mathml ? { mathml, picture: true } : null;
}
