import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import path from 'node:path';

import electronBinary from 'electron';
import { _electron as electron } from 'playwright';

const projectDirectory = path.resolve(
    import.meta.dirname,
    '..'
);

const image = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
    'base64'
);

function sendJson(res, data, status = 200) {
    res.writeHead(status, {
        'Content-Type': 'application/json'
    });

    res.end(JSON.stringify(data));
}

async function startMockApi() {
    const requests = [];

    const server = createServer(async (req, res) => {
        const chunks = [];

        for await (const chunk of req) {
            chunks.push(chunk);
        }

        requests.push({
            method: req.method,
            url: req.url,
            headers: req.headers,
            body: Buffer.concat(chunks)
        });

        const achille = {
            sub: 'achille',
            name: 'Achille',
            is_deity: false,
            strength: 60,
            beauty: 45,
            politics: 30,
            vitality: 55,

            picture: `http://${req.headers.host}/pictures/achille.png`,

            parent_subs: [],
            sibling_subs: [],
            love_subs: [],
            hate_subs: [],
            tutelary_deity_subs: []
        };

        if (
            req.method === 'GET' &&
            req.url === '/info'
        ) {
            return sendJson(res, {
                version: '1.0.0',
                team: 'Équipe de test'
            });
        }

        if (
            req.method === 'GET' &&
            req.url === '/characters'
        ) {
            return sendJson(res, [achille]);
        }

        if (
            req.method === 'GET' &&
            req.url === '/pictures/achille.png'
        ) {
            res.writeHead(200, {
                'Content-Type': 'image/png'
            });

            return res.end(image);
        }

        if (
            req.method === 'PATCH' &&
            req.url === '/characters/achille'
        ) {
            return sendJson(res, {
                ...achille,
                strength: 40
            });
        }

        if (
            req.method === 'DELETE' &&
            req.url === '/characters/achille'
        ) {
            res.writeHead(204);

            return res.end();
        }

        if (
            req.method === 'POST' &&
            req.url === '/check_rules'
        ) {
            return sendJson(res, {
                sum: 190
            });
        }

        return sendJson(res, {
            error: 'Not found'
        }, 404);
    });

    server.listen(0, '127.0.0.1');

    await once(server, 'listening');

    return {
        server,
        requests,
        url: `http://127.0.0.1:${server.address().port}`
    };
}

test('Intégration de js-desktop', {
    timeout: 90000
}, async t => {
    const { server, requests, url } =
        await startMockApi();

    let desktop;

    t.after(async () => {
        try {
            await desktop?.close();
        } finally {
            await new Promise(resolve => {
                server.close(resolve);
            });
        }
    });

    desktop = await electron.launch({
        executablePath: electronBinary,

        args: [projectDirectory],

        cwd: projectDirectory,

        chromiumSandbox: true,

        env: {
            ...process.env,
            JS_API_BASE_URL: url,
            JS_DESKTOP_DEBUG: '0'
        }
    });

    const page = await desktop.firstWindow();

    await t.test('La fenêtre affiche les personnages', async () => {
        await page.getByRole('heading', {
            name: 'Achille',
            exact: true
        }).waitFor();

        assert.equal(
            await page.title(),
            'Les uniques LYuuss — Desktop'
        );

        assert.equal(
            await page.locator('.character-card').count(),
            1
        );

        assert.match(
            await page.locator('header').innerText(),
            /Équipe de test/
        );
    });

    await t.test('Le protocole transmet les images', async () => {
        const src = await page
            .locator('.character-card img')
            .getAttribute('src');

        assert.equal(
            src,
            '/api/pictures/achille.png'
        );

        const result = await page.evaluate(async () => {
            const response = await fetch(
                '/api/pictures/achille.png'
            );

            return {
                status: response.status,
                type: response.headers.get('content-type'),
                bytes: Array.from(
                    new Uint8Array(
                        await response.arrayBuffer()
                    )
                )
            };
        });

        assert.equal(result.status, 200);
        assert.equal(result.type, 'image/png');

        assert.deepStrictEqual(
            Buffer.from(result.bytes),
            image
        );
    });

    await t.test('Le graphe D3 fonctionne dans Electron', async () => {
        await page.getByRole('button', {
            name: 'Graphe des relations'
        }).click();

        await page.locator(
            '.graph-container svg'
        ).waitFor();

        assert.equal(
            await page.locator(
                '.graph-container svg'
            ).count(),
            1
        );

        await page.getByRole('button', {
            name: 'Personnages',
            exact: true
        }).click();
    });

    await t.test('Les règles sont récupérées depuis l’API', async () => {
        await page.getByRole('button', {
            name: "Règles d'équipe"
        }).click();

        await page.getByText('190 / 4800', {
            exact: true
        }).waitFor();

        assert.ok(
            requests.some(request =>
                request.method === 'POST' &&
                request.url === '/check_rules'
            )
        );
    });

    await t.test('Le protocole transmet une modification JSON', async () => {
        const result = await page.evaluate(async () => {
            const response = await fetch(
                '/api/characters/achille',
                {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        strength: 40
                    })
                }
            );

            return {
                status: response.status,
                character: await response.json()
            };
        });

        assert.equal(result.status, 200);
        assert.equal(result.character.strength, 40);

        const request = requests.findLast(request =>
            request.method === 'PATCH'
        );

        assert.deepStrictEqual(
            JSON.parse(request.body.toString()),
            { strength: 40 }
        );

        assert.equal(
            request.headers['content-type'],
            'application/json'
        );
    });

    await t.test('Le protocole transmet les fichiers multipart', async () => {
        const status = await page.evaluate(async bytes => {
            const form = new FormData();

            form.append(
                'picture',
                new Blob(
                    [new Uint8Array(bytes)],
                    { type: 'image/png' }
                ),
                'achille.png'
            );

            const response = await fetch(
                '/api/characters/achille',
                {
                    method: 'PATCH',
                    body: form
                }
            );

            return response.status;
        }, Array.from(image));

        assert.equal(status, 200);

        const request = requests.findLast(request =>
            request.method === 'PATCH'
        );

        assert.match(
            request.headers['content-type'],
            /^multipart\/form-data; boundary=/
        );

        assert.match(
            request.body.toString(),
            /filename="achille.png"/
        );

        assert.ok(
            request.body.includes(image)
        );
    });

    await t.test('Le protocole conserve les réponses 204', async () => {
        const status = await page.evaluate(async () => {
            const response = await fetch(
                '/api/characters/achille',
                { method: 'DELETE' }
            );

            return response.status;
        });

        assert.equal(status, 204);
    });

    await t.test('Node.js reste inaccessible au renderer', async () => {
        const result = await page.evaluate(() => ({
            require: typeof window.require,
            process: typeof window.process
        }));

        assert.deepStrictEqual(result, {
            require: 'undefined',
            process: 'undefined'
        });
    });
});
