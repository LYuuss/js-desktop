import { protocol, net } from 'electron';

import path from 'node:path';
import { pathToFileURL } from 'node:url';

const API_BASE_URL =
    process.env.JS_API_BASE_URL ||
    'http://localhost:8080';

const DIST_DIRECTORY = path.resolve(
    import.meta.dirname,
    '..',
    'dist'
);

function registerScheme() {
    protocol.registerSchemesAsPrivileged([
        {
            scheme: 'app',
            privileges: {
                standard: true,
                secure: true,
                supportFetchAPI: true
            }
        }
    ]);
}

function rewritePicture(character) {
    if (!character.picture) {
        return character;
    }

    const url = new URL(
        character.picture,
        API_BASE_URL
    );

    if (
        url.origin === new URL(API_BASE_URL).origin &&
        url.pathname.startsWith('/pictures/')
    ) {
        return {
            ...character,
            picture: `/api${url.pathname}`
        };
    }

    return character;
}

async function forwardApiRequest(request, url) {
    try {
        const endpoint = url.pathname.slice(4);

        const target = new URL(API_BASE_URL);

        target.pathname =
            target.pathname.replace(/\/+$/, '') +
            endpoint;

        target.search = url.search;

        const headers = new Headers();

        const contentType = request.headers.get(
            'content-type'
        );

        if (contentType) {
            headers.set('content-type', contentType);
        }

        const options = {
            method: request.method,
            headers,
            redirect: 'error',
            signal: AbortSignal.timeout(30000)
        };

        if (!['GET', 'HEAD'].includes(request.method)) {
            options.body = await request.arrayBuffer();
        }

        const response = await fetch(
            target,
            options
        );

        if (response.status === 204) {
            return new Response(null, {
                status: 204
            });
        }

        if (
            response.ok &&
            (
                endpoint === '/characters' ||
                endpoint.startsWith('/characters/')
            )
        ) {
            const data = await response.json();

            const result = Array.isArray(data)
                ? data.map(rewritePicture)
                : rewritePicture(data);

            return Response.json(result, {
                status: response.status
            });
        }

        const responseHeaders = new Headers();

        const responseType =
            response.headers.get('content-type');

        if (responseType) {
            responseHeaders.set(
                'content-type',
                responseType
            );
        }

        return new Response(response.body, {
            status: response.status,
            headers: responseHeaders
        });

    } catch (error) {
        return Response.json({
            error: `API unavailable: ${error.message}`
        }, {
            status: 502
        });
    }
}

async function serveFile(url) {
    const pathname = url.pathname === '/'
        ? '/index.html'
        : decodeURIComponent(url.pathname);

    const filePath = path.resolve(
        DIST_DIRECTORY,
        `.${pathname}`
    );

    const relative = path.relative(
        DIST_DIRECTORY,
        filePath
    );

    // Empêcher l'accès à des fichiers hors de dist.
    if (
        relative === '..' ||
        relative.startsWith(`..${path.sep}`) ||
        path.isAbsolute(relative)
    ) {
        return new Response('Forbidden', {
            status: 403
        });
    }

    try {
        return await net.fetch(
            pathToFileURL(filePath).href
        );

    } catch {
        return new Response('Not found', {
            status: 404
        });
    }
}

function applyCachePolicy(response) {
    const headers = new Headers(response.headers);

    headers.set('Cache-Control', 'no-store');

    if (!headers.has('Vary')) {
        headers.set('Vary', 'Accept-Encoding');
    }

    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
    });
}

function registerDesktopProtocol() {
    protocol.handle('app', async request => {
        const url = new URL(request.url);

        let response;

        if (url.host !== 'desktop') {
            response = new Response('Not found', {
                status: 404
            });
        } else if (url.pathname.startsWith('/api/')) {
            response = await forwardApiRequest(request, url);
        } else if (!['GET', 'HEAD'].includes(request.method)) {
            response = new Response('Method not allowed', {
                status: 405
            });
        } else {
            response = await serveFile(url);
        }

        return applyCachePolicy(response);
    });
}

export {
    registerScheme,
    registerDesktopProtocol
};
