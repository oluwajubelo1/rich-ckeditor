import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { openEditorPage } from './support/browser.mjs';

const BUILD = fileURLToPath( new URL( '../build/ckeditor.js', import.meta.url ) );

let editor;

before( async () => {
	assert.ok( existsSync( BUILD ), 'Run `npm run build` before the tests.' );
	editor = await openEditorPage();
} );

after( () => editor && editor.close() );

// What the admin's Vue component (@ckeditor/ckeditor5-vue2 1.x) does with its `disabled` setting.
test( 'setting isReadOnly, as the admin\'s Vue component does, switches read-only mode', async () => {
	const states = await editor.page.evaluate( () => {
		const states = [];
		const read = () => states.push( {
			isReadOnly: window.editor.isReadOnly,
			editable: window.editor.ui.getEditableElement().getAttribute( 'contenteditable' )
		} );

		window.editor.isReadOnly = false;
		read();
		window.editor.isReadOnly = true;
		read();
		window.editor.isReadOnly = false;
		read();

		return states;
	} );

	assert.deepEqual( states, [
		{ isReadOnly: false, editable: 'true' },
		{ isReadOnly: true, editable: 'false' },
		{ isReadOnly: false, editable: 'true' }
	] );
} );

test( 'it leaves read-only modes set by the editor itself, such as the formula guard\'s', async () => {
	const isReadOnly = await editor.page.evaluate( () => {
		window.editor.enableReadOnlyMode( 'some-feature' );
		window.editor.isReadOnly = false;

		const result = window.editor.isReadOnly;

		window.editor.disableReadOnlyMode( 'some-feature' );

		return result;
	} );

	assert.equal( isReadOnly, true );
	assert.deepEqual( editor.errors, [] );
} );
