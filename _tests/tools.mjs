// The tools on the Ember Workbench page. Tests and the link checker read this list.
// "shipped" tools have live docs; "bench" tools are not released yet. A bench tool links only to
// its code, when the repo is public.
// Each `name` is the display name: it starts with an uppercase letter. Package names stay as they are.
// A "preview" tool is shipped but new, so its API can change; it shows a "Preview" badge.
// A bench tool with a `site` has a public site before its first release. The footer family
// (ember-workbench/footer/family.json) lists it, so that site can show the Workbench footer.
// Its card on the Workbench page still shows no links.
// `kind` gives the section of the card on the Workbench page: 'library' (#libraries, a package
// that goes in the Ember app), 'app' (#apps, it runs on its own beside the app) or 'tooling'
// (#tooling, it works on the code, its config or its agents, and does not ship in the app).
// Only a library has a `group`: the `data-group` of its job group in #libraries.
// Only a library has a `copy`: the command that copies an item of its source into an app (the copy
// CLI of the library). #install-copy shows it when the library is shipped. A library with no copy
// CLI has `copy: null` and a comment that tells why. Do not leave out `copy`: a test finds a
// library with no `copy`.
// The order of this list is the order of the JSON-LD on the page, not the order of the cards.
export const tools = [
  { id: 'harnessed', name: 'Harnessed', kind: 'library', group: 'testing', copy: 'npx @harnessed-ts/cli add ember', status: 'shipped', anywhere: true,
    links: { docs: 'https://ember-workbench.dev/harnessed/', github: 'https://github.com/joegaudet/harnessed', npm: 'https://www.npmjs.com/package/@harnessed-ts/core' } },
  { id: 'real-enums', name: 'Real Enums', kind: 'library', group: 'data', copy: 'npx @real-enums/cli add warp-drive', status: 'shipped', anywhere: true,
    links: { docs: 'https://ember-workbench.dev/real-enums/', github: 'https://github.com/joegaudet/real-enums', npm: 'https://www.npmjs.com/package/@real-enums/core' } },
  { id: 'millwork', name: 'Millwork', kind: 'library', group: 'data', copy: 'npx @millwork-ts/cli add luxon', status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/millwork/', codegen: 'https://ember-workbench.dev/millwork/codegen/', github: 'https://github.com/joegaudet/millwork', npm: 'https://www.npmjs.com/package/@millwork-ts/core' } },
  { id: 'ember-formwright', name: 'Formwright', kind: 'library', group: 'forms', copy: 'npx ember-formwright add form', status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/formwright/', github: 'https://github.com/joegaudet/ember-formwright', npm: 'https://www.npmjs.com/package/@ember-formwright/ember' } },
  { id: 'ember-joinery', name: 'Joinery', kind: 'library', group: 'forms', copy: 'npx ember-joinery add dialog', status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/joinery/', github: 'https://github.com/joegaudet/ember-joinery', npm: 'https://www.npmjs.com/package/@ember-joinery/ember' } },
  { id: 'ember-lattice', name: 'Lattice', kind: 'library', group: 'forms', copy: 'npx ember-lattice add grid', status: 'shipped', preview: true,
    links: { docs: 'https://ember-workbench.dev/lattice/', github: 'https://github.com/joegaudet/ember-lattice', npm: 'https://www.npmjs.com/package/@ember-lattice/ember' } },
  { id: 'meridian', name: 'Meridian', kind: 'library', group: 'maps', copy: 'npx @meridian-ts/cli add marker', status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/meridian/', github: 'https://github.com/joegaudet/meridian', npm: 'https://www.npmjs.com/package/@meridian-ts/ember' } },
  { id: 'scribe', name: 'Scribe', kind: 'library', group: 'search', copy: 'npx @scribe-ts/cli add search', status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/scribe/', guide: 'https://ember-workbench.dev/scribe/guide/', github: 'https://github.com/joegaudet/scribe', npm: 'https://www.npmjs.com/package/@scribe-ts/ember' } },
  { id: 'switchyard', name: 'Switchyard', kind: 'library', group: 'state', copy: 'npx @switchyard-ts/cli add announcer', status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/switchyard/', github: 'https://github.com/joegaudet/switchyard', npm: 'https://www.npmjs.com/package/@switchyard-ts/core' } },
  { id: 'benchdog', name: 'Benchdog', kind: 'app', status: 'shipped', anywhere: true,
    links: { docs: 'https://ember-workbench.dev/benchdog/guide/', demo: 'https://ember-workbench.dev/benchdog/#demo-title', github: 'https://github.com/joegaudet/benchdog', npm: 'https://www.npmjs.com/package/@benchdog-ts/core' } },
  { id: 'ember-marquetry', name: 'Marquetry', kind: 'library', group: 'ui', copy: 'npx ember-marquetry add input', status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/marquetry/', github: 'https://github.com/joegaudet/ember-marquetry', npm: 'https://www.npmjs.com/package/@ember-marquetry/ember' } },
  { id: 'jig', name: 'Jig', kind: 'tooling', status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/jig/', github: 'https://github.com/joegaudet/jig', npm: 'https://www.npmjs.com/package/@jig-ts/ember' } },
  { id: 'skillsaw', name: 'Skillsaw', kind: 'tooling', status: 'shipped', anywhere: true,
    links: { docs: 'https://ember-workbench.dev/skillsaw/', guide: 'https://ember-workbench.dev/skillsaw/guide/', github: 'https://github.com/joegaudet/skillsaw', npm: 'https://www.npmjs.com/package/@skillsaw/cli' } },
  { id: 'dovetail', name: 'Dovetail', kind: 'library', group: 'sync', copy: 'npx @dovetail-ts/cli add editor', status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/dovetail/', guide: 'https://ember-workbench.dev/dovetail/guide/', stories: 'https://ember-workbench.dev/dovetail/stories/', github: 'https://github.com/joegaudet/dovetail', npm: 'https://www.npmjs.com/package/@dovetail-ts/core' } },
  { id: 'till', name: 'Till', kind: 'tooling', status: 'shipped', anywhere: true,
    links: { docs: 'https://ember-workbench.dev/till/', guide: 'https://ember-workbench.dev/till/guide/', github: 'https://github.com/joegaudet/till', npm: 'https://www.npmjs.com/package/@till-ts/core' } },
  { id: 'foreman', name: 'Foreman', kind: 'library', group: 'agents', copy: 'npx @foreman-ts/cli add chat', status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/foreman/', guide: 'https://ember-workbench.dev/foreman/guide/', github: 'https://github.com/joegaudet/foreman', npm: 'https://www.npmjs.com/package/@foreman-ts/core' } },
  // Biscuit has a public site before its first release, so family.json lists it. No connector has
  // run against a live service yet. The card links only to the code until the first release.
  { id: 'biscuit', name: 'Biscuit', kind: 'library', group: 'agents', copy: 'npx @biscuit-ts/cli add notion', status: 'bench', site: 'https://ember-workbench.dev/biscuit/',
    links: { github: 'https://github.com/joegaudet/biscuit' } },
  // Kiln has no npm package: it ships as a desktop app on GitHub Releases and as a PWA.
  { id: 'kiln', name: 'Kiln', kind: 'app', status: 'shipped', anywhere: true, site: 'https://ember-workbench.dev/kiln/',
    links: { docs: 'https://ember-workbench.dev/kiln/guide/', app: 'https://ember-workbench.dev/kiln/app/', demo: 'https://ember-workbench.dev/kiln/demo/', github: 'https://github.com/joegaudet/kiln' } },
  // Lumberyard has no npm package: it is a hosted app (Vercel and Postgres). Its site has the guide
  // and the Jig stories before the first release.
  { id: 'lumberyard', name: 'Lumberyard', kind: 'app', status: 'bench', anywhere: true, site: 'https://ember-workbench.dev/lumberyard/',
    links: { demo: 'https://ember-workbench.dev/lumberyard/demo/', guide: 'https://ember-workbench.dev/lumberyard/guide/', stories: 'https://ember-workbench.dev/lumberyard/stories/', github: 'https://github.com/joegaudet/lumberyard' } },
  { id: 'spline', name: 'Spline', kind: 'library', group: 'diagrams', copy: 'npx @spline-ts/cli add flow', status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/spline/', guide: 'https://ember-workbench.dev/spline/guide/', github: 'https://github.com/joegaudet/spline', npm: 'https://www.npmjs.com/package/@spline-ts/ember' } },
  // Veneer has a public site and live demos before its first release.
  { id: 'veneer', name: 'Veneer', kind: 'library', group: 'rendering', copy: 'npx @veneer-ts/codemod add head', status: 'bench', site: 'https://ember-workbench.dev/veneer/',
    links: { docs: 'https://ember-workbench.dev/veneer/', demo: 'https://joegaudet.com/veneer/demos/', github: 'https://github.com/joegaudet/veneer' } },
  // Truss has a `site` so that family.json lists it and its site can show the Workbench footer.
  // @truss-ts/spec 0.1.0 on npm is a placeholder, so Truss stays on the bench until its first real release.
  { id: 'truss', name: 'Truss', kind: 'library', group: 'rules', copy: 'npx @truss-ts/cli add spec', status: 'bench', anywhere: true, site: 'https://ember-workbench.dev/truss/',
    links: { github: 'https://github.com/ember-workbench/truss' } },
  // Inlay has a `site` so that family.json lists it and its site can show the Workbench footer.
  { id: 'inlay', name: 'Inlay', kind: 'library', group: 'documents', copy: 'npx @inlay-ts/cli add outline', status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/inlay/', guide: 'https://ember-workbench.dev/inlay/guide/', stories: 'https://ember-workbench.dev/inlay/stories/', github: 'https://github.com/joegaudet/inlay', npm: 'https://www.npmjs.com/package/@inlay-ts/core' } },
  // Ledger is event sourcing on the server (Rails, Django, FastAPI or Node). The Ember app is a
  // client of it, and its results come back on Dovetail topics, so it is in the Sync group.
  // It has no copy CLI, so `copy` is null: its code runs on the server, and the Ember app installs
  // the @ledger-ts/ember package. Its CLIs (ledger-ts, ledger-ember-types) do not copy source.
  { id: 'ledger', name: 'Ledger', kind: 'library', group: 'sync', copy: null, status: 'shipped',
    links: { docs: 'https://ember-workbench.dev/ledger/', guide: 'https://ember-workbench.dev/ledger/guide/', github: 'https://github.com/joegaudet/ledger', npm: 'https://www.npmjs.com/package/@ledger-ts/ember' } },
  // Railyard is not in the Ember app: it deploys services to Railway. It has a `site` so that
  // family.json lists it and its site can show the Workbench footer.
  { id: 'railyard', name: 'Railyard', kind: 'tooling', status: 'bench', anywhere: true, site: 'https://ember-workbench.dev/railyard/',
    links: { github: 'https://github.com/ember-workbench/railyard' } },
];
