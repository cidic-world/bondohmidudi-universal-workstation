"use strict";
(function(root){
 function finite(value,label){if(!Number.isFinite(value))throw new TypeError((label||"Matrix value")+" must be finite.");}
 function matrix(values,rows,cols,label){
  if(!Array.isArray(values)||values.length!==rows*cols)throw new RangeError((label||"Matrix")+" has the wrong number of entries.");
  values.forEach((v)=>finite(v,label));
 }
 function determinant(values,size){
  matrix(values,size,size,"A");
  const rows=Array.from({length:size},(_,r)=>values.slice(r*size,(r+1)*size));
  let sign=1,logScale=0,logDet=0;
  for(let r=0;r<size;r++){const scale=Math.max(...rows[r].map(Math.abs));if(scale===0)return 0;logScale+=Math.log(scale);rows[r]=rows[r].map(v=>v/scale);}
  for(let col=0;col<size;col++){
   let pivot=col;for(let r=col+1;r<size;r++)if(Math.abs(rows[r][col])>Math.abs(rows[pivot][col]))pivot=r;
   if(rows[pivot][col]===0)return 0;
   if(pivot!==col){[rows[pivot],rows[col]]=[rows[col],rows[pivot]];sign=-sign;}
   const p=rows[col][col];if(p<0)sign=-sign;logDet+=Math.log(Math.abs(p));
   for(let r=col+1;r<size;r++){const factor=rows[r][col]/p;for(let k=col+1;k<size;k++)rows[r][k]-=factor*rows[col][k];}
  }
  const logMagnitude=logScale+logDet;
  if(logMagnitude>Math.log(Number.MAX_VALUE))throw new RangeError("Determinant exceeds the supported numeric range.");
  if(logMagnitude<Math.log(Number.MIN_VALUE))return 0;
  return sign*Math.exp(logMagnitude);
 }
 function det2(a){
  matrix(a,2,2,"A");
  const p=a[0]*a[3],q=a[1]*a[2],direct=p-q;
  return Number.isFinite(p)&&Number.isFinite(q)&&Number.isFinite(direct)?direct:determinant(a,2);
 }
 function det3(a){
  matrix(a,3,3,"A");
  const p1=a[0]*(a[4]*a[8]-a[5]*a[7]);
  const p2=a[1]*(a[3]*a[8]-a[5]*a[6]);
  const p3=a[2]*(a[3]*a[7]-a[4]*a[6]);
  const direct=p1-p2+p3;
  return [p1,p2,p3,direct].every(Number.isFinite)?direct:determinant(a,3);
 }
 function dot2(a0,a1,b0,b1){
  const p1=a0*b0,p2=a1*b1,direct=p1+p2;
  if(Number.isFinite(p1)&&Number.isFinite(p2)&&Number.isFinite(direct))return direct;
  const sa=Math.max(Math.abs(a0),Math.abs(a1)),sb=Math.max(Math.abs(b0),Math.abs(b1));if(sa===0||sb===0)return 0;
  const sum=(a0/sa)*(b0/sb)+(a1/sa)*(b1/sb);if(sum===0)return 0;
  const logMagnitude=Math.log(sa)+Math.log(sb)+Math.log(Math.abs(sum));
  if(logMagnitude>Math.log(Number.MAX_VALUE))throw new RangeError("Matrix product result exceeds the supported numeric range.");
  if(logMagnitude<Math.log(Number.MIN_VALUE))return 0;
  return Math.sign(sum)*Math.exp(logMagnitude);
 }
 function multiply2(a,b){matrix(a,2,2,"A");matrix(b,2,2,"B");return [dot2(a[0],a[1],b[0],b[2]),dot2(a[0],a[1],b[1],b[3]),dot2(a[2],a[3],b[0],b[2]),dot2(a[2],a[3],b[1],b[3])];}
 root.ZerashMatrixAnalysis=Object.freeze({det2,det3,multiply2});
})(typeof window!=="undefined"?window:globalThis);
