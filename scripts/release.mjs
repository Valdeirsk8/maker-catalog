#!/usr/bin/env node
/**
 * Publica a versão do package.json como GitHub Release — de onde o app instalado
 * baixa as atualizações (electron-updater, provedor GitHub).
 *
 * Pré-requisitos: `npm run dist` já feito, tag `vX.Y.Z` criada no commit atual,
 * árvore limpa e `gh` autenticado. Uso: `npm run release`.
 *
 * Envia o instalador, o `.blockmap` (download diferencial) e o `latest.yml`
 * (versão + SHA-512 que o app confere antes de instalar).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const run = (cmd, args, opts = {}) => (execFileSync(cmd, args, { cwd: root, encoding: 'utf8', ...opts }) ?? '').trim();
const fail = (message) => {
  console.error(`✖ ${message}`);
  process.exit(1);
};

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const tag = `v${version}`;
const [publish] = pkg.build.publish;
const repo = `${publish.owner}/${publish.repo}`;

// 1. Código: árvore limpa e tag no commit atual.
if (run('git', ['status', '--porcelain'])) fail('Há alterações não commitadas.');
const head = run('git', ['rev-parse', 'HEAD']);
let tagged;
try {
  tagged = run('git', ['rev-list', '-n', '1', tag]);
} catch {
  fail(`A tag ${tag} não existe. Crie com: git tag -a ${tag} -m "nessadaia Maker 3D ${tag}"`);
}
if (tagged !== head) fail(`A tag ${tag} não aponta para o commit atual.`);

// 2. Artefatos gerados pelo `npm run dist`.
const dir = join(root, 'release', version);
const installer = `nessadaia-maker-3d-${version}-setup.exe`;
const files = [installer, `${installer}.blockmap`, 'latest.yml'].map((name) => join(dir, name));
for (const file of files) if (!existsSync(file)) fail(`Arquivo não encontrado: ${file}. Rode "npm run dist" antes.`);

const latest = readFileSync(join(dir, 'latest.yml'), 'utf8');
if (!latest.includes(`version: ${version}`)) fail('latest.yml é de outra versão. Rode "npm run dist" de novo.');
const sha512 = createHash('sha512').update(readFileSync(files[0])).digest('base64');
if (!latest.includes(`sha512: ${sha512}`)) fail('O SHA-512 do latest.yml não confere com o instalador. Rode "npm run dist" de novo.');
const sha256 = createHash('sha256').update(readFileSync(files[0])).digest('hex');

// 3. Notas: a seção da versão no CHANGELOG.md.
const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
const section = changelog.split(/^## /m).find((part) => part.startsWith(`[${version}]`));
if (!section) fail(`CHANGELOG.md não tem a seção [${version}].`);
const notes = [
  section.split('\n').slice(1).join('\n').trim(),
  '## Instalação',
  'Quem já usa a versão 1.1.0 ou mais nova recebe esta atualização sozinha: o app baixa em segundo plano e instala ao fechar (ou em **Atualizar agora**).',
  `Para instalar do zero, baixe \`${installer}\` e execute. O instalador não tem assinatura digital: se aparecer "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**.`,
  `SHA-256 do instalador: \`${sha256}\``
].join('\n\n');

// 4. Publica: envia código e tag, e cria a release (não rascunho, para o app enxergar).
run('git', ['push', 'origin', 'HEAD', tag], { stdio: 'inherit' });
const tmp = mkdtempSync(join(tmpdir(), 'nessadaia-release-'));
try {
  const notesFile = join(tmp, 'notes.md');
  writeFileSync(notesFile, notes);
  run('gh', ['release', 'create', tag, ...files, '--repo', repo, '--verify-tag', '--latest', '--title', `nessadaia Maker 3D ${tag}`, '--notes-file', notesFile], {
    stdio: 'inherit'
  });
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`✔ ${tag} publicada em https://github.com/${repo}/releases/tag/${tag}`);
