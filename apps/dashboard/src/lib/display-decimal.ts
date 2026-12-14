// Format the decimal representation without a lossy Number conversion or rounding.
// This is presentation only: preserve raw values for form submission, comparisons and exports.
export function displayDecimal(value:unknown):string{
 if(value===null||value===undefined||value==='')return '—';
 const raw=String(value);
 const m=/^([+-]?)(\d+)(?:\.(\d+))?$/.exec(raw);
 if(!m)return raw;
 const fraction=(m[3]??'').replace(/0+$/,'');
 return m[1]+m[2]!.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(fraction?'.'+fraction:'');
}
