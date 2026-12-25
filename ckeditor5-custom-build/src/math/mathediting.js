import Plugin from '@ckeditor/ckeditor5-core/src/plugin';
import Widget from '@ckeditor/ckeditor5-widget/src/widget';
import { toWidget } from '@ckeditor/ckeditor5-widget/src/utils';

import { buildMathml, splitMathml, isChemistry } from './mathml/markup.js';
import { displayMathml } from './mathml/display.js';
import { repairForPhones } from './mathml/repair.js';

import './theme/display.css';
import './theme/math.css';

export const MATH_MODEL_ELEMENT = 'c54Math';

export default class MathEditing extends Plugin {
	static get pluginName() {
		return 'Class54MathEditing';
	}

	static get requires() {
		return [ Widget ];
	}

	init() {
		const editor = this.editor;

		editor.model.schema.register( MATH_MODEL_ELEMENT, {
			inheritAllFrom: '$inlineObject',
			allowAttributes: [ 'mathml' ]
		} );

		// The formula's own markup is kept as one raw string, so saving rewrites a formula nobody edited only when the
		// phone app can't show it as it is.
		editor.data.registerRawContentMatcher( { name: 'math' } );

		editor.conversion.for( 'upcast' ).elementToElement( {
			view: { name: 'math' },
			model: ( viewElement, { writer } ) => writer.createElement( MATH_MODEL_ELEMENT, {
				mathml: repairForPhones( buildMathml(
					Object.fromEntries( viewElement.getAttributes() ),
					viewElement.getCustomProperty( '$rawContent' ) || ''
				) )
			} ),
			converterPriority: 'high'
		} );

		// Listing the attribute redraws a formula when the formula window changes it.
		editor.conversion.for( 'dataDowncast' ).elementToElement( {
			model: { name: MATH_MODEL_ELEMENT, attributes: [ 'mathml' ] },
			view: ( modelElement, { writer } ) => {
				const { attributes, inner } = splitMathml( modelElement.getAttribute( 'mathml' ) );

				return writer.createRawElement( 'math', attributes, domElement => {
					domElement.innerHTML = inner;
				} );
			}
		} );

		editor.conversion.for( 'editingDowncast' ).elementToElement( {
			model: { name: MATH_MODEL_ELEMENT, attributes: [ 'mathml' ] },
			view: ( modelElement, { writer } ) => {
				const mathml = modelElement.getAttribute( 'mathml' );
				const chemistry = isChemistry( mathml );
				const wrapper = writer.createContainerElement( 'span', {
					class: chemistry ? 'c54-math c54-math_chemistry' : 'c54-math'
				} );
				// Rebuilt from MathML only, in parts Chrome draws; the saved formula stays as it is.
				const rendering = writer.createRawElement( 'span', { class: 'c54-math__rendering' }, domElement => {
					domElement.replaceChildren( displayMathml( mathml, { document: domElement.ownerDocument } ) );
				} );

				writer.insert( writer.createPositionAt( wrapper, 0 ), rendering );

				return toWidget( wrapper, writer, { label: chemistry ? 'Chemistry formula' : 'Math formula' } );
			}
		} );
	}
}
