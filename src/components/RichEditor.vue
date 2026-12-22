<template>
  <div class="rich-editor">
    <div v-if="!editorReady" class="editor-loading">
      <div class="loading-spinner"></div>
      <p>Loading editor...</p>
    </div>
    <div v-if="errorMessage" class="editor-error">{{ errorMessage }}</div>
    <div ref="editorElement" class="editor-container"></div>

    <!-- Image Preview Modal -->
    <div v-if="showPreview" class="image-preview-modal" @click="closePreview">
      <div class="modal-content">
        <img :src="previewImageSrc" alt="Full Preview" />
        <button class="close-btn" @click.stop="closePreview">&times;</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';

const props = defineProps({
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: 'Start typing your content here...' },
  uploadUrl: { type: String, default: '' }
});

const emit = defineEmits(['update:modelValue']);

const editorElement = ref(null);
const editorReady = ref(false);
const errorMessage = ref('');
let editorInstance = null;

// Wait for ClassicEditor to be available
const waitForEditor = () => {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const maxAttempts = 50;
    
    const check = () => {
      attempts++;
      // Check for both window.ClassicEditor and window.ClassicEditor.default
      const Editor = window.ClassicEditor?.default || window.ClassicEditor;
      if (Editor && typeof Editor.create === 'function') {
        resolve(Editor);
      } else if (attempts >= maxAttempts) {
        reject(new Error('ClassicEditor not loaded. Check browser console for script errors.'));
      } else {
        setTimeout(check, 100);
      }
    };
    check();
  });
};

// Custom Upload Adapter for handling images
class Base64UploadAdapter {
  constructor(loader) {
    this.loader = loader;
  }

  upload() {
    return this.loader.file
      .then(file => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          resolve({ default: reader.result });
        };
        reader.onerror = error => reject(error);
        reader.readAsDataURL(file);
      }));
  }

  abort() {
    // Abort handling if needed
  }
}

function CustomUploadAdapterPlugin(editor) {
  editor.plugins.get('FileRepository').createUploadAdapter = (loader) => {
    return new Base64UploadAdapter(loader);
  };
}

// Custom Plugin to add a "Delete" button to the image toolbar
function CustomImageRemovePlugin(editor) {
  if (!window.ClassicEditor.ButtonView) return;

  editor.ui.componentFactory.add('removeImage', locale => {
    const view = new window.ClassicEditor.ButtonView(locale);

    view.set({
      label: 'Remove image',
      icon: '<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M11.5 5h-3V4a1 1 0 00-1-1h-1a1 1 0 00-1 1v1h-3A1.5 1.5 0 001 6.5v1A.5.5 0 001.5 8h17a.5.5 0 00.5-.5v-1A1.5 1.5 0 0017.5 5h-6zM3 9v8a2 2 0 002 2h10a2 2 0 002-2V9H3zm4 2a1 1 0 112 0v6a1 1 0 11-2 0v-6zm6 0a1 1 0 112 0v6a1 1 0 11-2 0v-6z" fill="currentColor"/></svg>',
      tooltip: true
    });

    view.on('execute', () => {
      const selection = editor.model.document.selection;
      const selectedElement = selection.getSelectedElement();

      if (selectedElement && (selectedElement.is('element', 'imageBlock') || selectedElement.is('element', 'imageInline'))) {
         editor.model.change(writer => {
            writer.remove(selectedElement);
            editor.editing.view.focus();
         });
      }
    });

    return view;
  });
}

// Custom Plugin for Image Preview
function CustomImagePreviewPlugin(editor) {
  if (!window.ClassicEditor.ButtonView) return;

  editor.ui.componentFactory.add('previewImage', locale => {
    const view = new window.ClassicEditor.ButtonView(locale);

    view.set({
      label: 'Preview Image',
      icon: '<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M10 12a2 2 0 100-4 2 2 0 000 4z"/><path fill-rule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clip-rule="evenodd"/></svg>',
      tooltip: true
    });

    view.on('execute', () => {
      const selection = editor.model.document.selection;
      const selectedElement = selection.getSelectedElement();
      
      if (selectedElement && (selectedElement.is('element', 'imageBlock') || selectedElement.is('element', 'imageInline'))) {
        const src = selectedElement.getAttribute('src');
        if (src) {
           // We dispatch a custom event on window or use a global handler. 
           // Since we are inside the editor class, let's just trigger a custom DOM event on the editor container
           const event = new CustomEvent('preview-image', { detail: src });
           window.dispatchEvent(event);
        }
      }
    });

    return view;
  });
}

