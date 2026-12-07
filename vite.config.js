import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'node:path';

export default defineConfig({
    root: path.join(
        import.meta.dirname,
        'src',
        'renderer'
    ),

    plugins: [vue()],

    base: '/',

    build: {
        outDir: path.join(
            import.meta.dirname,
            'dist'
        ),
        emptyOutDir: true
    }
});
