import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
    // Copy ONNX WASM files to the build output so the library can load them
    assetsInclude: ['**/*.onnx'],
    optimizeDeps: {
        exclude: ['@imgly/background-removal'],
    },
    server: {
        port: 3000,
        open: true,
        headers: {
            'Cross-Origin-Opener-Policy': 'same-origin',
            'Cross-Origin-Embedder-Policy': 'require-corp',
        },
    },
});
