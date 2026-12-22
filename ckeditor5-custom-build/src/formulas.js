// Shows saved formulas on pages outside the editor, such as a list of questions, the way the editor shows them.
// Built on its own as build/formulas.js, so such a page doesn't load the editor.

import { displayMathml } from './math/mathml/display.js';

import './math/theme/display.css';

const RENDERING_CLASS = 'c54-math__rendering';

// The editor draws its own formulas: one changed under it would no longer match its view.
const LEFT_AS_THEY_ARE = `.${ RENDERING_CLASS }, .ck`;

/**
 * Redraws every formula under `root` from its MathML.
 *
 * @param {Element|Document} root
 */
export function showFormulas( root ) {
	const document = root.ownerDocument || root;

	for ( const math of root.querySelectorAll( 'math' ) ) {
		if ( math.parentElement && math.parentElement.closest( LEFT_AS_THEY_ARE ) ) {
			continue;
		}

		const rendering = document.createElement( 'span' );

		rendering.className = RENDERING_CLASS;
		rendering.append( displayMathml( math.outerHTML, { document } ) );
		math.replaceWith( rendering );
	}
}

/**
 * Shows the formulas under `root`, and those added under it later, until the returned function is called.
 *
 * @param {Element|Document} root
 * @returns {function(): void} Stops watching.
 */
export function watchFormulas( root ) {
	const observer = new MutationObserver( () => showFormulas( root ) );

	showFormulas( root );
	observer.observe( root, { childList: true, subtree: true } );

	return () => observer.disconnect();
}
