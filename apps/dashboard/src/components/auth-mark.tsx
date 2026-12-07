import Image from 'next/image';
export function AuthMark(){return <span className="auth-mark" aria-hidden="true"><Image className="brand-mark-light" src="/overback-mark.svg" width={64} height={64} alt="" priority/><Image className="brand-mark-dark" src="/overback-mark-inverse.svg" width={64} height={64} alt="" priority/></span>}
