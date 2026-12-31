import { readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

// NodeNext needs explicit ESM paths. Resolve against the emitted declarations,
// including Vue SFCs (foo.vue.js resolves to foo.vue.d.ts) and directory barrels.
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const files = new Set(
  (await readdir(dist, { recursive: true }))
    .filter((name) => name.endsWith('.d.ts'))
    .map((name) => resolve(dist, name))
)

function modulePath(file, specifier) {
  const path = specifier.replace(/\.js$/, '')
  const target = resolve(dirname(file), path)
  if (files.has(target + '.d.ts')) return path + '.js'
  if (files.has(resolve(target, 'index.d.ts'))) return path + '/index.js'
  throw new Error(`Unresolved declaration import ${specifier} in ${file}`)
}

for (const file of files) {
  const text = await readFile(file, 'utf8')
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest)
  const parts = []
  let offset = 0

  function visit(node) {
    let specifier
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      specifier = node.moduleSpecifier
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      specifier = node.argument.literal
    }
    if (specifier && ts.isStringLiteral(specifier) && /^\.{1,2}(?:\/|$)/.test(specifier.text)) {
      const path = modulePath(file, specifier.text)
      parts.push(text.slice(offset, specifier.getStart(source) + 1), path)
      offset = specifier.end - 1
    }
    ts.forEachChild(node, visit)
  }

  visit(source)
  if (offset) await writeFile(file, parts.join('') + text.slice(offset))
}
