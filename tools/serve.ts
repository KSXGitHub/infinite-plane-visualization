#!/usr/bin/env node
/**
 * A static file server for looking at a built site.
 *
 * The page fetches the two sky catalogues, which a browser refuses for a
 * `file:` page, so the built site has to be read over HTTP even to be looked
 * at by hand. This serves one directory and nothing else.
 *
 * It is for a person at a browser and for a screenshot script. It is not what
 * the site is published with: GitHub Pages and an Artifact each serve the same
 * files themselves.
 *
 * This file is run and never imported, which is why it holds its argument
 * parsing and the server, and nothing that can be asked a question.
 */

import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { say } from './lib/console.ts'
import { route } from './lib/static-files.ts'

const PLAIN = { 'content-type': 'text/plain; charset=utf-8' }

const { values } = parseArgs({
  options: {
    directory: { type: 'string', default: 'dist' },
    port: { type: 'string', default: '8080' },
  },
})
const root = resolve(values.directory)

const server = createServer((request, response) => {
  const found = route(root, request.url ?? '/')
  if (found === null) {
    response.writeHead(404, PLAIN).end('not found\n')
    return
  }
  readFile(found.file).then(
    body => response.writeHead(200, { 'content-type': found.type }).end(body),
    () => response.writeHead(404, PLAIN).end('not found\n'),
  )
})

// A screenshot script stops the server when it is done with it, and `just
// preview` is stopped with a keystroke. Closing rather than dying lets a
// response already being written finish.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0))
  })
}

server.listen(Number(values.port), () => {
  // The address is read back from the server rather than echoed from the
  // argument, because port 0 asks the system to choose one and the chosen one
  // is the only address a caller can connect to.
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : values.port
  say(`Serving ${root} on http://localhost:${port}/`)
})
