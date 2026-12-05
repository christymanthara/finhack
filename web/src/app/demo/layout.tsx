import { SiteHeader } from "@/components/site-header"

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader app />
      {children}
    </>
  )
}
