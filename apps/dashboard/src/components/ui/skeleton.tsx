// shadcn/ui registry (MIT), new-york-v4; upstream blob a1ceb0545be73aa39a336271ecb69ed6aa69a64d.
import { cn } from "../../lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("h-4 motion-safe:animate-pulse rounded-md bg-border", className)}
      {...props}
    />
  )
}

export { Skeleton }
