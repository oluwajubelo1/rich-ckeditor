import Plugin from '@ckeditor/ckeditor5-core/src/plugin';
import { isParagraphable, wrapInParagraph } from '@ckeditor/ckeditor5-engine/src/model/utils/autoparagraphing';

const INLINE = new Set( [
	'a', 'b', 'big', 'code', 'del', 'em', 'font', 'i', 'img', 'mark', 'math', 's', 'small', 'span', 'strike', 'strong',
	'sub', 'sup', 'u'
] );

/**
 * Keeps the spaces typed before bold text, a formula or other inline content where no paragraph wraps them, such as
 * `<td>&nbsp; &nbsp; <strong>40,000</strong></td>`, and spaces that are all a cell holds. CKEditor 38 drops text made only
 * of spaces whenever it would need a new paragraph for it; the CKEditor 31 build the admin uses today keeps it, and
 * authors line figures up with it.
 */
export default class KeepLeadingSpaces extends Plugin {
	static get pluginName() {
		return 'KeepLeadingSpaces';
	}

	init() {
		this.editor.data.upcastDispatcher.on( 'text', ( evt, data, { schema, consumable, writer } ) => {
			const view = data.viewItem;
			const next = view.nextSibling;
			const beforeInline = next && next.is( 'element' ) && INLINE.has( next.name );
			const alone = !next && !view.previousSibling;

			if ( !consumable.test( view ) || view.data.trim() || !( beforeInline || alone ) ||
				schema.checkChild( data.modelCursor, '$text' ) || !isParagraphable( data.modelCursor, '$text', schema ) ) {
				return;
			}

			consumable.consume( view );

			const start = wrapInParagraph( data.modelCursor, writer );
			const text = writer.createText( view.data );

			writer.insert( text, start );
			data.modelRange = writer.createRange( start, start.getShiftedBy( text.offsetSize ) );
			data.modelCursor = data.modelRange.end;
			evt.stop();
		}, { priority: 'high' } );
	}
}
