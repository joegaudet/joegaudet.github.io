import type { TOC } from '@ember/component/template-only'
import type { LogRecord } from '@benchdog-ts/core'
import DataGrid from './data-grid.gts'
import LevelColumn from './log-level.gts'

const at = (log: LogRecord) => log.timestamp
const service = (log: LogRecord) => log.serviceName
const body = (log: LogRecord) => log.body
const time = (iso: unknown) => `${String(iso).slice(0, 10)} ${String(iso).slice(11, 23)}`

/** The log records of a trace, on a Lattice grid. */
const LogGrid: TOC<{ Args: { logs: LogRecord[] } }> = <template>
  <DataGrid @label="Logs" @rows={{@logs}} as |g|>
    <g.Column
      @id="time"
      @label="Time"
      @value={{at}}
      @format={{time}}
      @sortable={{true}}
      @minSize={{224}}
    />
    <LevelColumn @g={{g}} />
    <g.Column
      @id="service"
      @label="Service"
      @value={{service}}
      @sortable={{true}}
      @minSize={{112}}
    />
    <g.Column
      @id="message"
      @label="Message"
      @value={{body}}
      @sortable={{true}}
      @flex={{4}}
      @minSize={{300}}
    />
  </DataGrid>
</template>

export default LogGrid
