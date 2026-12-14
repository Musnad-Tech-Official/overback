import type { ComponentProps } from "react"
import { NativeSelect } from "./native-select"

// Keep native form submission and the legacy select import while using the registry component.
export function Select(props: ComponentProps<typeof NativeSelect>) {
  return <NativeSelect data-slot="select" {...props} />
}
