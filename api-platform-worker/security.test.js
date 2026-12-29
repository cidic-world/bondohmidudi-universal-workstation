import test from "node:test";
import assert from "node:assert/strict";
import { isPublicDnsAddress } from "./security.js";
test("rejects private and special IPv4 addresses",()=>{
 for(const ip of ["0.0.0.0","10.0.0.1","127.0.0.1","169.254.1.1","172.16.0.2","192.168.1.1","192.0.0.1","100.64.0.1","224.0.0.1","203.0.113.8"])assert.equal(isPublicDnsAddress(ip),false,ip);
});
test("accepts public IPv4 addresses",()=>{
 for(const ip of ["1.1.1.1","8.8.8.8","93.184.216.34"])assert.equal(isPublicDnsAddress(ip),true,ip);
});
test("rejects private and special IPv6 addresses",()=>{
 for(const ip of ["::1","fc00::1","fd12::1","fe80::1","ff02::1","2001:db8::1","2001:20::1","3fff::1","2002::1","::ffff:10.0.0.1"])assert.equal(isPublicDnsAddress(ip),false,ip);
});
test("accepts global unicast IPv6 addresses",()=>{
 for(const ip of ["2606:4700:4700::1111","2001:4860:4860::8888"])assert.equal(isPublicDnsAddress(ip),true,ip);
});
