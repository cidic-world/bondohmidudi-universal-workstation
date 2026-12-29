// DNS validation helpers used by webhook registration and delivery.
const privateV4=ip=>{
 const parts=ip.split(".");
 if(parts.length!==4||parts.some(x=>!/^\d+$/.test(x)||Number(x)<0||Number(x)>255))return true;
 const [a,b,c]=parts.map(Number);
 return a===0||a===10||a===127||a>=224||(a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&(b===168||(b===0&&(c===0||c===2))||(b===88&&c===99)))||(a===198&&(b===18||b===19||(b===51&&c===100)))||(a===203&&b===0&&c===113);
};
export function isPublicDnsAddress(ip){
 const value=String(ip||"").toLowerCase().replace(/^\[|\]$/g,"");
 if(value.includes(".")&&!value.includes(":"))return !privateV4(value);
 if(!value.includes(":"))return false;
 if(value==="::"||value==="::1"||value.startsWith("fc")||value.startsWith("fd")||/^fe[89ab]/.test(value)||value.startsWith("ff")||value.startsWith("2001:db8")||value.startsWith("2001:0:")||value.startsWith("2001:2:")||value.startsWith("2001:10:")||value.startsWith("2001:20:")||value.startsWith("3fff:")||value.startsWith("2002:"))return false;
 const mapped=value.match(/(?:^|:)ffff:(\d+\.\d+\.\d+\.\d+)$/);
 if(mapped)return !privateV4(mapped[1]);
 const first=parseInt(value.split(":")[0]||"0",16);
 return first>=0x2000&&first<=0x3fff;
}
export async function assertPublicDnsHost(host){
 if(!host||host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||host.endsWith(".internal")||host.endsWith(".test")||host.endsWith(".invalid")||host.endsWith(".example"))throw new Error("Local or reserved hostname.");
 const records=await Promise.all(["A","AAAA"].map(async type=>{
  const url="https://cloudflare-dns.com/dns-query?name="+encodeURIComponent(host)+"&type="+type;
  const response=await fetch(url,{headers:{accept:"application/dns-json"},signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw new Error("Public DNS lookup failed.");
  const data=await response.json();return (data.Answer||[]).filter(x=>x.type===1||x.type===28).map(x=>x.data);
 }));
 const addresses=records.flat();
 if(!addresses.length)throw new Error("Hostname has no public A or AAAA records.");
 if(addresses.some(ip=>!isPublicDnsAddress(ip)))throw new Error("Hostname resolves to a private, reserved or non-public IP address.");
 return addresses;
}
