import Plugin from '@ckeditor/ckeditor5-core/src/plugin';

import MathEditing from './mathediting.js';

export default class MathFormula extends Plugin {
	static get pluginName() {
		return 'Class54Math';
	}

	static get requires() {
		return [ MathEditing ];
	}
}
