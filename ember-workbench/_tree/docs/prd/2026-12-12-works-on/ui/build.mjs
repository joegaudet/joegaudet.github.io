// Writes the mock-up pages of the Works On PRD: site.html, hub.html and palette.html.
// Each page has its styles, its script and its gems in it, so it opens alone.
//
// The host gems are prototypes. They use gem() of ember-workbench/_src/gems/build.mjs, so they
// have the tile, the light and the depth of the Workbench gems. WI-1 moves them into that file.
//
//   node ember-workbench/_tree/docs/prd/2026-12-12-works-on/ui/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';

// ---------------------------------------------------------------------------------------------
// The gem motif, from the source of the Workbench gems. The specs of that file are not needed.
const source = readFileSync(new URL('../../../../../_src/gems/build.mjs', import.meta.url), 'utf8');
const motif = source.slice(0, source.indexOf('const gems = {')) + '\nexport { gem, ink, shine };\n';
const { gem, ink } = await import(`data:text/javascript,${encodeURIComponent(motif)}`);

// A colour, mixed with white (t > 0) or black (t < 0).
const mix = (hex, t) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(t > 0 ? v + (255 - v) * t : v * (1 + t)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

// ---------------------------------------------------------------------------------------------
// The glyphs of the host gems. A framework gets a monogram. A service or a store gets the object
// of its kind. Each gem has the amber socket at the bottom: the place where the package plugs in.
const SOCKET = (m, k) => `<rect x="21" y="46" width="22" height="4.6" rx="2.3" fill="${k}"/>`;
const FONT = `font-family="'Inter','Helvetica Neue','Arial',sans-serif" font-weight="800"`;

const GLYPHS = {
  mono: (text) => ({
    layers: [
      (m) => `<text x="32" y="39.5" text-anchor="middle" ${FONT} font-size="${text.length > 2 ? 18 : 23}" letter-spacing="-0.6" fill="${m}">${text}</text>`,
      SOCKET,
    ],
  }),
  // a database: a cylinder with two rings
  db: () => ({
    layers: [(m) => `<path d="M19.5 17.5c0-2.8 5.6-5 12.5-5s12.5 2.2 12.5 5v19.5c0 2.8-5.6 5-12.5 5s-12.5-2.2-12.5-5Z" fill="${m}"/>`, SOCKET],
    marks: ink('M19.5 17.5c0 2.8 5.6 5 12.5 5s12.5-2.2 12.5-5M19.5 24.5c0 2.8 5.6 5 12.5 5s12.5-2.2 12.5-5M19.5 31.5c0 2.8 5.6 5 12.5 5s12.5-2.2 12.5-5'),
  }),
  // a search engine: a lens
  lens: () => ({
    layers: [
      (m) => `<circle cx="28.5" cy="24" r="9.2" fill="none" stroke="${m}" stroke-width="5"/><path d="M35.3 30.8 41.5 37" stroke="${m}" stroke-width="6" stroke-linecap="round"/>`,
      SOCKET,
    ],
  }),
  // a realtime service: a source and two waves
  waves: () => ({
    layers: [
      (m) => `<circle cx="32" cy="36" r="4.6" fill="${m}"/><path d="M24.5 28.5a10.6 10.6 0 0 1 15 0M19 23a18.4 18.4 0 0 1 26 0" fill="none" stroke="${m}" stroke-width="4.4" stroke-linecap="round"/>`,
      SOCKET,
    ],
  }),
  // a cloud provider: a cloud
  cloud: () => ({
    layers: [(m) => `<path d="M22.5 40h19.5a8 8 0 0 0 1-15.9 10.5 10.5 0 0 0-20.2-2.3A9.1 9.1 0 0 0 22.5 40Z" fill="${m}"/>`, SOCKET],
  }),
  // a secret store: a key
  key: () => ({
    layers: [
      (m) => `<circle cx="23.5" cy="27" r="7.6" fill="none" stroke="${m}" stroke-width="5"/><path d="M31 27h14M40.5 27v7M45 27v5" fill="none" stroke="${m}" stroke-width="4.8" stroke-linecap="round"/>`,
      SOCKET,
    ],
  }),
  // a job runner: a queue of three jobs
  queue: () => ({
    layers: [(m) => `<rect x="17" y="13.5" width="30" height="7" rx="2.5" fill="${m}"/><rect x="17" y="23.5" width="30" height="7" rx="2.5" fill="${m}"/><rect x="17" y="33.5" width="30" height="7" rx="2.5" fill="${m}"/>`, SOCKET],
  }),
  // the browser: a window
  window: () => ({
    layers: [(m) => `<rect x="15" y="14" width="34" height="27" rx="4" fill="${m}"/>`, SOCKET],
    marks: ink('M15.5 20.5h33M19 17.3h.1M22 17.3h.1M25 17.3h.1'),
  }),
};

// The hosts: id, name, language or kind, the two tile colours, the glyph and its argument.
// The colours keep the hue of the host. They are not its brand colours.
const HOSTS = Object.fromEntries(
  [
    ['rails', 'Rails', 'Ruby', '#ef4444', '#991b1b', 'mono', 'Ra'],
    ['django', 'Django', 'Python', '#16a34a', '#14532d', 'mono', 'Dj'],
    ['fastapi', 'FastAPI', 'Python', '#14b8a6', '#115e59', 'mono', 'Fa'],
    ['flask', 'Flask', 'Python', '#64748b', '#1e293b', 'mono', 'Fl'],
    ['python', 'Python', 'Python', '#3b82f6', '#1e3a8a', 'mono', 'Py'],
    ['laravel', 'Laravel', 'PHP', '#f97316', '#b91c1c', 'mono', 'La'],
    ['symfony', 'Symfony', 'PHP', '#52525b', '#18181b', 'mono', 'Sf'],
    ['node', 'Node', 'Node', '#65a30d', '#365314', 'mono', 'Nd'],
    ['express', 'Express', 'Node', '#71717a', '#27272a', 'mono', 'Ex'],
    ['fastify', 'Fastify', 'Node', '#475569', '#0f172a', 'mono', 'Fy'],
    ['hono', 'Hono', 'Node', '#fb923c', '#c2410c', 'mono', 'Ho'],
    ['koa', 'Koa', 'Node', '#78716c', '#292524', 'mono', 'Ko'],
    ['nestjs', 'NestJS', 'Node', '#f43f5e', '#9f1239', 'mono', 'Ne'],
    ['nextjs', 'Next.js', 'Node', '#3f3f46', '#09090b', 'mono', 'Nx'],
    ['remix', 'Remix', 'Node', '#3b82f6', '#1e3a8a', 'mono', 'Rx'],
    ['spring', 'Spring Boot', 'Java', '#84cc16', '#3f6212', 'mono', 'Sb'],
    ['aspnet', 'ASP.NET Core', '.NET', '#8b5cf6', '#4c1d95', 'mono', '.N'],
    ['go', 'Go net/http', 'Go', '#22d3ee', '#0e7490', 'mono', 'Go'],
    ['echo', 'Echo', 'Go', '#06b6d4', '#155e75', 'mono', 'Ec'],
    ['gin', 'Gin', 'Go', '#0ea5e9', '#075985', 'mono', 'Gi'],
    ['sidekiq', 'Sidekiq', 'Job runner', '#e11d48', '#881337', 'queue'],
    ['celery', 'Celery', 'Job runner', '#a3e635', '#4d7c0f', 'queue'],
    ['postgres', 'Postgres', 'Database', '#3b82f6', '#1e40af', 'db'],
    ['postgrest', 'PostgREST', 'Database', '#0ea5e9', '#075985', 'db'],
    ['redis', 'Redis', 'Store', '#ef4444', '#7f1d1d', 'db'],
    ['activerecord', 'ActiveRecord', 'Store', '#dc2626', '#7f1d1d', 'db'],
    ['efcore', 'EF Core', 'Store', '#a855f7', '#581c87', 'db'],
    ['meilisearch', 'Meilisearch', 'Search engine', '#ec4899', '#9d174d', 'lens'],
    ['typesense', 'Typesense', 'Search engine', '#d946ef', '#86198f', 'lens'],
    ['elasticsearch', 'Elasticsearch', 'Search engine', '#eab308', '#a16207', 'lens'],
    ['algolia', 'Algolia', 'Search engine', '#6366f1', '#3730a3', 'lens'],
    ['pinecone', 'Pinecone', 'Search engine', '#10b981', '#065f46', 'lens'],
    ['local', 'In the browser', 'Search engine', '#94a3b8', '#475569', 'window'],
  ].map(([id, name, lang, a, b, glyph, arg]) => {
    const spec = GLYPHS[glyph](arg);
    const svg = gem({
      title: name,
      light: [a, b, mix(b, -0.55)],
      dark: [mix(a, 0.15), mix(b, 0.12), mix(b, -0.45)],
      tint: mix(a, 0.85),
      ...spec,
    });
    return [id, { id, name, lang, glyph, svg, src: `wb-gem:${id}` }];
  }),
);

// The gems of the tools, from ember-workbench/images/logos/.
// A mark that page() turns into one copy of the file for each page.
const LOGO = (slug) => `wb-logo:${slug}`;
const logoFile = (slug) =>
  readFileSync(new URL(slug === '_wb' ? '../../../../../images/logo.svg' : `../../../../../images/logos/${slug}.svg`, import.meta.url), 'utf8');

// ---------------------------------------------------------------------------------------------
// The data of two tools, in the form of workbench-works-on.json (#data-api of the PRD).
// The versions are the registry versions of 2026-12-12. A package with no version is not
// released: the gem gets the "Next release" badge.
const REG = {
  rubygems: { name: 'RubyGems', url: (p) => `https://rubygems.org/gems/${p}` },
  pypi: { name: 'PyPI', url: (p) => `https://pypi.org/project/${p}/` },
  packagist: { name: 'Packagist', url: (p) => `https://packagist.org/packages/${p}` },
  npm: { name: 'npm', url: (p) => `https://www.npmjs.com/package/${p}` },
  maven: { name: 'Maven Central', url: (p) => `https://central.sonatype.com/search?q=${p}` },
  nuget: { name: 'NuGet', url: (p) => `https://www.nuget.org/packages/${p}` },
  go: { name: 'pkg.go.dev', url: (p) => `https://pkg.go.dev/${p}` },
};

const SCRIBE = {
  tool: 'scribe',
  name: 'Scribe',
  tint: ['#4338ca', '#818cf8'],
  heading: 'Server packages for Rails, Django, FastAPI, Laravel and Node',
  lead: 'The server lists the permitted commands, gives the options of each step and runs the commands. It logs each write for undo and redo. One conformance suite checks the six servers over HTTP.',
  nav: ['Search', 'Palette', 'Servers', 'Guide', 'GitHub'],
  shelves: [
    {
      label: 'Command servers',
      hosts: [
        {
          host: 'rails',
          package: 'scribe-rails',
          registry: 'rubygems',
          version: '1.0.0',
          install: 'bundle add scribe-rails',
          note: 'The command server, the command log with undo and redo, and a policy hook.',
          lang: 'ruby',
          snippet: `class RenameNote < Scribe::Command
  id "note.rename"
  title "Rename the note"
  needs :note
  undoable
  policy NotePolicy, :update?

  def call
    note = Note.find(context["note"])
    check_version!(note) # If-Match
    note.update!(title: arguments["title"])
  end
end`,
        },
        {
          host: 'django',
          package: 'scribe-django',
          registry: 'pypi',
          version: '1.0.0',
          install: 'pip install scribe-django',
          note: 'The command server and the command log for Django, with the @command decorator.',
          lang: 'python',
          snippet: `@command("note.rename", "Rename the note", needs=["note"], undoable=True,
         arguments={"type": "object", "properties": {"title": TITLE}, "required": ["title"]})
def rename(ctx: RunContext) -> None:
    note = Note.objects.get(pk=ctx.context["note"])
    check_version(note)
    before = snapshot(note)
    note.title = ctx.args["title"]
    note.save()
    record(note, before, snapshot(note))`,
        },
        {
          host: 'fastapi',
          package: 'scribe-fastapi',
          registry: 'pypi',
          version: '1.0.0',
          install: 'pip install scribe-fastapi',
          note: 'The command router and the command log for FastAPI. It has the same decorator as Django.',
          lang: 'python',
          snippet: `@command("note.rename", "Rename the note", needs=["note"], undoable=True)
def rename(ctx: RunContext) -> None:
    note = ctx.session.get(Note, ctx.context["note"])
    check_version(note)
    note.title = ctx.args["title"]`,
        },
        {
          host: 'laravel',
          package: 'joegaudet/scribe-laravel',
          registry: 'packagist',
          version: 'v1.0.0',
          install: 'composer require joegaudet/scribe-laravel',
          note: 'A command class and a service provider. The routes go below /scribe.',
          lang: 'php',
          snippet: `final class RenameNote extends Command
{
    public string $id = 'note.rename';
    public string $title = 'Rename the note';
    public array $needs = ['note'];
    public bool $undoable = true;
}`,
        },
        {
          host: 'express',
          package: '@scribe-ts/express',
          registry: 'npm',
          version: '1.1.0',
          install: 'npm i @scribe-ts/server @scribe-ts/express',
          note: 'Express middleware for the Scribe routes and for logged writes.',
          lang: 'ts',
          snippet: `import { scribe, scribeErrors, scribeWrites } from '@scribe-ts/express'

app.use('/scribe', scribe(server)) // the Scribe routes
app.patch('/notes/:id', express.json(), scribeWrites(server), updateNote)
app.use(scribeErrors(server)) // a StaleError gives 409 stale`,
        },
        {
          host: 'fastify',
          package: '@scribe-ts/fastify',
          registry: 'npm',
          version: '1.1.0',
          install: 'npm i @scribe-ts/server @scribe-ts/fastify',
          note: 'Fastify plugins for the Scribe routes and for logged writes.',
          lang: 'ts',
          snippet: `import { scribe, scribeWrites } from '@scribe-ts/fastify'

await app.register(scribe, { server }) // the Scribe routes below /scribe
await app.register(async scope => {
  await scope.register(scribeWrites, { server })
  scope.patch('/notes/:id', updateNote)
})`,
        },
        {
          host: 'hono',
          package: '@scribe-ts/hono',
          registry: 'npm',
          version: '1.1.0',
          install: 'npm i @scribe-ts/server @scribe-ts/hono',
          note: 'Hono handlers for the Scribe routes and for logged writes.',
          lang: 'ts',
          snippet: `import { scribe, scribeWrites } from '@scribe-ts/hono'

app.all('/scribe/*', scribe(server)) // the Scribe routes
app.patch('/notes/:id', scribeWrites(server), updateNote)`,
        },
        {
          host: 'nextjs',
          package: '@scribe-ts/next',
          registry: 'npm',
          version: '1.1.0',
          install: 'npm i @scribe-ts/server @scribe-ts/next',
          note: 'Route handlers for the App Router.',
          lang: 'ts',
          snippet: `// app/scribe/[...path]/route.ts
import { scribeRoutes } from '@scribe-ts/next'
export const { GET, POST } = scribeRoutes(server)`,
        },
      ],
    },
    {
      label: 'Search engines',
      hosts: [
        {
          host: 'postgres',
          package: '@scribe-ts/postgres',
          registry: 'npm',
          version: '1.1.0',
          install: 'npm i @scribe-ts/postgres',
          note: 'Full-text search in your own database, through the search endpoint of each Scribe server.',
          lang: 'ts',
          snippet: `import { postgres } from '@scribe-ts/postgres'

export const scribe = defineScribe({
  books: postgres({ url: '/scribe' }), // the mount path of the Scribe routes
})`,
        },
        {
          host: 'meilisearch',
          package: '@scribe-ts/meilisearch',
          registry: 'npm',
          version: '1.1.0',
          install: 'npm i @scribe-ts/meilisearch',
          note: 'Text, facets, highlight, sort, filters, vector and hybrid search.',
          lang: 'ts',
          snippet: `import { meilisearch } from '@scribe-ts/meilisearch'

export const scribe = defineScribe({
  books: meilisearch({
    baseUrl: 'https://search.example.com',
    apiKey: () => fetchTenantToken(),
  }),
})`,
        },
        { host: 'typesense', package: '@scribe-ts/typesense', registry: 'npm', version: '1.1.0', install: 'npm i @scribe-ts/typesense', note: 'The Typesense adapter, with scoped search keys from the server.' },
        { host: 'elasticsearch', package: '@scribe-ts/elasticsearch', registry: 'npm', version: '1.1.0', install: 'npm i @scribe-ts/elasticsearch', note: 'The Elasticsearch adapter, through a proxy on your server.' },
        { host: 'algolia', package: '@scribe-ts/algolia', registry: 'npm', version: '1.1.0', install: 'npm i @scribe-ts/algolia', note: 'The Algolia adapter, with secured API keys.' },
        { host: 'pinecone', package: '@scribe-ts/pinecone', registry: 'npm', version: '1.1.0', install: 'npm i @scribe-ts/pinecone', note: 'Vector search with Pinecone, through a proxy on your server.' },
        { host: 'postgrest', package: '@scribe-ts/postgrest', registry: 'npm', version: '1.1.0', install: 'npm i @scribe-ts/postgrest', note: 'Full-text search through PostgREST or Supabase.' },
        { host: 'local', package: '@scribe-ts/local', registry: 'npm', version: '1.1.0', install: 'npm i @scribe-ts/local', note: 'An index in the browser, for a static site or a short list.' },
      ],
    },
  ],
};

const FORMWRIGHT = {
  tool: 'ember-formwright',
  name: 'Formwright',
  tint: ['#4f46e5', '#a5b4fc'],
  heading: 'Idempotency for Node, Rails, Python, PHP, Java, .NET and Go',
  lead: 'Each server package runs a POST or a PATCH one time for each Idempotency-Key. A second send of the same form gets the first answer. All the packages pass one set of shared vectors.',
  nav: ['Why', 'Validation', 'Idempotency', 'Controls', 'Guide', 'GitHub'],
  shelves: [
    {
      label: 'Idempotency servers',
      hosts: [
        ...['express', 'fastify', 'koa', 'nestjs', 'nextjs'].map((h) => ({
          host: h,
          package: `@ember-formwright/idempotency-${h === 'nestjs' ? 'nest' : h === 'nextjs' ? 'next' : h}`,
          registry: 'npm',
          version: '4.4.0',
          install: `npm i @ember-formwright/idempotency-${h === 'nestjs' ? 'nest' : h === 'nextjs' ? 'next' : h}`,
          note: 'Runs each POST and PATCH of the app one time for each key.',
        })),
        { host: 'rails', package: 'formwright-idempotency', registry: 'rubygems', version: '0.1.0', install: 'bundle add formwright-idempotency', note: 'A Rack middleware and a Railtie.' },
        { host: 'django', package: 'formwright-idempotency', registry: 'pypi', version: '0.1.0', install: 'pip install formwright-idempotency', note: 'Django middleware, in the shared Python package.' },
        { host: 'fastapi', package: 'formwright-idempotency', registry: 'pypi', version: '0.1.0', install: 'pip install formwright-idempotency', note: 'ASGI middleware for FastAPI and Starlette.' },
        { host: 'flask', package: 'formwright-idempotency', registry: 'pypi', version: '0.1.0', install: 'pip install formwright-idempotency', note: 'A Flask extension, in the shared Python package.' },
        { host: 'laravel', package: 'formwright/idempotency-laravel', registry: 'packagist', version: null, install: 'composer require formwright/idempotency-laravel', note: 'Laravel middleware. The package is in the repo and passes the vectors. It is not on Packagist yet.' },
        { host: 'symfony', package: 'formwright/idempotency-symfony', registry: 'packagist', version: null, install: 'composer require formwright/idempotency-symfony', note: 'A Symfony bundle. It is not on Packagist yet.' },
        { host: 'spring', package: 'formwright-idempotency-spring-boot-starter', registry: 'maven', version: null, install: 'implementation("com.joegaudet.formwright:formwright-idempotency-spring-boot-starter")', note: 'A Spring Boot starter. It is not on Maven Central yet.' },
        { host: 'aspnet', package: 'Formwright.Idempotency', registry: 'nuget', version: null, install: 'dotnet add package Formwright.Idempotency', note: 'ASP.NET Core middleware. It is not on NuGet yet.' },
        { host: 'go', package: 'github.com/joegaudet/ember-formwright/go/idempotency', registry: 'go', version: null, install: 'go get github.com/joegaudet/ember-formwright/go/idempotency', note: 'net/http middleware, with Echo and Gin adapters. The module has no tagged version yet.' },
      ],
    },
    {
      label: 'Stores',
      hosts: [
        { host: 'redis', package: 'formwright-idempotency', registry: 'rubygems', version: '0.1.0', install: 'bundle add formwright-idempotency redis', note: 'The Redis store, in each server package.' },
        { host: 'activerecord', package: 'formwright-idempotency', registry: 'rubygems', version: '0.1.0', install: 'bundle add formwright-idempotency', note: 'The ActiveRecord store, with its migration.' },
        { host: 'efcore', package: 'Formwright.Idempotency.EntityFrameworkCore', registry: 'nuget', version: null, install: 'dotnet add package Formwright.Idempotency.EntityFrameworkCore', note: 'The EF Core store. It is not on NuGet yet.' },
      ],
    },
  ],
};

const TOOLS = { scribe: SCRIBE, formwright: FORMWRIGHT };

// ---------------------------------------------------------------------------------------------
// The hub: the server shelf of each tool that has a works-on file. ! marks "Next release".
const HUB = [
  { id: 'benchdog', name: 'Benchdog', kind: 'Apps', tint: '#4ade80', tag: null, text: 'Feature flags, experiments, observability and authorization that you host. An Ember addon, a dashboard and server packages.', hosts: ['express', 'fastify', 'hono', 'nestjs', 'nextjs', 'remix', 'rails', 'django', 'fastapi!', 'flask'], more: 21, rails: 'benchdog-rails' },
  { id: 'dovetail', name: 'Dovetail', kind: 'Libraries · Sync', tint: '#22d3ee', tag: null, text: 'Real-time sync, co-editing, presence and notifications for Ember. A Node server and a Rails gem.', hosts: ['node', 'rails'], more: 5, rails: 'dovetail-rails' },
  { id: 'ember-formwright', name: 'Formwright', kind: 'Libraries · Components and forms', tint: '#a5b4fc', tag: null, text: 'Forms with validation, nested saves and idempotent submits. Server packages in seven languages.', hosts: ['express', 'fastify', 'koa', 'nestjs', 'nextjs', 'rails', 'django', 'fastapi', 'flask', 'laravel!', 'symfony!', 'spring!', 'aspnet!', 'go!'], more: 3, rails: 'formwright-idempotency' },
  { id: 'ember-lattice', name: 'Lattice', kind: 'Libraries · Components and forms', tint: '#e879f9', tag: null, text: 'Lists, feeds, tables, boards and spreadsheets from one engine. Server packages for Node, Rails and Python.', hosts: ['node', 'rails', 'python'], more: 2, rails: 'lattice-grid' },
  { id: 'foreman', name: 'Foreman', kind: 'Libraries · AI agents', tint: '#60a5fa', tag: null, text: 'Agents in your Ember app: chat, voice, skills and tools, with a server for Node, Rails and FastAPI.', hosts: ['node', 'rails', 'fastapi'], more: 4, rails: 'foreman-rails' },
  { id: 'scribe', name: 'Scribe', kind: 'Libraries · Search and commands', tint: '#818cf8', tag: null, text: 'Search and a command palette for Ember. Command servers for Rails, Django, FastAPI, Laravel and Node.', hosts: ['rails', 'django', 'fastapi', 'laravel', 'express', 'fastify', 'hono', 'nextjs'], more: 8, rails: 'scribe-rails' },
  { id: 'till', name: 'Till', kind: 'Tooling', tint: '#facc15', tag: null, text: 'Typed config and secrets for each host, from one manifest. Stores for AWS, GCP, Azure, Vault and 1Password.', hosts: ['node', 'nextjs', 'rails', 'django'], more: 7, rails: 'till-rails' },
];

// The filter row: each framework that a tool works on, by language.
const FILTER = [
  ['Ruby', ['rails']],
  ['Python', ['django', 'fastapi', 'flask', 'python']],
  ['PHP', ['laravel', 'symfony']],
  ['Node', ['node', 'express', 'fastify', 'hono', 'koa', 'nestjs', 'nextjs', 'remix']],
  ['Java', ['spring']],
  ['.NET', ['aspnet']],
  ['Go', ['go']],
];
const countOf = (h) => HUB.filter((t) => t.hosts.some((x) => x.replace('!', '') === h)).length;

// ---------------------------------------------------------------------------------------------
// Shared pieces.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const img = (h, size, extra = '') => `<img src="${HOSTS[h].src}" alt="" width="${size}" height="${size}"${extra}>`;

const BASE_CSS = `
.framed .prev{display:none}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;line-height:1.5;-webkit-font-smoothing:antialiased}
:root{--mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;--amber:#fbbf24}
body[data-theme=dark]{--bg:#13171f;--surface:#181c25;--surface-2:#1c212c;--line:rgb(255 255 255/.1);--line-strong:rgb(255 255 255/.18);--text:#e2e8f0;--strong:#f8fafc;--muted:#94a3b8;--code:#0b0b14;color-scheme:dark}
body[data-theme=light]{--bg:#fff;--surface:#fff;--surface-2:#f8fafc;--line:#e5e7eb;--line-strong:#d1d5db;--text:#1f2937;--strong:#0f172a;--muted:#64748b;--code:#0b0b14;color-scheme:light}
body{background:var(--bg);color:var(--text)}
a{color:var(--tint)}
code{font-family:var(--mono);font-size:.875em}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.site-nav{position:sticky;top:0;z-index:5;background:#0b0b14;border-bottom:1px solid rgb(255 255 255/.12);color-scheme:dark}
.site-nav .in{max-width:1200px;margin:auto;padding:0 24px;min-height:56px;display:flex;align-items:center;justify-content:space-between;gap:16px}
.site-nav .brand{display:flex;align-items:center;gap:10px;color:#f8fafc;font-size:17px;font-weight:800;letter-spacing:-.02em;text-decoration:none;white-space:nowrap}
.site-nav ul{display:flex;gap:22px;list-style:none;margin:0;padding:0}
.site-nav ul a{color:#cbd5e1;font-size:15px;font-weight:500;text-decoration:none}
.site-nav ul a[aria-current]{color:#f8fafc}
@media (max-width:575px){html:not(.zoomed) .site-nav ul a{font-size:14px}html:not(.zoomed) .site-nav .wide-only{display:none}html:not(.zoomed) .site-nav ul{gap:14px}}
`;

// The mock-up state comes from the hash: #key=value&key=value. A data-set button changes one key.
const STATE_JS = `
if (self !== top) {
  // In the frame of a PRD page, show the desktop layout at a smaller scale.
  const fit = () => { const z = innerWidth >= 480 && innerWidth < 1000; document.documentElement.classList.toggle('zoomed', z); document.documentElement.style.zoom = z ? String(innerWidth / 1000) : ''; };
  document.documentElement.classList.add('framed'); fit(); addEventListener('resize', fit);
}
const state = () => Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
const setState = (patch) => { const s = { ...state(), ...patch }; history.replaceState(null, '', '#' + new URLSearchParams(s)); render(); };
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-set]'); if (!b) return;
  e.preventDefault(); const [k, v] = b.dataset.set.split(':'); setState({ [k]: v });
});
addEventListener('hashchange', () => render());
`;

// Each gem and each tool logo is in the page one time, as base64. A small script sets the
// sources, so the pages stay small.
const b64 = (svg) => Buffer.from(svg).toString('base64');
const page = (title, css, rawBody, js) => {
  const gems = [...new Set([...rawBody.matchAll(/="wb-gem:([a-z]+)"/g)].map((m) => m[1]))];
  const logos = [...new Set([...rawBody.matchAll(/="wb-logo:([\w-]+)"/g)].map((m) => m[1]))];
  const body = rawBody.replace(/(?:src|href)="wb-gem:([a-z]+)"/g, 'data-g="$1"').replace(/src="wb-logo:([\w-]+)"/g, 'data-l="$1"');
  const G = Object.fromEntries(gems.map((g) => [g, b64(HOSTS[g].svg)]));
  const L = Object.fromEntries(logos.map((l) => [l, b64(logoFile(l))]));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>${BASE_CSS}${css}</style>
</head>
${body}
<script>{const G=${JSON.stringify(G)},L=${JSON.stringify(L)},u=(s)=>'data:image/svg+xml;base64,'+s;for(const e of document.querySelectorAll('[data-g]'))e.setAttribute(e.tagName==='image'?'href':'src',u(G[e.dataset.g]));for(const e of document.querySelectorAll('[data-l]'))e.src=u(L[e.dataset.l]);}</script>
<script type="module">${STATE_JS}${js}</script>
</html>
`;
};

// ---------------------------------------------------------------------------------------------
// 1. site.html: the #servers section of a tool site, with the Works on rack and the host panel.
const statusOf = (h) =>
  h.version
    ? `<span class="wo-status ok">On ${REG[h.registry].name} · ${esc(h.version)}</span>`
    : `<span class="wo-status next">Next release</span>`;

const rack = (t) =>
  `<nav class="wo-rack" aria-label="Works on: the hosts of ${esc(t.name)}">` +
  t.shelves
    .map(
      (s) => `
    <div class="wo-shelf">
      <p class="wo-shelf-label"><span>${esc(s.label)}</span><span>${s.hosts.length}</span></p>
      <ul class="wo-gems">${s.hosts
        .map(
          (h) => `
        <li><a class="wo-gem${h.version ? '' : ' is-next'}" href="#servers-${h.host}" data-host="${h.host}">${img(h.host, 48)}<span class="wo-name">${esc(HOSTS[h.host].name)}</span>${h.version ? '' : '<span class="wo-next" aria-label="Next release">Next</span>'}</a></li>`,
        )
        .join('')}
      </ul>
    </div>`,
    )
    .join('') +
  `\n  </nav>`;

const panels = (t) =>
  t.shelves
    .flatMap((s) => s.hosts)
    .map(
      (h) => `
    <section class="wo-panel" id="servers-${h.host}" data-host="${h.host}" aria-labelledby="servers-${h.host}-title" hidden>
      <header class="wo-panel-head">
        ${img(h.host, 44)}
        <div>
          <h3 id="servers-${h.host}-title">${esc(HOSTS[h.host].name)} <span class="wo-lang">${esc(HOSTS[h.host].lang)}</span></h3>
          <p>${esc(h.note)}</p>
        </div>
        ${statusOf(h)}
      </header>
      <div class="wo-install"><code><span aria-hidden="true">$ </span>${esc(h.install)}</code><button type="button" class="wo-copy">Copy</button></div>
      ${h.snippet ? `<pre><code>${esc(h.snippet)}</code></pre>` : ''}
      <ul class="wo-links">
        <li><a href="${REG[h.registry].url(h.package)}"><code>${esc(h.package)}</code> on ${REG[h.registry].name} ↗</a></li>
        <li><a href="#">Guide: ${esc(HOSTS[h.host].name)}</a></li>
        <li class="wo-link-muted">Passes the conformance suite</li>
      </ul>
    </section>`,
    )
    .join('');

const SITE_CSS = `
main{max-width:1200px;margin:auto;padding:0 24px 64px}
.prev{padding:40px 0 8px;opacity:.45}
.prev h2{font-size:28px;margin:0 0 8px;color:var(--strong)}
.prev p{margin:0;max-width:62ch;color:var(--muted)}
.mark{display:inline-block;margin:28px 0 14px;padding:2px 10px;border:1px dashed var(--amber);border-radius:999px;color:var(--amber);font:600 11px/1.6 var(--mono);letter-spacing:.06em;text-transform:uppercase}
#servers{padding:20px 0 0}
.eyebrow{margin:0 0 6px;color:var(--tint);font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
#servers h2{margin:0 0 12px;color:var(--strong);font-size:clamp(26px,3.2vw,34px);line-height:1.2;letter-spacing:-.01em}
.section-link{margin-inline-start:.4rem;color:var(--muted);font-weight:400;text-decoration:none;opacity:0}
h2:hover>.section-link{opacity:1}
.lead{max-width:68ch;margin:0 0 24px;color:var(--text)}
.wo{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
.wo-panels{min-width:0}
@media (min-width:992px){.wo{grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);align-items:start}}
.zoomed .wo{grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);align-items:start}
.wo-rack{display:grid;gap:18px;margin:0;padding:20px;border:1px solid var(--line);border-radius:20px;background:var(--surface-2)}
.wo-shelf-label{display:flex;justify-content:space-between;margin:0 0 10px;padding-bottom:6px;border-bottom:1px solid var(--line);color:var(--tint);font:700 11px/1.4 var(--mono);letter-spacing:.14em;text-transform:uppercase}
.wo-gems{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:6px;margin:0;padding:0;list-style:none}
.wo-gem{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 4px 8px;border:1px solid transparent;border-radius:14px;color:var(--muted);font-size:13px;font-weight:600;line-height:1.2;text-align:center;text-decoration:none}
.wo-gem img{width:48px;height:48px;transition:transform .15s}
.wo-gem:hover{color:var(--strong)}
.wo-gem:hover img{transform:translateY(-2px)}
.wo-gem[aria-current=true]{border-color:color-mix(in oklab,var(--tint) 70%,transparent);background:color-mix(in oklab,var(--tint) 12%,transparent);color:var(--strong)}
.wo-gem:focus-visible{outline:2px solid var(--tint);outline-offset:2px}
.wo-gem.is-next img{opacity:.5;filter:saturate(.55)}
.wo-next{position:absolute;top:4px;right:2px;padding:0 6px;border:1px solid var(--line-strong);border-radius:999px;background:var(--surface);color:var(--muted);font-size:10px;font-weight:700;line-height:16px}
.wo-panel{padding:20px;border:1px solid var(--line);border-radius:14px;background:var(--surface)}
.wo-panel-head{display:grid;grid-template-columns:44px minmax(0,1fr);gap:4px 14px;align-items:start}
.wo-panel-head h3{margin:0;color:var(--strong);font-size:20px;line-height:1.3}
.wo-lang{margin-inline-start:6px;color:var(--muted);font-size:13px;font-weight:500}
.wo-panel-head p{margin:2px 0 0;color:var(--text);font-size:15px}
.wo-status{grid-column:2;justify-self:start;margin-top:6px;padding:1px 10px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap}
.wo-status.ok{border:1px solid color-mix(in oklab,#22c55e 55%,transparent);color:${'#16a34a'}}
body[data-theme=dark] .wo-status.ok{color:#4ade80}
.wo-status.next{border:1px solid var(--line-strong);color:var(--muted)}
.wo-install{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:16px 0 0;padding:8px 8px 8px 14px;border:1px solid var(--line);border-radius:999px;background:var(--surface-2);overflow:hidden}
.wo-install code{overflow-x:auto;white-space:nowrap;color:var(--strong)}
.wo-install code span{color:var(--tint)}
.wo-copy{flex:none;padding:4px 12px;border:1px solid var(--line-strong);border-radius:999px;background:transparent;color:var(--text);font:600 12px/1.4 system-ui,sans-serif;cursor:pointer}
.wo-panel pre{margin:12px 0 0;padding:14px 16px;border-radius:10px;background:var(--code);color:#e2e8f0;font-size:13px;line-height:1.55;overflow-x:auto}
.wo-links{display:flex;flex-wrap:wrap;gap:6px 18px;margin:14px 0 0;padding:0;list-style:none;font-size:14px}
.wo-links a{text-decoration:none;font-weight:600}
.wo-link-muted{color:var(--muted)}
.after{margin:28px 0 0;padding:16px 20px;border:1px dashed var(--line-strong);border-radius:14px;color:var(--muted);font-size:14px}
.switch{position:fixed;right:12px;bottom:12px;z-index:9;display:flex;gap:4px;padding:4px;border:1px solid var(--line-strong);border-radius:999px;background:var(--surface);font:600 12px/1 system-ui,sans-serif;box-shadow:0 6px 24px rgb(0 0 0/.25)}
.switch button{padding:6px 10px;border:0;border-radius:999px;background:transparent;color:var(--muted);cursor:pointer}
.switch button[aria-pressed=true]{background:var(--tint);color:#fff}
body[data-theme=dark] .switch button[aria-pressed=true]{color:#0b0b14}
@media (max-width:575px){html:not(.zoomed) main{padding:0 16px 56px}html:not(.zoomed) .wo-rack,html:not(.zoomed) .wo-panel{padding:14px}html:not(.zoomed) .wo-gems{grid-template-columns:repeat(auto-fill,minmax(68px,1fr))}html:not(.zoomed) .wo-gem img{width:42px;height:42px}}
`;

const siteBody = (t) => `
<div data-tool-view="${t.tool}" hidden>
<nav class="site-nav" aria-label="${esc(t.name)}"><div class="in">
  <a class="brand" href="#"><img src="${LOGO(t.tool)}" alt="" width="28" height="28">${esc(t.name)}</a>
  <ul>${t.nav.map((n, i) => `<li${i > 2 && i < t.nav.length - 1 ? ' class="wide-only"' : ''}><a href="#"${/Servers|Idempotency/.test(n) ? ' aria-current="true"' : ''}>${n}</a></li>`).join('')}</ul>
</div></nav>
<main>
  <div class="prev" aria-hidden="true"><h2>${t.tool === 'scribe' ? 'The palette' : 'Changesets'}</h2><p>The section above stays as it is.</p></div>
  <p class="mark">New: the Works on rack at the top of #servers</p>
  <section id="servers-section" aria-labelledby="servers-h">
    <p class="eyebrow">Works on</p>
    <h2 id="servers-h">${esc(t.heading)}<a class="section-link" href="#" aria-label="Link to “${esc(t.heading)}”">#</a></h2>
    <p class="lead">${esc(t.lead)}</p>
    <div class="wo" data-works-on>
      ${rack(t)}
      <div class="wo-panels">${panels(t)}
      </div>
    </div>
    <p class="after">${t.tool === 'scribe' ? 'The rest of the section stays below: the paragraph on Node and Laravel and the link to the guide. The two code samples move into the Rails and Django panels.' : 'The rest of the section stays below: the flow of a key, the stores and the conformance table.'}</p>
  </section>
</main>
</div>`;

const SITE_JS = `
function render() {
  const s = state();
  const tool = s.tool || 'scribe';
  document.body.dataset.theme = s.theme || 'dark';
  for (const v of document.querySelectorAll('[data-tool-view]')) v.hidden = v.dataset.toolView !== (tool === 'formwright' ? 'ember-formwright' : 'scribe');
  const view = document.querySelector('[data-tool-view]:not([hidden])');
  document.body.style.setProperty('--tint', getComputedStyle(view).getPropertyValue(document.body.dataset.theme === 'dark' ? '--tint-dark' : '--tint-light'));
  const first = view.querySelector('.wo-gem').dataset.host;
  const host = view.querySelector('.wo-gem[data-host="' + s.host + '"]') ? s.host : first;
  for (const g of view.querySelectorAll('.wo-gem')) g.setAttribute('aria-current', String(g.dataset.host === host));
  for (const p of view.querySelectorAll('.wo-panel')) p.hidden = p.dataset.host !== host;
  for (const b of document.querySelectorAll('.switch [data-set]')) { const [k, v] = b.dataset.set.split(':'); b.setAttribute('aria-pressed', String((s[k] || (k === 'tool' ? 'scribe' : 'dark')) === v)); }
}
document.addEventListener('click', (e) => {
  const g = e.target.closest('.wo-gem'); if (!g) return;
  e.preventDefault(); setState({ host: g.dataset.host });
});
render();
`;

const siteHtml = page(
  'Mock-up: the Works on rack of a tool site',
  SITE_CSS +
    `[data-tool-view=scribe]{--tint-light:${SCRIBE.tint[0]};--tint-dark:${SCRIBE.tint[1]}}[data-tool-view=ember-formwright]{--tint-light:${FORMWRIGHT.tint[0]};--tint-dark:${FORMWRIGHT.tint[1]}}`,
  `<body data-theme="dark">
${siteBody(SCRIBE)}
${siteBody(FORMWRIGHT)}
<div class="switch" role="group" aria-label="Mock-up state">
  <button data-set="tool:scribe">Scribe</button><button data-set="tool:formwright">Formwright</button>
  <button data-set="theme:dark">Dark</button><button data-set="theme:light">Light</button>
</div>
</body>`,
  SITE_JS,
);

// ---------------------------------------------------------------------------------------------
// 2. hub.html: the filter, the cards with their host gems, and the backend row of the stack.
const HUB_CSS = `
body{--tint:#fb923c}
main{max-width:1200px;margin:auto;padding:0 24px 64px}
.section-head h2{margin:36px 0 4px;color:var(--strong);font-size:clamp(26px,3vw,34px);letter-spacing:-.01em}
.section-head p{margin:0 0 20px;color:var(--muted)}
.eyebrow{margin:0 0 4px;color:#fb923c;font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
.mark{display:inline-block;margin:28px 0 0;padding:2px 10px;border:1px dashed var(--amber);border-radius:999px;color:var(--amber);font:600 11px/1.6 var(--mono);letter-spacing:.06em;text-transform:uppercase}
/* the filter */
.wo-filter{display:grid;gap:10px;margin:8px 0 20px;padding:14px 16px;border:1px solid var(--line);border-radius:16px;background:var(--surface-2)}
.wo-filter-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:6px 16px}
.wo-filter-head strong{color:var(--strong);font-size:15px}
.wo-filter-head span{color:var(--muted);font-size:14px}
.wo-langs{display:flex;flex-wrap:wrap;gap:8px 18px}
.wo-lang-group{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.wo-lang-group>b{margin-inline-end:2px;color:var(--muted);font:700 10px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase}
.wo-chip{display:inline-flex;align-items:center;gap:6px;padding:3px 9px 3px 4px;border:1px solid var(--line);border-radius:999px;background:var(--surface);color:var(--text);font:600 13px/1.3 system-ui,sans-serif;cursor:pointer}
.wo-chip img{width:22px;height:22px}
.wo-chip .n{color:var(--muted);font-weight:500;font-variant-numeric:tabular-nums}
.wo-chip[aria-pressed=true]{border-color:#fb923c;background:color-mix(in oklab,#fb923c 16%,transparent);color:var(--strong)}
.wo-result{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:0;color:var(--text);font-size:14px}
.wo-result button{padding:2px 10px;border:1px solid var(--line-strong);border-radius:999px;background:transparent;color:var(--text);font:600 12px/1.6 system-ui,sans-serif;cursor:pointer}
/* the cards */
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:20px}
.card{display:flex;flex-direction:column;border:1px solid var(--line);border-top:3px solid var(--card);border-radius:16px;background:var(--surface);overflow:hidden}
.card-body{display:flex;flex-direction:column;gap:12px;flex:1;padding:18px 20px}
.card-kind{margin:0;color:var(--muted);font:700 10px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase}
.card-title{display:flex;align-items:center;gap:10px}
.card-title h4{margin:0;color:var(--strong);font-size:20px}
.card p.text{margin:0;color:var(--text);font-size:15px}
.wo-row{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin:0;padding:8px 0 0;border-top:1px solid var(--line);list-style:none}
.wo-row .lbl{margin-inline-end:6px;color:var(--muted);font:700 10px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase}
.wo-row img{width:20px;height:20px;display:block}
.wo-row li{position:relative;border-radius:6px}
.wo-row li.next img{opacity:.45;filter:saturate(.5)}
.wo-row li.hit{outline:2px solid #fb923c;outline-offset:1px}
.wo-row .more{color:var(--muted);font-size:12px;font-weight:600;margin-inline-start:4px}
.wo-pkg{margin:0;padding:6px 10px;border-radius:8px;background:color-mix(in oklab,#fb923c 12%,transparent);color:var(--text);font-size:13px}
.wo-pkg code{color:var(--strong)}
.card-links{display:flex;gap:16px;margin:auto 0 0;padding:0;list-style:none;font-size:14px;font-weight:600}
.card-links a{color:var(--card);text-decoration:none}
.hidden-note{margin:16px 0 0;color:var(--muted);font-size:14px}
/* the stack */
.stack{margin-top:24px;padding:24px;border:1px solid rgb(255 255 255/.1);border-radius:20px;background:#0b0b14;color:#f8fafc}
.stack svg{display:block;width:100%;height:auto}
.stack .base rect{fill:rgb(255 255 255/.04);stroke:rgb(255 255 255/.16)}
.stack text{fill:#e2e8f0;font:600 15px system-ui,sans-serif}
.stack text.note{fill:#94a3b8;font-size:12px;font-weight:500}
.stack .layer rect{fill:color-mix(in oklab,var(--t) 22%,#0b0b14);stroke:var(--t)}
.stack .layer text{fill:#f8fafc;font-weight:700}
.stack a.host:hover image{transform:translateY(-1px)}
.stack figcaption{margin-top:12px;color:#94a3b8;font-size:13px}
.views{position:fixed;right:12px;bottom:12px;z-index:9;display:flex;gap:4px;padding:4px;border:1px solid var(--line-strong);border-radius:999px;background:var(--surface);font:600 12px/1 system-ui,sans-serif;box-shadow:0 6px 24px rgb(0 0 0/.25)}
.views button{padding:6px 10px;border:0;border-radius:999px;background:transparent;color:var(--muted);cursor:pointer}
.views button[aria-pressed=true]{background:#fb923c;color:#0b0b14}
@media (max-width:575px){html:not(.zoomed) main{padding:0 16px 56px}html:not(.zoomed) .cards{grid-template-columns:1fr}}
`;

const chip = (h) =>
  `<button type="button" class="wo-chip" data-on="${h}" aria-pressed="false">${img(h, 22)}${esc(HOSTS[h].name)} <span class="n">${countOf(h)}</span></button>`;

const card = (t) => `
      <article class="card" data-hosts="${t.hosts.map((h) => h.replace('!', '')).join(' ')}" style="--card:${t.tint}">
        <div class="card-body">
          <p class="card-kind">${esc(t.kind)}</p>
          <div class="card-title"><img src="${LOGO(t.id)}" alt="" width="28" height="28"><h4>${esc(t.name)}</h4></div>
          <p class="text">${esc(t.text)}</p>
          <p class="wo-pkg" data-pkg hidden>Rails: <code>${esc(t.rails)}</code> · <a href="#">the Rails panel ↗</a></p>
          <ul class="wo-row" aria-label="Works on">
            <li class="lbl" aria-hidden="true">Works on</li>${t.hosts
              .map((x) => {
                const h = x.replace('!', '');
                const next = x.endsWith('!');
                return `<li data-h="${h}"${next ? ' class="next"' : ''}><img src="${HOSTS[h].src}" alt="${esc(HOSTS[h].name)}${next ? ', next release' : ''}" title="${esc(HOSTS[h].name)}${next ? ' · Next release' : ''}" width="20" height="20"></li>`;
              })
              .join('')}
            <li class="more"><a href="#">+${t.more} more</a></li>
          </ul>
          <ul class="card-links"><li><a href="#">Docs</a></li><li><a href="#">GitHub</a></li></ul>
        </div>
      </article>`;

// The bottom of the stack picture: the three base rows, with the host gems in the backend row.
const STACK_HOSTS = ['rails', 'django', 'fastapi', 'flask', 'laravel', 'node', 'nextjs', 'spring', 'aspnet', 'go'];
const stack = `
  <figure class="stack" data-view="stack">
    <svg viewBox="0 0 760 330" role="img" aria-labelledby="stack-t">
      <title id="stack-t">The base rows of the stack picture, with the hosts of the server packages</title>
      <g class="base"><rect x="0" y="0" width="540" height="64" rx="12"/><text x="270" y="38" text-anchor="middle">Your Ember app · WarpDrive or any data layer</text></g>
      <g class="base"><rect x="0" y="84" width="540" height="64" rx="12"/><text x="270" y="110" text-anchor="middle">Your contract · OpenAPI, JSON:API or GraphQL</text><text class="note" x="270" y="134" text-anchor="middle">codegen feeds WarpDrive, Millwork, Real Enums, Formwright and Harnessed</text></g>
      <g class="base"><rect x="0" y="168" width="540" height="110" rx="12"/><text x="270" y="196" text-anchor="middle">Your backend</text>
        ${STACK_HOSTS.map((h, i) => `<a class="host" href="#" aria-label="${esc(HOSTS[h].name)}: the tools that work on it"><image href="${HOSTS[h].src}" x="${46 + i * 46}" y="212" width="32" height="32"/><title>${esc(HOSTS[h].name)}</title></a>`).join('')}
        <text class="note" x="270" y="266" text-anchor="middle">Rails, Django, FastAPI, Flask, Laravel, Node, Next.js, Spring Boot, ASP.NET Core and Go</text>
      </g>
      <g class="layer" style="--t:#22d3ee"><rect x="560" y="0" width="90" height="278" rx="12"/><text transform="translate(612 139) rotate(-90)" text-anchor="middle">Dovetail</text></g>
      <g class="layer" style="--t:#4ade80"><rect x="670" y="0" width="90" height="278" rx="12"/><text transform="translate(722 139) rotate(-90)" text-anchor="middle">Benchdog</text></g>
      <text class="note" x="0" y="314">A host gem opens the Workbench page with the filter on that host, for example ?on=rails#libraries.</text>
    </svg>
    <figcaption>The bottom of “Each tool owns one layer of the app”. Today the backend row has the text “Your backend · Rails, Django or Node”.</figcaption>
  </figure>`;

const hubHtml = page(
  'Mock-up: Works on in the Workbench page',
  HUB_CSS,
  `<body data-theme="dark">
<nav class="site-nav" aria-label="Ember Workbench"><div class="in">
  <a class="brand" href="#"><img src="${LOGO_WB()}" alt="" width="28" height="28">Ember Workbench</a>
  <ul><li class="wide-only"><a href="#">How they fit</a></li><li><a href="#" aria-current="true">Libraries</a></li><li><a href="#">Apps</a></li><li class="wide-only"><a href="#">Tooling</a></li><li><a href="#">Search</a></li></ul>
</div></nav>
<main>
  <div data-view="cards">
    <p class="mark">New: the Works on filter, and the host gems on each card</p>
    <div class="section-head"><h2>Libraries for your Ember app</h2><p>Each library goes in your Ember app. The filter also finds the apps and the tooling.</p></div>
    <div class="wo-filter" role="group" aria-labelledby="wo-filter-t">
      <div class="wo-filter-head"><strong id="wo-filter-t">Works on your back end</strong><span>Choose a host to see the tools with a package for it.</span></div>
      <div class="wo-langs">${FILTER.map(([lang, hs]) => `<div class="wo-lang-group"><b>${lang}</b>${hs.map(chip).join('')}</div>`).join('')}</div>
      <p class="wo-result" data-result hidden></p>
    </div>
    <div class="cards">${HUB.map(card).join('')}
    </div>
    <p class="hidden-note" data-hidden-note hidden></p>
  </div>
  <div data-view="stack" hidden>
    <p class="mark">New: host gems in the backend row of the stack picture</p>
    ${stack}
  </div>
</main>
<div class="views" role="group" aria-label="Mock-up state">
  <button data-set="view:cards">Cards</button><button data-set="view:stack">Stack</button>
  <button data-set="on:rails">Rails</button><button data-set="on:laravel">Laravel</button><button data-set="on:">No filter</button>
</div>
</body>`,
  `
const NAMES = ${JSON.stringify(Object.fromEntries(Object.values(HOSTS).map((h) => [h.id, h.name])))};
const PKG = ${JSON.stringify(Object.fromEntries(HUB.map((t) => [t.name, t.rails])))};
function render() {
  const s = state();
  const view = s.view || 'cards';
  for (const v of document.querySelectorAll('main > [data-view]')) v.hidden = v.dataset.view !== view;
  const on = s.on || '';
  for (const c of document.querySelectorAll('.wo-chip')) c.setAttribute('aria-pressed', String(c.dataset.on === on));
  let shown = 0;
  for (const card of document.querySelectorAll('.card')) {
    const hit = !on || card.dataset.hosts.split(' ').includes(on);
    card.hidden = !hit; if (hit) shown++;
    for (const li of card.querySelectorAll('.wo-row [data-h]')) li.classList.toggle('hit', li.dataset.h === on);
    const pkg = card.querySelector('[data-pkg]'); pkg.hidden = on !== 'rails';
  }
  const r = document.querySelector('[data-result]');
  r.hidden = !on;
  if (on) r.innerHTML = '<span><strong>' + shown + ' tools</strong> have a package for ' + NAMES[on] + '. Each card shows the package.</span><button type="button" data-set="on:">Clear the filter</button>';
  const note = document.querySelector('[data-hidden-note]');
  note.hidden = !on;
  note.textContent = on ? (24 - shown) + ' other tools do not have a ' + NAMES[on] + ' package, so the filter hides them. Veneer and Truss join the filter when their sites get a works-on file.' : '';
  for (const b of document.querySelectorAll('.views [data-set]')) { const [k, v] = b.dataset.set.split(':'); b.setAttribute('aria-pressed', String(k === 'view' ? view === v : view === 'cards' && on === v)); }
}
document.addEventListener('click', (e) => { const c = e.target.closest('.wo-chip'); if (!c) return; setState({ on: c.getAttribute('aria-pressed') === 'true' ? '' : c.dataset.on }); });
render();
`,
);

// ---------------------------------------------------------------------------------------------
// 3. palette.html: the command palette of the Workbench, with the query "rails".
const RAILS_TOOLS = HUB.filter((t) => t.hosts.includes('rails')).sort((a, b) => ['scribe', 'dovetail', 'benchdog', 'foreman', 'till', 'ember-lattice', 'ember-formwright'].indexOf(a.id) - ['scribe', 'dovetail', 'benchdog', 'foreman', 'till', 'ember-lattice', 'ember-formwright'].indexOf(b.id));
const VERSIONS = { scribe: '1.0.0', dovetail: '1.0.0', benchdog: '0.1.0', foreman: '0.1.0', till: '0.1.0', 'ember-lattice': '0.2.0', 'ember-formwright': '0.1.0' };

const PAL_CSS = `
body{background:#0b0b14}
.backdrop{position:fixed;inset:0;background:radial-gradient(60rem 30rem at 70% 10%,rgb(251 146 60/.10),transparent 70%),#0b0b14}
.backdrop::after{content:"";position:absolute;inset:0;backdrop-filter:blur(3px);background:rgb(5 5 12/.55)}
.pal{position:relative;z-index:2;max-width:980px;margin:40px auto;border:1px solid rgb(255 255 255/.12);border-radius:18px;background:#12121c;color:#e2e8f0;box-shadow:0 30px 80px rgb(0 0 0/.55);overflow:hidden}
.pal-q{display:flex;align-items:center;gap:12px;padding:16px 18px;border-bottom:1px solid rgb(255 255 255/.08);font-size:19px;color:#f8fafc}
.pal-q svg{flex:none;color:#fb923c}
.pal-q kbd,.pal-foot kbd{margin-inline-start:auto;padding:2px 6px;border:1px solid rgb(255 255 255/.18);border-radius:6px;color:#94a3b8;font:600 11px/1.3 var(--mono)}
.pal-main{display:grid;grid-template-columns:330px minmax(0,1fr);min-height:470px}
.pal-list{padding:10px;border-right:1px solid rgb(255 255 255/.08);overflow:auto;max-height:520px}
.grp{margin:10px 8px 6px;color:#94a3b8;font:700 10px/1 var(--mono);letter-spacing:.14em;text-transform:uppercase;display:flex;justify-content:space-between}
.grp .new{color:#fbbf24}
.row{display:grid;grid-template-columns:26px minmax(0,1fr);gap:2px 10px;align-items:center;width:100%;padding:7px 10px;border:1px solid transparent;border-radius:10px;background:none;color:inherit;text-align:left;font:inherit;cursor:pointer}
.row img{width:26px;height:26px;grid-row:span 2}
.row b{color:#f8fafc;font-size:15px}
.row .chip{justify-self:start;max-width:100%;overflow:hidden;padding:0 8px;border:1px solid var(--c,rgb(255 255 255/.2));border-radius:999px;font-size:12.5px;line-height:20px;white-space:nowrap;text-overflow:ellipsis;color:#cbd5e1}
.row .chip code{font-size:12px;color:#f8fafc}
.row .plain{color:#94a3b8;font:12px var(--mono)}
.row[aria-selected=true]{border-color:color-mix(in oklab,var(--c) 70%,transparent);background:color-mix(in oklab,var(--c) 14%,transparent)}
mark{background:color-mix(in oklab,var(--c,#fb923c) 40%,transparent);color:#fff;border-radius:3px;padding:0 1px}
.pane{padding:20px 22px;overflow:auto;max-height:520px}
.pane-head{display:flex;align-items:center;gap:12px}
.pane-head img{width:44px;height:44px}
.pane-head h3{margin:0;color:#f8fafc;font-size:26px}
.pane-sub{margin:4px 0 14px;color:#94a3b8;font-size:14px}
.btns{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}
.btn{padding:6px 14px;border:1px solid rgb(255 255 255/.18);border-radius:999px;background:transparent;color:#f8fafc;font:600 14px/1.3 system-ui,sans-serif}
.btn.primary{border-color:transparent;background:var(--c);color:#0b0b14}
.box{padding:12px 14px;border:1px solid rgb(255 255 255/.1);border-radius:12px;background:rgb(255 255 255/.03)}
.box-t{margin:0 0 10px;color:#94a3b8;font:700 10px/1 var(--mono);letter-spacing:.14em;text-transform:uppercase;display:flex;justify-content:space-between}
table{width:100%;border-collapse:collapse;font-size:13.5px}
td{padding:6px 6px;border-top:1px solid rgb(255 255 255/.07);vertical-align:middle}
tr:first-child td{border-top:0}
td img{width:22px;height:22px;display:block}
td code{color:#f8fafc}
td .v{color:#4ade80;font-size:12px;font-weight:600}
td .cp{padding:1px 8px;border:1px solid rgb(255 255 255/.18);border-radius:999px;color:#cbd5e1;font-size:11.5px;font-weight:600;white-space:nowrap}
.inst{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:10px 0 0;padding:6px 6px 6px 12px;border:1px solid rgb(255 255 255/.12);border-radius:999px;font:13px var(--mono);color:#f8fafc}
.inst span{color:var(--c)}
.also{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:14px 0 0;color:#94a3b8;font-size:13px}
.also img{width:22px;height:22px}
.pane p.t{color:#cbd5e1;font-size:14.5px;margin:12px 0 0}
.pal-foot{display:flex;align-items:center;gap:14px;padding:10px 14px;border-top:1px solid rgb(255 255 255/.08);color:#94a3b8;font-size:13px}
.seg{display:flex;align-items:center;gap:2px;padding:3px;border:1px solid rgb(255 255 255/.12);border-radius:999px}
.seg b{padding:0 8px;font:700 10px var(--mono);letter-spacing:.12em}
.seg span{padding:3px 10px;border-radius:999px}
.seg .on{background:#fb923c;color:#0b0b14;font-weight:600}
.pal-foot .keys{margin-inline-start:auto;display:flex;gap:14px}
.pal-foot .keys kbd{margin:0 4px 0 0}
.views{position:fixed;right:12px;bottom:12px;z-index:9;display:flex;gap:4px;padding:4px;border:1px solid rgb(255 255 255/.18);border-radius:999px;background:#181c25;font:600 12px/1 system-ui,sans-serif}
.views button{padding:6px 10px;border:0;border-radius:999px;background:transparent;color:#94a3b8;cursor:pointer}
.views button[aria-pressed=true]{background:#fb923c;color:#0b0b14}
@media (max-width:760px){html:not(.zoomed) .pal{margin:0;border-radius:0}html:not(.zoomed) .pal-main{grid-template-columns:1fr}html:not(.zoomed) .pane{display:none}}
`;

const hl = (text) => esc(text).replace(/Rails/g, '<mark>Rails</mark>');
const toolRow = (t) =>
  `<button class="row" role="option" data-row="${t.id}" style="--c:${t.tint}"><img src="${LOGO(t.id)}" alt=""><b>${esc(t.name)}</b><span class="chip"><mark>Rails</mark> · <code>${esc(t.rails)}</code></span></button>`;
const otherRow = (id, name, tint, text, plain = false) =>
  `<button class="row" role="option" data-row="${id}" style="--c:${tint}"><img src="${LOGO(id)}" alt=""><b>${name}</b>${plain ? `<span class="plain">${text}</span>` : `<span class="chip">${hl(text)}</span>`}</button>`;

const hostPane = `
  <div class="pane" data-pane="host" style="--c:#ef4444">
    <div class="pane-head">${img('rails', 44)}<h3>Rails</h3></div>
    <p class="pane-sub">A host of the Workbench · Ruby · 7 tools have a package for it</p>
    <div class="btns"><span class="btn primary">Show them on the Workbench page</span><span class="btn">Copy the 7 install commands</span></div>
    <div class="box"><p class="box-t"><span>Packages for Rails</span><span>From the works-on files</span></p>
      <table><tbody>${RAILS_TOOLS.map((t) => `<tr><td><img src="${LOGO(t.id)}" alt=""></td><td><b>${esc(t.name)}</b></td><td><code>${esc(t.rails)}</code></td><td><span class="v">${VERSIONS[t.id]}</span></td><td><span class="cp">Copy install</span></td></tr>`).join('')}</tbody></table>
    </div>
    <p class="t">Veneer and Truss name Rails or Ruby on their sites. They have no works-on file yet, so they show in the tool list below the seven.</p>
  </div>`;

const scribePane = `
  <div class="pane" data-pane="scribe" style="--c:#818cf8" hidden>
    <div class="pane-head"><img src="${LOGO('scribe')}" alt=""><h3>Scribe</h3></div>
    <p class="pane-sub">Libraries · Search and commands</p>
    <div class="btns"><span class="btn primary">Open Scribe</span><span class="btn">Guide</span><span class="btn">GitHub</span></div>
    <div class="box"><p class="box-t"><span>Works on Rails</span><span>On RubyGems · 1.0.0</span></p>
      <div style="display:flex;gap:12px;align-items:center">${img('rails', 36)}<div><b style="color:#f8fafc"><code>scribe-rails</code></b><div style="color:#cbd5e1;font-size:13.5px">The command server, the command log with undo and redo, and a policy hook.</div></div></div>
      <div class="inst"><code><span>$ </span>bundle add scribe-rails</code><span class="cp" style="padding:2px 10px;border:1px solid rgb(255 255 255/.18);border-radius:999px;font:600 11.5px system-ui">Copy</span></div>
      <div class="btns" style="margin:10px 0 0"><span class="btn">Open the Rails panel · /scribe/#servers-rails</span><span class="btn">RubyGems ↗</span></div>
    </div>
    <div class="also">Also works on ${['django', 'fastapi', 'laravel', 'express', 'fastify', 'hono', 'nextjs'].map((h) => img(h, 22, ` title="${HOSTS[h].name}"`)).join('')} <span>and 8 search engines</span></div>
  </div>`;

const paletteHtml = page(
  'Mock-up: Works on in the command palette',
  PAL_CSS,
  `<body data-theme="dark">
<div class="backdrop" aria-hidden="true"></div>
<div class="pal" role="dialog" aria-label="Search the Workbench">
  <div class="pal-q"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>rails</span><kbd>esc</kbd></div>
  <div class="pal-main">
    <div class="pal-list" role="listbox" aria-label="Results">
      <div data-onpage hidden>
        <p class="grp"><span>On this page</span><span class="new">New</span></p>
        <button class="row" role="option" data-row="onpage" style="--c:#818cf8">${img('rails', 26)}<b>Works on › Rails</b><span class="chip"><code>scribe-rails</code> · the Rails panel</span></button>
      </div>
      <p class="grp"><span>Works on</span><span class="new">New</span></p>
      <button class="row" role="option" data-row="host" style="--c:#ef4444">${img('rails', 26)}<b><mark>Rails</mark></b><span class="chip">7 tools have a package for it</span></button>
      <p class="grp"><span>Tools</span><span>10</span></p>
      ${RAILS_TOOLS.map(toolRow).join('')}
      ${otherRow('veneer', 'Veneer', '#f87171', 'Server rendering from Rails, Django, Laravel, FastAPI or Node')}
      ${otherRow('truss', 'Truss', '#fdba74', 'Solvers on Node and in Ruby')}
      ${otherRow('ember-marquetry', 'Marquetry', '#2dd4bf', 'A catalog that limits the model (guard<mark>rails</mark>)')}
    </div>
    ${hostPane}
    ${scribePane}
  </div>
  <div class="pal-foot"><div class="seg"><b>DESIGN</b><span>List</span><span class="on">Preview</span><span>Bench</span></div><span>1 host and 10 tools match</span><div class="keys"><span><kbd>↑</kbd><kbd>↓</kbd>Move</span><span><kbd>↵</kbd>Open</span><span><kbd>Tab</kbd>Actions</span></div></div>
</div>
<div class="views" role="group" aria-label="Mock-up state">
  <button data-set="row:host">The host</button><button data-set="row:scribe">A tool</button><button data-set="where:hub">On the hub</button><button data-set="where:scribe">On the Scribe site</button>
</div>
</body>`,
  `
function render() {
  const s = state();
  const row = s.row || 'host';
  const where = s.where || 'hub';
  document.querySelector('[data-onpage]').hidden = where !== 'scribe';
  for (const r of document.querySelectorAll('.row')) r.setAttribute('aria-selected', String(r.dataset.row === row || (row === 'onpage' && r.dataset.row === 'onpage')));
  for (const p of document.querySelectorAll('[data-pane]')) p.hidden = p.dataset.pane !== (row === 'host' ? 'host' : 'scribe');
  for (const b of document.querySelectorAll('.views [data-set]')) { const [k, v] = b.dataset.set.split(':'); b.setAttribute('aria-pressed', String((k === 'row' ? row : where) === v)); }
}
document.addEventListener('click', (e) => { const r = e.target.closest('.row'); if (!r) return; setState({ row: r.dataset.row === 'onpage' ? 'scribe' : r.dataset.row === 'host' ? 'host' : 'scribe' }); });
render();
`,
);

function LOGO_WB() {
  return LOGO('_wb');
}

writeFileSync(new URL('site.html', import.meta.url), siteHtml);
writeFileSync(new URL('hub.html', import.meta.url), hubHtml);
writeFileSync(new URL('palette.html', import.meta.url), paletteHtml);
console.log(`site.html ${siteHtml.length} B, hub.html ${hubHtml.length} B, palette.html ${paletteHtml.length} B, ${Object.keys(HOSTS).length} host gems`);
