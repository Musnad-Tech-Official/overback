// shadcn/ui registry (MIT), new-york-v4; upstream blob 1a94cc539326e26227271a0b3599be99e0e55fb6.
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../../lib/utils"
import { Slot } from "@radix-ui/react-slot"

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a&]:hover:bg-primary/90",
        secondary:
          "bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90",
        destructive:
          "bg-destructive text-white focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40 [a&]:hover:bg-destructive/90",
        outline:
          "border-border text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        ghost: "[a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        link: "text-primary underline-offset-4 [a&]:hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  tone,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean; tone?: "neutral" | "success" | "danger" | "warning" | "info" }) {
  const Comp = asChild ? Slot : "span"
  const colors = { neutral: "bg-[var(--bg)] text-[var(--muted)]", success: "bg-[var(--success-surface)] text-[var(--success)]", danger: "bg-[var(--danger-surface)] text-[var(--danger)]", warning: "bg-[var(--warning-surface)] text-[var(--warning)]", info: "bg-[var(--info-surface)] text-[var(--info)]" }
  const semantic = tone ?? (variant ? undefined : "neutral")

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), semantic && colors[semantic], className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
