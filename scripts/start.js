import { spawn } from 'node:child_process';
import electron from 'electron';

const args = process.argv.slice(2);

const debug = args.includes('--debug');

const electronArgs = args.filter(
    arg => arg !== '--debug'
);

const child = spawn(
    electron,
    ['.', ...electronArgs],
    {
        stdio: 'inherit',
        env: {
            ...process.env,
            JS_DESKTOP_DEBUG: debug ? '1' : '0'
        }
    }
);

child.on('error', error => {
    console.error(error.message);
    process.exitCode = 1;
});

child.on('exit', code => {
    process.exitCode = code ?? 1;
});
