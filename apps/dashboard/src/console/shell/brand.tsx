import Image from 'next/image'

export function Brand() {
  return <span className="inline-flex items-center gap-2 text-lg font-bold">
    <Image alt="" src="/overback-mark.svg" width={32} height={32} unoptimized />أوفر باك
  </span>
}
