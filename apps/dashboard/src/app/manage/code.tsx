import {toQR} from 'toqr'
export function Code({sku}:{sku:string}){
 const pixels=toQR(sku),size=Math.sqrt(pixels.length)
 const path=Array.from(pixels,(v,i)=>v?'M'+(i%size)+' '+Math.floor(i/size)+'h1v1h-1z':'').join('')
 return <svg role="img" aria-label={'رمز '+sku} viewBox={[-4,-4,size+8,size+8].join(' ')} width="120" height="120" shapeRendering="crispEdges"><rect x="-4" y="-4" width={size+8} height={size+8} fill="white"/><path d={path} fill="black"/></svg>
}