// Custom Plugin to toggle HTML source for selection
function CustomHtmlSelectionTogglePlugin(editor) {
  if (!window.ClassicEditor.ButtonView) return;

  editor.ui.componentFactory.add('toggleSelectionHtml', locale => {
    const view = new window.ClassicEditor.ButtonView(locale);

    view.set({
      label: 'Toggle Selection HTML',
      icon: '<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M7.707 5.293a1 1 0 00-1.414 0l-3 3a1 1 0 000 1.414l3 3a1 1 0 001.414-1.414L5.414 9H14a1 1 0 100-2H5.414l2.293-2.293a1 1 0 000-1.414zM12.293 14.707a1 1 0 001.414 0l3-3a1 1 0 000-1.414l-3-3a1 1 0 00-1.414 1.414L14.586 11H6a1 1 0 100 2h8.586l-2.293 2.293a1 1 0 000 1.414z" fill="currentColor"/></svg>', // Switch icon
      tooltip: 'Convert Selection to HTML / Text'
    });

    view.on('execute', () => {
      const model = editor.model;
      const selection = model.document.selection;
      const range = selection.getFirstRange();

      if (range.isCollapsed) return;

      model.change(writer => {
        // Get the selected content as a HTML string
        const selectedContent = model.getSelectedContent(selection);
        let textContent = '';
        
        // Helper to extract text from selection (naive check for "is this just code?")
        for (const item of range.getItems()) {
             if (item.is('textProxy')) {
                 textContent += item.data;
             }
        }
        
        const isRawHtml = /<[a-z][\s\S]*>/i.test(textContent.trim());

        if (isRawHtml) {
          // CONVERT RAW HTML TEXT -> RENDERED CONTENT
          // We treat the text as HTML and insert it
          const viewFragment = editor.data.processor.toView(textContent);
          const modelFragment = editor.data.toModel(viewFragment);
          model.insertContent(modelFragment, range);
        } else {
          // CONVERT RENDERED CONTENT -> RAW HTML TEXT
          // We convert the model fragment to a data string
          const data = editor.data.stringify(selectedContent);
          // Insert the HTML string as plain text
          model.insertContent(writer.createText(data), range);
        }
      });
    });

    return view;
  });
}

onMounted(async () => {
  // Listen for preview events
  window.addEventListener('preview-image', (e) => {
    previewImageSrc.value = e.detail;
    showPreview.value = true;
  });

  try {
    const ClassicEditor = await waitForEditor();
    
    if (editorElement.value) {
      editorInstance = await ClassicEditor.create(editorElement.value, {
        placeholder: props.placeholder,
        extraPlugins: [CustomUploadAdapterPlugin, CustomImageRemovePlugin, CustomImagePreviewPlugin, CustomHtmlSelectionTogglePlugin], 
        toolbar: {
          items: [
            'toggleSelectionHtml', '|', // Custom selection toggle
            'heading', '|',
            'bold', 'italic', 'underline', 'link', '|',
            'bulletedList', 'numberedList', 'outdent', 'indent', '|',
            'uploadImage', 'blockQuote', 'insertTable', 'mediaEmbed', 'undo', 'redo', '|',
            'MathType', 'ChemType'
          ]
        },
        image: {
          toolbar: [
            'imageStyle:inline',
            'imageStyle:block',
            'imageStyle:side',
            '|',
            'previewImage', 
            'toggleImageCaption',
            'imageTextAlternative',
            '|',
            'removeImage' 
          ]
        }
      });

      if (props.modelValue) {
        editorInstance.setData(props.modelValue);
      }

      editorInstance.model.document.on('change:data', () => {
        emit('update:modelValue', editorInstance.getData());
      });

      editorReady.value = true;
      console.log('✅ CKEditor initialized successfully!');
    }
  } catch (error) {
    errorMessage.value = error.message;
    console.error('❌ CKEditor error:', error);
  }
});

// Preview State
const showPreview = ref(false);
const previewImageSrc = ref('');
const closePreview = () => {
  showPreview.value = false;
  previewImageSrc.value = '';
};
</script>

<style scoped>
.rich-editor {
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
  font-family: 'Inter', system-ui, -apple-system, sans-serif;
}

.editor-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 40px;
  color: #666;
}

.loading-spinner {
  width: 40px;
  height: 40px;
  border: 4px solid #e0e0e0;
  border-top-color: #4a90e2;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.editor-error {
  background: #fee;
  border: 1px solid #f88;
  color: #c00;
  padding: 15px;
  border-radius: 8px;
  margin-bottom: 15px;
}

.editor-container {
  border-radius: 8px; /* Slightly tighter radius for professional look */
  overflow: hidden;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08); /* Softer shadow */
  border: 1px solid #e1e4e8; /* Subtle border */
  background: #fff;
}

:deep(.ck-editor__editable) {
  min-height: 400px; /* Taller default height */
  padding: 30px 40px !important; /* Proper document margins */
  color: #000000 !important; /* Force black text */
  background-color: #ffffff !important;
}

:deep(.ck-editor__editable *) {
  color: #000000 !important; /* Force black text for EVERYTHING inside */
}

:deep(.ck-toolbar) {
  background: #f6f8fa !important; /* GitHub-like light gray toolbar */
  border-bottom: 1px solid #e1e4e8 !important;
  padding: 10px !important;
}

:deep(.ck.ck-editor__main > .ck-editor__editable:focus) {
  border-color: #0366d6; /* Professional blue focus */
  box-shadow: 0 0 0 3px rgba(3, 102, 214, 0.3);
}

/* Modal Styles */
.image-preview-modal {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 10000;
  backdrop-filter: blur(5px);
}

.modal-content {
  position: relative;
  max-width: 90%;
  max-height: 90%;
}

.modal-content img {
  max-width: 100%;
  max-height: 90vh;
  border-radius: 4px;
  box-shadow: 0 5px 30px rgba(0,0,0,0.5);
}

.close-btn {
  position: absolute;
  top: -40px;
  right: -40px;
  background: none;
  border: none;
  color: white;
  font-size: 3rem;
  cursor: pointer;
  opacity: 0.8;
  transition: opacity 0.2s;
}

.close-btn:hover {
  opacity: 1;
}
</style>
