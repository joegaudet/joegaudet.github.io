// The picture of the file uploads: one file, and a list of files. No file leaves the page.
import Component from '@glimmer/component'
import type Owner from '@ember/owner'
import { tracked } from '@glimmer/tracking'
import FileQueueService from 'ember-file-upload/services/file-queue'
import { Form } from '@ember-formwright/ember'
import { registerFileUploadControls } from '@ember-formwright/file-upload'
import '@ember-formwright/file-upload/theme.css'
import { hosted } from '../shared/hosted.gts'
import Stage from '../shared/stage.gts'

registerFileUploadControls()

/** A file that the person chose before. */
const sample = (name: string, bytes: number, type: string) =>
  new File([new Uint8Array(bytes)], name, { type })

class JobApplication {
  @tracked resume: File | null = sample('ada-lovelace-cv.pdf', 184_320, 'application/pdf')
  @tracked samples: File[] = [
    sample('analytical-engine.png', 1_240_000, 'image/png'),
    sample('note-g.pdf', 96_400, 'application/pdf'),
  ]
}

class FileUploadDemo extends Component {
  readonly application = new JobApplication()

  <template>
    <Stage @label="A form with file uploads">
      <Form @model={{this.application}} @name="application" as |f|>
        <f.Field @for="resume" @control="file" @label="Résumé" @hint="A PDF, up to 5 MB" as |field|>
          <field.Control @accept=".pdf" />
        </f.Field>
        <f.Field @for="samples" @control="files" @label="Work samples" as |field|>
          <field.Control @accept="image/*,.pdf" />
        </f.Field>
      </Form>
    </Stage>
  </template>
}

/** The drop zone gets its queue from a service. */
export default hosted(FileUploadDemo, {
  'service:file-queue': owner =>
    new (FileQueueService as unknown as new (owner: Owner) => FileQueueService)(owner),
})
