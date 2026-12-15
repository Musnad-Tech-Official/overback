// shadcn/ui registry (MIT), new-york-v4; upstream blob 3e0fd0a1d046107cb97bb3028561485c08be65c2.
import { cn } from "../../lib/utils"
import { Loader2Icon } from "lucide-react"

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <Loader2Icon
      role="status"
      aria-label="Loading"
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  )
}

export { Spinner }
