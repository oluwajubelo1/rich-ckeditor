import Plugin from '@ckeditor/ckeditor5-core/src/plugin';

import MathEditing from './mathediting.js';
import FormulaGuard from './formulaguard.js';
import MathUI from './ui/mathui.js';

export default class MathFormula extends Plugin {
	static get pluginName() {
		return 'Class54Math';
	}

	static get requires() {
		return [ MathEditing, MathUI, FormulaGuard ];
	}
}
