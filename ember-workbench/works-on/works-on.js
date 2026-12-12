// Written by ember-workbench/works-on/collect.mjs from the works-on file of each tool. Do not edit.
// HOSTS: each host that a tool uses (hosts.json of the kit). TOOLS: the entries of each tool, in the
// order of the Workbench page. `shelf` is the index of the shelf of the entry; the card shows shelf 0.
export const HOSTS = {
 "rails": {
  "name": "Rails",
  "kind": "framework",
  "language": "Ruby",
  "aliases": [
   "ruby on rails",
   "ror",
   "ruby"
  ]
 },
 "django": {
  "name": "Django",
  "kind": "framework",
  "language": "Python",
  "aliases": []
 },
 "fastapi": {
  "name": "FastAPI",
  "kind": "framework",
  "language": "Python",
  "aliases": [
   "starlette",
   "asgi"
  ]
 },
 "flask": {
  "name": "Flask",
  "kind": "framework",
  "language": "Python",
  "aliases": [
   "wsgi"
  ]
 },
 "laravel": {
  "name": "Laravel",
  "kind": "framework",
  "language": "PHP",
  "aliases": [
   "php"
  ]
 },
 "symfony": {
  "name": "Symfony",
  "kind": "framework",
  "language": "PHP",
  "aliases": []
 },
 "node": {
  "name": "Node",
  "kind": "runtime",
  "language": "Node",
  "aliases": [
   "node.js",
   "nodejs"
  ]
 },
 "express": {
  "name": "Express",
  "kind": "framework",
  "language": "Node",
  "aliases": [
   "express.js",
   "expressjs"
  ]
 },
 "fastify": {
  "name": "Fastify",
  "kind": "framework",
  "language": "Node",
  "aliases": []
 },
 "hono": {
  "name": "Hono",
  "kind": "framework",
  "language": "Node",
  "aliases": []
 },
 "koa": {
  "name": "Koa",
  "kind": "framework",
  "language": "Node",
  "aliases": []
 },
 "nestjs": {
  "name": "NestJS",
  "kind": "framework",
  "language": "Node",
  "aliases": [
   "nest"
  ]
 },
 "nextjs": {
  "name": "Next.js",
  "kind": "framework",
  "language": "Node",
  "aliases": [
   "next",
   "nextjs"
  ]
 },
 "remix": {
  "name": "Remix",
  "kind": "framework",
  "language": "Node",
  "aliases": [
   "react router"
  ]
 },
 "vite": {
  "name": "Vite",
  "kind": "runtime",
  "language": "Node",
  "aliases": []
 },
 "edge": {
  "name": "Edge runtimes",
  "kind": "runtime",
  "language": "Node",
  "aliases": [
   "edge",
   "cloudflare workers",
   "workers",
   "vercel edge"
  ]
 },
 "spring": {
  "name": "Spring Boot",
  "kind": "framework",
  "language": "Java",
  "aliases": [
   "spring",
   "java"
  ]
 },
 "aspnet": {
  "name": "ASP.NET Core",
  "kind": "framework",
  "language": ".NET",
  "aliases": [
   "asp.net",
   ".net",
   "dotnet",
   "c#"
  ]
 },
 "go": {
  "name": "Go",
  "kind": "framework",
  "language": "Go",
  "aliases": [
   "golang",
   "net/http",
   "echo",
   "gin"
  ]
 },
 "sidekiq": {
  "name": "Sidekiq",
  "kind": "job-runner",
  "language": "Ruby",
  "aliases": []
 },
 "celery": {
  "name": "Celery",
  "kind": "job-runner",
  "language": "Python",
  "aliases": []
 },
 "postgres": {
  "name": "Postgres",
  "kind": "database",
  "language": null,
  "aliases": [
   "postgresql",
   "pg"
  ]
 },
 "postgrest": {
  "name": "PostgREST",
  "kind": "database",
  "language": null,
  "aliases": []
 },
 "mysql": {
  "name": "MySQL",
  "kind": "database",
  "language": null,
  "aliases": []
 },
 "sqlite": {
  "name": "SQLite",
  "kind": "database",
  "language": null,
  "aliases": [
   "pglite"
  ]
 },
 "neon": {
  "name": "Neon",
  "kind": "database",
  "language": null,
  "aliases": []
 },
 "redis": {
  "name": "Redis",
  "kind": "database",
  "language": null,
  "aliases": [
   "valkey"
  ]
 },
 "activerecord": {
  "name": "Active Record",
  "kind": "orm",
  "language": "Ruby",
  "aliases": [
   "activerecord"
  ]
 },
 "efcore": {
  "name": "Entity Framework Core",
  "kind": "orm",
  "language": ".NET",
  "aliases": [
   "ef core",
   "entity framework"
  ]
 },
 "sqlalchemy": {
  "name": "SQLAlchemy",
  "kind": "orm",
  "language": "Python",
  "aliases": []
 },
 "prisma": {
  "name": "Prisma",
  "kind": "orm",
  "language": "Node",
  "aliases": []
 },
 "kysely": {
  "name": "Kysely",
  "kind": "orm",
  "language": "Node",
  "aliases": []
 },
 "drizzle": {
  "name": "Drizzle",
  "kind": "orm",
  "language": "Node",
  "aliases": [
   "drizzle orm"
  ]
 },
 "meilisearch": {
  "name": "Meilisearch",
  "kind": "search-engine",
  "language": null,
  "aliases": [
   "meili"
  ]
 },
 "typesense": {
  "name": "Typesense",
  "kind": "search-engine",
  "language": null,
  "aliases": []
 },
 "elasticsearch": {
  "name": "Elasticsearch",
  "kind": "search-engine",
  "language": null,
  "aliases": [
   "elastic"
  ]
 },
 "algolia": {
  "name": "Algolia",
  "kind": "search-engine",
  "language": null,
  "aliases": []
 },
 "pinecone": {
  "name": "Pinecone",
  "kind": "search-engine",
  "language": null,
  "aliases": []
 },
 "browser": {
  "name": "In the browser",
  "kind": "browser",
  "language": null,
  "aliases": [
   "local",
   "webllm"
  ]
 },
 "auth0": {
  "name": "Auth0",
  "kind": "identity",
  "language": null,
  "aliases": []
 },
 "clerk": {
  "name": "Clerk",
  "kind": "identity",
  "language": null,
  "aliases": []
 },
 "workos": {
  "name": "WorkOS",
  "kind": "identity",
  "language": null,
  "aliases": []
 },
 "oidc": {
  "name": "OpenID Connect",
  "kind": "identity",
  "language": null,
  "aliases": [
   "oidc",
   "openid"
  ]
 },
 "firebase": {
  "name": "Firebase",
  "kind": "platform",
  "language": null,
  "aliases": []
 },
 "supabase": {
  "name": "Supabase",
  "kind": "platform",
  "language": null,
  "aliases": []
 },
 "aws": {
  "name": "AWS",
  "kind": "cloud",
  "language": null,
  "aliases": [
   "amazon web services",
   "secrets manager"
  ]
 },
 "gcp": {
  "name": "Google Cloud",
  "kind": "cloud",
  "language": null,
  "aliases": [
   "gcp",
   "secret manager"
  ]
 },
 "azure": {
  "name": "Azure",
  "kind": "cloud",
  "language": null,
  "aliases": [
   "key vault"
  ]
 },
 "vault": {
  "name": "Vault",
  "kind": "secret-store",
  "language": null,
  "aliases": [
   "hashicorp vault"
  ]
 },
 "1password": {
  "name": "1Password",
  "kind": "secret-store",
  "language": null,
  "aliases": []
 },
 "casbin": {
  "name": "Casbin",
  "kind": "policy-engine",
  "language": null,
  "aliases": []
 },
 "opa": {
  "name": "Open Policy Agent",
  "kind": "policy-engine",
  "language": null,
  "aliases": [
   "opa",
   "rego"
  ]
 },
 "cerbos": {
  "name": "Cerbos",
  "kind": "policy-engine",
  "language": null,
  "aliases": []
 },
 "openfga": {
  "name": "OpenFGA",
  "kind": "policy-engine",
  "language": null,
  "aliases": []
 },
 "otel": {
  "name": "OpenTelemetry",
  "kind": "telemetry",
  "language": null,
  "aliases": [
   "otel",
   "tracing"
  ]
 },
 "openfeature": {
  "name": "OpenFeature",
  "kind": "flags",
  "language": null,
  "aliases": []
 },
 "flipper": {
  "name": "Flipper",
  "kind": "flags",
  "language": "Ruby",
  "aliases": []
 },
 "hocuspocus": {
  "name": "Hocuspocus",
  "kind": "realtime",
  "language": null,
  "aliases": []
 },
 "liveblocks": {
  "name": "Liveblocks",
  "kind": "realtime",
  "language": null,
  "aliases": []
 },
 "partykit": {
  "name": "PartyKit",
  "kind": "realtime",
  "language": null,
  "aliases": []
 },
 "anthropic": {
  "name": "Anthropic",
  "kind": "model-provider",
  "language": null,
  "aliases": [
   "claude"
  ]
 },
 "openai": {
  "name": "OpenAI",
  "kind": "model-provider",
  "language": null,
  "aliases": [
   "gpt"
  ]
 },
 "ollama": {
  "name": "Ollama",
  "kind": "model-provider",
  "language": null,
  "aliases": []
 }
};

