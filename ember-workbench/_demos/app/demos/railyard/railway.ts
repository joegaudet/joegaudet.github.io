// A simulated Railway project in the page. It has the calls of the Railyard client that deployStack
// makes, and it tells the demo about each call. Nothing goes to Railway.
export type Variables = Record<string, string>
export type ServiceSource = { image: string } | { repo: string; branch?: string }
interface Scope {
  projectId: string
  environmentId: string
  serviceId: string
}
interface Service {
  id: string
  name: string
  image: string
  variables: Variables
  mountPath: string | null
  domain: { id: string; domain: string } | null
  port: number | null
}

const calm = matchMedia('(prefers-reduced-motion: reduce)')

export class SimulatedRailway {
  /** ClickHouse is in the project, with an older database name. The collector is not. */
  services: Service[] = [
    {
      id: 'svc_1',
      name: 'clickhouse',
      image: 'clickhouse/clickhouse-server:25.3',
      variables: { CLICKHOUSE_DB: 'default' },
      mountPath: '/var/lib/clickhouse',
      domain: null,
      port: null,
    },
  ]
  #count = 1
  onCall: (name: string) => void
  wait: number

  constructor(onCall: (name: string) => void, wait = 0) {
    this.onCall = onCall
    this.wait = wait
  }

  async #call<T>(name: string, answer: () => T): Promise<T> {
    this.onCall(name)
    if (this.wait && !calm.matches) await new Promise(done => setTimeout(done, this.wait))
    return answer()
  }

  #find(id: string): Service {
    const service = this.services.find(entry => entry.id === id)
    if (!service) throw new Error(`no service ${id}`)
    return service
  }

  project = (id: string) =>
    this.#call('project', () => ({
      id,
      name: 'demo',
      environments: [],
      services: this.services.map(service => ({ id: service.id, name: service.name })),
    }))

  volumes = (_environmentId: string) =>
    this.#call('volumes', () =>
      this.services
        .filter(service => service.mountPath)
        .map(service => ({
          id: `vol_${service.id}`,
          volumeId: `vol_${service.id}`,
          serviceId: service.id as string | null,
          mountPath: service.mountPath!,
        })),
    )

  createService = (input: {
    projectId?: string
    environmentId?: string
    name: string
    source?: ServiceSource
    variables?: Variables
  }) =>
    this.#call('serviceCreate', () => {
      const service: Service = {
        id: `svc_${++this.#count}`,
        name: input.name,
        image: input.source && 'image' in input.source ? input.source.image : '',
        variables: { ...input.variables },
        mountPath: null,
        domain: null,
        port: null,
      }
      this.services = [...this.services, service]
      return { id: service.id, name: service.name }
    })

  serviceSource = (serviceId: string, _environmentId: string) =>
    this.#call('serviceInstance', () => ({
      image: this.#find(serviceId).image as string | null,
      repo: null as string | null,
    }))

  updateServiceSource = (serviceId: string, _environmentId: string, source: ServiceSource) =>
    this.#call('serviceInstanceUpdate', () => {
      if ('image' in source) this.#find(serviceId).image = source.image
      return true
    })

  variables = ({ serviceId }: Scope) =>
    this.#call('variables', () => ({ ...this.#find(serviceId).variables }) as Variables)

  upsertVariables = ({
    serviceId,
    variables,
  }: Scope & { variables: Variables; skipDeploys: boolean }) =>
    this.#call('variableCollectionUpsert', () => {
      Object.assign(this.#find(serviceId).variables, variables)
    })

  createVolume = ({ serviceId, mountPath }: Scope & { mountPath: string }) =>
    this.#call('volumeCreate', () => {
      this.#find(serviceId).mountPath = mountPath
    })

  domains = ({ serviceId }: Scope) =>
    this.#call('domains', () => {
      const { domain } = this.#find(serviceId)
      return {
        serviceDomains: domain ? [domain] : [],
        customDomains: [] as { id: string; domain: string }[],
      }
    })

  createServiceDomain = (input: {
    environmentId: string
    serviceId: string
    targetPort?: number
  }) =>
    this.#call('serviceDomainCreate', () => {
      const service = this.#find(input.serviceId)
      service.port = input.targetPort ?? null
      service.domain = { id: `dom_${service.id}`, domain: `${service.name}-demo.up.railway.app` }
      return service.domain
    })

  deploy = (serviceId: string, _environmentId: string) =>
    this.#call('serviceInstanceDeployV2', () => `dep_${serviceId.slice(4)}${++this.#count}`)

  // The demo has no repo service, so deployStack does not make these calls.
  deploymentTriggers = async (
    _: Scope,
  ): Promise<{ id: string; repository: string; branch: string }[]> => []
  updateDeploymentTriggerBranch = async (_id: string, _branch: string) => {}
  autoDeploy = async (_: Scope) => true
  setAutoDeploy = async (_: Scope & { enabled: boolean }) => {}
  createCustomDomain = async (_: Scope & { domain: string; targetPort?: number }) => {}
}

export type RailwayClient = SimulatedRailway
