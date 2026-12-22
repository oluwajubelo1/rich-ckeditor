<template>
  <div class="app-container">
    <header class="app-header">
      <h1>Class54 Rich Editor</h1>
      <p class="subtitle">Powered by CKEditor 5 with MathType Integration</p>
    </header>
    
    <main class="main-content">
      <RichEditor v-model="editorContent" />
      
      <section class="preview-section">
        <h2>Live Preview</h2>
        <div class="preview-content" v-html="editorContent"></div>
      </section>
    </main>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import RichEditor from './components/RichEditor.vue';

const editorContent = ref('<p>Welcome to <strong>Class54 Rich Editor</strong>! Start typing or use the MathType button to add equations.</p>');
</script>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
  min-height: 100vh;
  color: #fff;
}

.app-container {
  max-width: 1000px;
  margin: 0 auto;
  padding: 40px 20px;
}

.app-header {
  text-align: center;
  margin-bottom: 40px;
}

.app-header h1 {
  font-size: 2.5rem;
  font-weight: 700;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  margin-bottom: 10px;
}

.app-header .subtitle {
  color: rgba(255, 255, 255, 0.6);
  font-size: 1rem;
}

.main-content {
  display: flex;
  flex-direction: column;
  gap: 30px;
}

.preview-section {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 16px;
  padding: 25px;
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.preview-section h2 {
  font-size: 1.2rem;
  margin-bottom: 15px;
  color: rgba(255, 255, 255, 0.8);
}

.preview-content {
  background: rgba(255, 255, 255, 0.95);
  border-radius: 8px;
  padding: 20px;
  color: #333;
  min-height: 100px;
  line-height: 1.6;
}

.preview-content p {
  margin-bottom: 10px;
}

.preview-content img {
  max-width: 100%;
}
</style>
