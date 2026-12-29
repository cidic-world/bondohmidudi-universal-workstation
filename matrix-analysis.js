"use strict";
(function(root){
 function finite(value,label){if(!Number.isFinite(value))throw new TypeError((label||"Matrix value")+" must be finite.");}
 function matrix(values,rows,cols,label){
  if(!Array.isArray(values)||values.length!==rows*cols)throw new RangeError((label||"Matrix")+" has the wrong number of entries.");
  values.forEach((v)=>finite(v,label));
 }
 function det2(a){matrix(a,2,2,"A");return a[0]*a[3]-a[1]*a[2];}
 function det3(a){
  matrix(a,3,3,"A");
  return a[0]*(a[4]*a[8]-a[5]*a[7])-a[1]*(a[3]*a[8]-a[5]*a[6])+a[2]*(a[3]*a[7]-a[4]*a[6]);
 }
 function multiply2(a,b){
  matrix(a,2,2,"A");matrix(b,2,2,"B");
  const c=[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3]];
  c.forEach(v=>finite(v,"Matrix product result"));return c;
 }
 function safeResult(value){finite(value,"Determinant");return value;}
 root.ZerashMatrixAnalysis=Object.freeze({det2:a=>safeResult(det2(a)),det3:a=>safeResult(det3(a)),multiply2});
})(typeof window!=="undefined"?window:globalThis);
