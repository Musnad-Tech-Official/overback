import type { ReactNode } from "react"
import { Alert, AlertDescription } from "./alert"
import { AlertCircle, Info } from "lucide-react"

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  const Icon = error ? AlertCircle : Info
  return <Alert role={error ? "alert" : "status"} variant={error ? "destructive" : "default"} className="bg-muted"><Icon aria-hidden="true" /><AlertDescription className={error ? "text-destructive" : "text-foreground"}>{children}</AlertDescription></Alert>
}
