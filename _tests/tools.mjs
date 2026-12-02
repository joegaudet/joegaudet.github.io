// The tools on the Ember Workbench page. Tests and the link checker read this list.
// "shipped" tools have live docs; "bench" tools are not public yet and show no links.
export const tools = [
  { id: 'harnessed', name: 'harnessed', group: 'testing', status: 'shipped', anywhere: true,
    links: { docs: 'https://joegaudet.com/harnessed/', github: 'https://github.com/joegaudet/harnessed', npm: 'https://www.npmjs.com/package/@harnessed-ts/core' } },
  { id: 'real-enums', name: 'real-enums', group: 'data', status: 'shipped', anywhere: true,
    links: { docs: 'https://joegaudet.com/real-enums/', github: 'https://github.com/joegaudet/real-enums', npm: 'https://www.npmjs.com/package/@real-enums/core' } },
  { id: 'millwork', name: 'Millwork', group: 'data', status: 'shipped',
    links: { docs: 'https://joegaudet.com/millwork/', github: 'https://github.com/joegaudet/millwork', npm: 'https://www.npmjs.com/package/@millwork-ts/core' } },
  { id: 'ember-formwright', name: 'Formwright', group: 'forms', status: 'shipped',
    links: { docs: 'https://joegaudet.com/ember-formwright/', github: 'https://github.com/joegaudet/ember-formwright', npm: 'https://www.npmjs.com/package/@ember-formwright/ember' } },
  { id: 'ember-joinery', name: 'Joinery', group: 'forms', status: 'shipped',
    links: { docs: 'https://joegaudet.com/ember-joinery/', github: 'https://github.com/joegaudet/ember-joinery' } },
  { id: 'switchyard', name: 'switchyard', group: 'state', status: 'shipped',
    links: { docs: 'https://joegaudet.com/switchyard/', github: 'https://github.com/joegaudet/switchyard', npm: 'https://www.npmjs.com/package/@switchyard-ts/core' } },
  { id: 'benchdog', name: 'Benchdog', group: 'release', status: 'shipped', anywhere: true,
    links: { docs: 'https://joegaudet.com/benchdog/guide/', demo: 'https://joegaudet.com/benchdog/#demo-title', github: 'https://github.com/joegaudet/benchdog', npm: 'https://www.npmjs.com/package/@benchdog-ts/core' } },
  { id: 'ember-marquetry', name: 'Marquetry', group: 'ui', status: 'shipped',
    links: { docs: 'https://joegaudet.com/ember-marquetry/', github: 'https://github.com/joegaudet/ember-marquetry', npm: 'https://www.npmjs.com/package/@ember-marquetry/ember' } },
  { id: 'jig', name: 'Jig', group: 'workshop', status: 'bench', links: {} },
  { id: 'skillsaw', name: 'skillsaw', group: 'agents', status: 'shipped', anywhere: true,
    links: { docs: 'https://joegaudet.com/skillsaw/', guide: 'https://joegaudet.com/skillsaw/guide/', github: 'https://github.com/joegaudet/skillsaw', npm: 'https://www.npmjs.com/package/@skillsaw/cli' } },
];
