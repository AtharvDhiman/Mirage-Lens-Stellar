import type { ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'

export const Link = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="outside" href={href} target="_blank" rel="noreferrer">
    {children} <ArrowUpRight size={15} />
  </a>
)
