import { AboutPart } from './AboutPart'
import { DeletePart } from './DeletePart'
import type { PartProps } from './EditForm'
import { ProtectionPart } from './ProtectionPart'
import { SchedulePart } from './SchedulePart'
import { SourcePart } from './SourcePart'

/** Everything about the data except the figures; each part is changed where it is read. */
export function OverviewTab(props: PartProps) {
  return (
    <div className="space-y-5">
      <AboutPart {...props} />
      <ProtectionPart {...props} />
      <SourcePart {...props} />
      <SchedulePart {...props} />
      {props.editing === null && <DeletePart code={props.code} dataset={props.dataset} />}
    </div>
  )
}
