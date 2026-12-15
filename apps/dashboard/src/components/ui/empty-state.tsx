import type { ReactNode } from "react"
import { Inbox } from "lucide-react"
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from "./empty"

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <Empty className="min-h-48 border border-border"><EmptyHeader><EmptyMedia variant="icon"><Inbox aria-hidden="true" /></EmptyMedia><EmptyTitle><h2>{title}</h2></EmptyTitle><EmptyDescription>{description}</EmptyDescription></EmptyHeader>{action && <EmptyContent>{action}</EmptyContent>}</Empty>
}