export const TOOLS = {
 "ember-formwright": {
  "site": "https://ember-workbench.dev/formwright/",
  "entries": [
   {
    "host": "express",
    "package": "@ember-formwright/idempotency-express",
    "registry": "npm",
    "version": "4.4.0",
    "install": "npm install @ember-formwright/idempotency-express",
    "shelf": 0
   },
   {
    "host": "fastify",
    "package": "@ember-formwright/idempotency-fastify",
    "registry": "npm",
    "version": "4.4.0",
    "install": "npm install @ember-formwright/idempotency-fastify",
    "shelf": 0
   },
   {
    "host": "koa",
    "package": "@ember-formwright/idempotency-koa",
    "registry": "npm",
    "version": "4.4.0",
    "install": "npm install @ember-formwright/idempotency-koa",
    "shelf": 0
   },
   {
    "host": "nestjs",
    "package": "@ember-formwright/idempotency-nest",
    "registry": "npm",
    "version": "4.4.0",
    "install": "npm install @ember-formwright/idempotency-nest",
    "shelf": 0
   },
   {
    "host": "nextjs",
    "package": "@ember-formwright/idempotency-next",
    "registry": "npm",
    "version": "4.4.0",
    "install": "npm install @ember-formwright/idempotency-next",
    "shelf": 0
   },
   {
    "host": "hono",
    "package": "@ember-formwright/idempotency",
    "registry": "npm",
    "version": "4.4.0",
    "install": "npm install @ember-formwright/idempotency",
    "shelf": 0
   },
   {
    "host": "edge",
    "package": "@ember-formwright/idempotency",
    "registry": "npm",
    "version": "4.4.0",
    "install": "npm install @ember-formwright/idempotency",
    "shelf": 0
   },
   {
    "host": "rails",
    "package": "formwright-idempotency",
    "registry": "rubygems",
    "version": "0.1.0",
    "install": "bundle add formwright-idempotency",
    "shelf": 1
   },
   {
    "host": "django",
    "package": "formwright-idempotency",
    "registry": "pypi",
    "version": "0.1.0",
    "install": "pip install \"formwright-idempotency[django,redis]\"",
    "shelf": 1
   },
   {
    "host": "fastapi",
    "package": "formwright-idempotency",
    "registry": "pypi",
    "version": "0.1.0",
    "install": "pip install formwright-idempotency",
    "shelf": 1
   },
   {
    "host": "flask",
    "package": "formwright-idempotency",
    "registry": "pypi",
    "version": "0.1.0",
    "install": "pip install formwright-idempotency",
    "shelf": 1
   },
   {
    "host": "laravel",
    "package": "formwright/idempotency-laravel",
    "registry": "packagist",
    "version": null,
    "install": "composer require formwright/idempotency-laravel",
    "shelf": 1
   },
   {
    "host": "symfony",
    "package": "formwright/idempotency-symfony",
    "registry": "packagist",
    "version": null,
    "install": "composer require formwright/idempotency-symfony",
    "shelf": 1
   },
   {
    "host": "spring",
    "package": "com.joegaudet.formwright:formwright-idempotency-spring-boot-starter",
    "registry": "maven",
    "version": null,
    "install": "implementation(\"com.joegaudet.formwright:formwright-idempotency-spring-boot-starter:0.1.0\")",
    "shelf": 1
   },
   {
    "host": "aspnet",
    "package": "Formwright.Idempotency",
    "registry": "nuget",
    "version": null,
    "install": "dotnet add package Formwright.Idempotency",
    "shelf": 1
   },
   {
    "host": "go",
    "package": "github.com/joegaudet/ember-formwright/go/idempotency",
    "registry": "go",
    "version": null,
    "install": "go get github.com/joegaudet/ember-formwright/go/idempotency",
    "shelf": 1
   },
   {
    "host": "redis",
    "package": "@ember-formwright/idempotency",
    "registry": "npm",
    "version": "4.4.0",
    "install": "npm install @ember-formwright/idempotency redis",
    "shelf": 2
   },
   {
    "host": "postgres",
    "package": "@ember-formwright/idempotency",
    "registry": "npm",
    "version": "4.4.0",
    "install": "npm install @ember-formwright/idempotency pg",
    "shelf": 2
   },
   {
    "host": "mysql",
    "package": "@ember-formwright/idempotency",
    "registry": "npm",
    "version": "4.4.0",
    "install": "npm install @ember-formwright/idempotency mysql2",
    "shelf": 2
   },
   {
    "host": "activerecord",
    "package": "formwright-idempotency",
    "registry": "rubygems",
    "version": "0.1.0",
    "install": "bundle add formwright-idempotency",
    "shelf": 2
   },
   {
    "host": "sqlalchemy",
    "package": "formwright-idempotency",
    "registry": "pypi",
    "version": "0.1.0",
    "install": "pip install \"formwright-idempotency[sqlalchemy]\"",
    "shelf": 2
   },
   {
    "host": "efcore",
    "package": "Formwright.Idempotency.EntityFrameworkCore",
    "registry": "nuget",
    "version": null,
    "install": "dotnet add package Formwright.Idempotency.EntityFrameworkCore",
    "shelf": 2
   }
  ]
 },
 "ember-lattice": {
  "site": "https://ember-workbench.dev/lattice/",
  "entries": [
   {
    "host": "node",
    "package": "@ember-lattice/server",
    "registry": "npm",
    "version": "1.4.1",
    "install": "pnpm add @ember-lattice/server @ember-lattice/protocol kysely",
    "shelf": 0
   },
   {
    "host": "rails",
    "package": "lattice-grid",
    "registry": "rubygems",
    "version": "0.2.0",
    "install": "bundle add lattice-grid",
    "shelf": 0
   },
   {
    "host": "kysely",
    "package": "@ember-lattice/server",
    "registry": "npm",
    "version": "1.4.1",
    "install": "pnpm add @ember-lattice/server @ember-lattice/protocol kysely",
    "shelf": 1
   },
   {
    "host": "activerecord",
    "package": "lattice-grid",
    "registry": "rubygems",
    "version": "0.2.0",
    "install": "bundle add lattice-grid",
    "shelf": 1
   },
   {
    "host": "sqlalchemy",
    "package": "lattice-grid",
    "registry": "pypi",
    "version": "0.2.0",
    "install": "pip install \"lattice-grid[sqlalchemy]\"",
    "shelf": 1
   },
   {
    "host": "postgres",
    "package": "@ember-lattice/server",
    "registry": "npm",
    "version": "1.4.1",
    "install": "pnpm add @ember-lattice/server @ember-lattice/protocol kysely pg",
    "shelf": 2
   },
   {
    "host": "mysql",
    "package": "@ember-lattice/server",
    "registry": "npm",
    "version": "1.4.1",
    "install": "pnpm add @ember-lattice/server @ember-lattice/protocol kysely",
    "shelf": 2
   },
   {
    "host": "sqlite",
    "package": "@ember-lattice/server",
    "registry": "npm",
    "version": "1.4.1",
    "install": "pnpm add @ember-lattice/server @ember-lattice/protocol kysely better-sqlite3",
    "shelf": 2
   }
  ]
 },
 "dovetail": {
  "site": "https://ember-workbench.dev/dovetail/",
  "entries": [
   {
    "host": "rails",
    "package": "dovetail-rails",
    "registry": "rubygems",
    "version": "1.0.0",
    "install": "bundle add dovetail-rails",
    "shelf": 0
   },
   {
    "host": "node",
    "package": "@dovetail-ts/server",
    "registry": "npm",
    "version": "2.1.0",
    "install": "pnpm add @dovetail-ts/server",
    "shelf": 0
   },
   {
    "host": "hocuspocus",
    "package": "@dovetail-ts/hocuspocus",
    "registry": "npm",
    "version": "2.1.0",
    "install": "pnpm add @dovetail-ts/hocuspocus",
    "shelf": 1
   },
   {
    "host": "liveblocks",
    "package": "@dovetail-ts/liveblocks",
    "registry": "npm",
    "version": "2.1.0",
    "install": "pnpm add @dovetail-ts/liveblocks",
    "shelf": 1
   },
   {
    "host": "partykit",
    "package": "@dovetail-ts/partykit",
    "registry": "npm",
    "version": "2.1.0",
    "install": "pnpm add @dovetail-ts/partykit",
    "shelf": 1
   },
   {
    "host": "supabase",
    "package": "@dovetail-ts/supabase",
    "registry": "npm",
    "version": "2.1.0",
    "install": "pnpm add @dovetail-ts/supabase",
    "shelf": 1
   },
   {
    "host": "neon",
    "package": "@dovetail-ts/neon",
    "registry": "npm",
    "version": null,
    "install": "pnpm add @dovetail-ts/neon",
    "shelf": 1
   }
  ]
 },
 "scribe": {
  "site": "https://ember-workbench.dev/scribe/",
  "entries": [
   {
    "host": "rails",
    "package": "scribe-rails",
    "registry": "rubygems",
    "version": "1.0.0",
    "install": "bundle add scribe-rails",
    "shelf": 0
   },
   {
    "host": "django",
    "package": "scribe-django",
    "registry": "pypi",
    "version": "1.0.0",
    "install": "pip install scribe-django",
    "shelf": 0
   },
   {
    "host": "fastapi",
    "package": "scribe-fastapi",
    "registry": "pypi",
    "version": "1.0.0",
    "install": "pip install scribe-fastapi",
    "shelf": 0
   },
   {
    "host": "laravel",
    "package": "joegaudet/scribe-laravel",
    "registry": "packagist",
    "version": "v1.0.0",
    "install": "composer require joegaudet/scribe-laravel",
    "shelf": 0
   },
   {
    "host": "express",
    "package": "@scribe-ts/express",
    "registry": "npm",
    "version": "1.1.0",
    "install": "npm install @scribe-ts/server @scribe-ts/express",
    "shelf": 0
   },
   {
    "host": "fastify",
    "package": "@scribe-ts/fastify",
    "registry": "npm",
    "version": "1.1.0",
    "install": "npm install @scribe-ts/server @scribe-ts/fastify",
    "shelf": 0
   },
   {
    "host": "hono",
    "package": "@scribe-ts/hono",
    "registry": "npm",
    "version": "1.1.0",
    "install": "npm install @scribe-ts/server @scribe-ts/hono",
    "shelf": 0
   },
   {
    "host": "nextjs",
    "package": "@scribe-ts/next",
    "registry": "npm",
    "version": "1.1.0",
    "install": "npm install @scribe-ts/server @scribe-ts/next",
    "shelf": 0
   },
   {
    "host": "postgres",
    "package": "@scribe-ts/postgres",
    "registry": "npm",
    "version": "1.1.0",
    "install": "npm install @scribe-ts/postgres",
    "shelf": 1
   },
   {
    "host": "postgrest",
    "package": "@scribe-ts/postgrest",
    "registry": "npm",
    "version": "1.1.0",
    "install": "npm install @scribe-ts/postgrest",
    "shelf": 1
   },
   {
    "host": "meilisearch",
    "package": "@scribe-ts/meilisearch",
    "registry": "npm",
    "version": "1.1.0",
    "install": "npm install @scribe-ts/meilisearch",
    "shelf": 1
   },
   {
    "host": "typesense",
    "package": "@scribe-ts/typesense",
    "registry": "npm",
    "version": "1.1.0",
    "install": "npm install @scribe-ts/typesense",
    "shelf": 1
   },
   {
    "host": "elasticsearch",
    "package": "@scribe-ts/elasticsearch",
    "registry": "npm",
    "version": "1.1.0",
    "install": "npm install @scribe-ts/elasticsearch",
    "shelf": 1
   },
   {
    "host": "algolia",
    "package": "@scribe-ts/algolia",
    "registry": "npm",
    "version": "1.1.0",
    "install": "npm install @scribe-ts/algolia",
    "shelf": 1
   },
   {
    "host": "pinecone",
    "package": "@scribe-ts/pinecone",
    "registry": "npm",
    "version": "1.1.0",
    "install": "npm install @scribe-ts/pinecone",
    "shelf": 1
   },
   {
    "host": "browser",
    "package": "@scribe-ts/local",
    "registry": "npm",
    "version": "1.1.0",
    "install": "npm install @scribe-ts/local",
    "shelf": 1
   }
  ]
 },
 "foreman": {
  "site": "https://ember-workbench.dev/foreman/",
  "entries": [
   {
    "host": "rails",
    "package": "foreman-rails",
    "registry": "rubygems",
    "version": "0.1.0",
    "install": "bundle add foreman-rails",
    "shelf": 0
   },
   {
    "host": "fastapi",
    "package": "foreman-fastapi",
    "registry": "pypi",
    "version": "0.1.0",
    "install": "pip install foreman-fastapi",
    "shelf": 0
   },
   {
    "host": "node",
    "package": "@foreman-ts/server",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @foreman-ts/server",
    "shelf": 0
   },
   {
    "host": "anthropic",
    "package": "@foreman-ts/provider-anthropic",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @foreman-ts/provider-anthropic",
    "shelf": 1
   },
   {
    "host": "openai",
    "package": "@foreman-ts/provider-openai",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @foreman-ts/provider-openai",
    "shelf": 1
   },
   {
    "host": "ollama",
    "package": "@foreman-ts/provider-ollama",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @foreman-ts/provider-ollama",
    "shelf": 1
   },
   {
    "host": "browser",
    "package": "@foreman-ts/provider-webllm",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @foreman-ts/provider-webllm @mlc-ai/web-llm",
    "shelf": 1
   },
   {
    "host": "postgres",
    "package": "@foreman-ts/store-sql",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @foreman-ts/store-sql pg",
    "shelf": 2
   },
   {
    "host": "sqlite",
    "package": "@foreman-ts/store-sql",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @foreman-ts/store-sql better-sqlite3",
    "shelf": 2
   }
  ]
 },
 "benchdog": {
  "site": "https://ember-workbench.dev/benchdog/",
  "entries": [
   {
    "host": "rails",
    "package": "benchdog-rails",
    "registry": "rubygems",
    "version": "0.1.0",
    "install": "bundle add benchdog-rails",
    "shelf": 0
   },
   {
    "host": "django",
    "package": "benchdog-django",
    "registry": "pypi",
    "version": "0.1.0",
    "install": "pip install benchdog-django",
    "shelf": 0
   },
   {
    "host": "fastapi",
    "package": "benchdog-fastapi",
    "registry": "pypi",
    "version": null,
    "install": "pip install benchdog-fastapi",
    "shelf": 0
   },
   {
    "host": "flask",
    "package": "benchdog-flask",
    "registry": "pypi",
    "version": "0.1.0",
    "install": "pip install benchdog-flask",
    "shelf": 0
   },
   {
    "host": "express",
    "package": "@benchdog-ts/express",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/core @benchdog-ts/express",
    "shelf": 0
   },
   {
    "host": "fastify",
    "package": "@benchdog-ts/fastify",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/core @benchdog-ts/fastify",
    "shelf": 0
   },
   {
    "host": "hono",
    "package": "@benchdog-ts/hono",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/core @benchdog-ts/hono",
    "shelf": 0
   },
   {
    "host": "nestjs",
    "package": "@benchdog-ts/nestjs",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/core @benchdog-ts/nestjs",
    "shelf": 0
   },
   {
    "host": "nextjs",
    "package": "@benchdog-ts/next",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/core @benchdog-ts/next",
    "shelf": 0
   },
   {
    "host": "remix",
    "package": "@benchdog-ts/remix",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/core @benchdog-ts/remix",
    "shelf": 0
   },
   {
    "host": "sidekiq",
    "package": "benchdog-sidekiq",
    "registry": "rubygems",
    "version": "0.1.0",
    "install": "bundle add benchdog-sidekiq",
    "shelf": 1
   },
   {
    "host": "celery",
    "package": "benchdog-celery",
    "registry": "pypi",
    "version": "0.1.0",
    "install": "pip install benchdog-celery",
    "shelf": 1
   },
   {
    "host": "prisma",
    "package": "@benchdog-ts/prisma",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/core @benchdog-ts/prisma",
    "shelf": 2
   },
   {
    "host": "kysely",
    "package": "@benchdog-ts/kysely",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/kysely kysely pg",
    "shelf": 2
   },
   {
    "host": "drizzle",
    "package": "@benchdog-ts/authz-drizzle",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/authz @benchdog-ts/authz-drizzle",
    "shelf": 2
   },
   {
    "host": "redis",
    "package": "@benchdog-ts/redis",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/redis ioredis",
    "shelf": 2
   },
   {
    "host": "oidc",
    "package": "@benchdog-ts/identity-oidc",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/authz @benchdog-ts/identity-oidc",
    "shelf": 3
   },
   {
    "host": "auth0",
    "package": "@benchdog-ts/identity-auth0",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/authz @benchdog-ts/identity-auth0",
    "shelf": 3
   },
   {
    "host": "clerk",
    "package": "@benchdog-ts/identity-clerk",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/authz @benchdog-ts/identity-clerk",
    "shelf": 3
   },
   {
    "host": "workos",
    "package": "@benchdog-ts/identity-workos",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/authz @benchdog-ts/identity-workos",
    "shelf": 3
   },
   {
    "host": "supabase",
    "package": "@benchdog-ts/identity-supabase",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/authz @benchdog-ts/identity-supabase",
    "shelf": 3
   },
   {
    "host": "firebase",
    "package": "@benchdog-ts/identity-firebase",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/authz @benchdog-ts/identity-firebase",
    "shelf": 3
   },
   {
    "host": "casbin",
    "package": "@benchdog-ts/authz-casbin",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/authz @benchdog-ts/authz-casbin",
    "shelf": 4
   },
   {
    "host": "opa",
    "package": "@benchdog-ts/authz-opa",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/authz @benchdog-ts/authz-opa",
    "shelf": 4
   },
   {
    "host": "cerbos",
    "package": "@benchdog-ts/authz-cerbos",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/authz @benchdog-ts/authz-cerbos",
    "shelf": 4
   },
   {
    "host": "openfga",
    "package": "@benchdog-ts/authz-openfga",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/authz @benchdog-ts/authz-openfga",
    "shelf": 4
   },
   {
    "host": "otel",
    "package": "@benchdog-ts/otel",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/core @benchdog-ts/otel",
    "shelf": 5
   },
   {
    "host": "openfeature",
    "package": "@benchdog-ts/openfeature",
    "registry": "npm",
    "version": "0.7.0",
    "install": "pnpm add @benchdog-ts/openfeature @openfeature/server-sdk",
    "shelf": 5
   },
   {
    "host": "flipper",
    "package": "benchdog-flipper",
    "registry": "rubygems",
    "version": "0.1.0",
    "install": "bundle add benchdog-flipper",
    "shelf": 5
   }
  ]
 },
 "till": {
  "site": "https://ember-workbench.dev/till/",
  "entries": [
   {
    "host": "rails",
    "package": "till-rails",
    "registry": "rubygems",
    "version": "0.1.0",
    "install": "bundle add till till-rails",
    "shelf": 0
   },
   {
    "host": "django",
    "package": "till-django",
    "registry": "pypi",
    "version": "0.1.0",
    "install": "pip install till-django",
    "shelf": 0
   },
   {
    "host": "node",
    "package": "@till-ts/node",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @till-ts/node",
    "shelf": 0
   },
   {
    "host": "nextjs",
    "package": "@till-ts/next",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @till-ts/next",
    "shelf": 0
   },
   {
    "host": "edge",
    "package": "@till-ts/edge",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @till-ts/edge",
    "shelf": 0
   },
   {
    "host": "vite",
    "package": "@till-ts/vite",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add -D @till-ts/vite",
    "shelf": 0
   },
   {
    "host": "1password",
    "package": "@till-ts/1password",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @till-ts/1password",
    "shelf": 1
   },
   {
    "host": "aws",
    "package": "@till-ts/aws",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @till-ts/aws",
    "shelf": 1
   },
   {
    "host": "vault",
    "package": "@till-ts/vault",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @till-ts/vault",
    "shelf": 1
   },
   {
    "host": "gcp",
    "package": "@till-ts/gcp",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @till-ts/gcp",
    "shelf": 1
   },
   {
    "host": "azure",
    "package": "@till-ts/azure",
    "registry": "npm",
    "version": "0.2.0",
    "install": "pnpm add @till-ts/azure",
    "shelf": 1
   }
  ]
 }
};
