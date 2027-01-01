"use strict";
(function(root){
  function finite(v,n){if(!Number.isFinite(v))throw new TypeError((n||"Input")+" must be finite.");}
  function check(v,n){finite(v,n);}
  function electrical(mode,a,b,c){
    [a,b,c].forEach((v,i)=>{if(v!==undefined)check(v,["A","B","C"][i]);});
    let value,unit,formula,assumptions,details;
    switch(mode){
      case "voltage": value=a*b;unit="V";formula="V = I × R";assumptions="DC or resistive load; signed current and resistance follow the entered convention.";break;
      case "current": if(b===0)throw new RangeError("Resistance must not be zero.");value=a/b;unit="A";formula="I = V / R";assumptions="Ohmic element with non-zero resistance.";break;
      case "resistance": if(b===0)throw new RangeError("Current must not be zero.");value=a/b;unit="Ω";formula="R = V / I";assumptions="Ohmic equivalent resistance; current must be non-zero.";break;
      case "power": value=a*b;unit="W";formula="P = V × I";assumptions="Instantaneous or DC power; for AC real power requires power factor unless voltage and current are already in-phase values.";break;
      case "threephase": if(a<0||b<0||c<0||c>1)throw new RangeError("Line voltage/current must be non-negative and power factor 0–1.");value=(a*(b*c))*Math.sqrt(3);unit="W";formula="P = √3 × V(line-line) × I(line) × PF";assumptions="Balanced three-phase system; line-to-line RMS voltage, line RMS current and displacement power factor.";break;
      case "divider": if(b<=0||c<=0)throw new RangeError("Both resistances must be positive.");{const scale=Math.max(b,c);const ratio=(c/scale)/((b/scale)+(c/scale));value=a*ratio;}unit="V";formula="Vout = Vin × R₂ / (R₁ + R₂)";assumptions="Unloaded divider; output load resistance is assumed infinite.";break;
      case "battery": if(a<=0||b<=0)throw new RangeError("Capacity and load must be positive.");value=a/b;unit="h";formula="Time (h) = Capacity (mAh) / Load (mA)";assumptions="Ideal estimate; excludes discharge-rate effects, conversion losses, battery ageing, temperature and cutoff voltage.";break;
      case "led": if(a<=b||c<=0)throw new RangeError("Supply must exceed LED forward voltage and current must be positive.");value=(a-b)/(c/1000);unit="Ω";formula="R = (Vs − Vf) / I";assumptions="Single LED forward-voltage approximation; current is converted from mA to A; select a suitable resistor power rating separately.";break;
      case "rc": if(a<=0||b<=0)throw new RangeError("Resistance and capacitance must be positive.");value=a*b;unit="s";formula="τ = R × C";assumptions="First-order series RC model; one time constant reaches about 63.2% of the final step response.";break;
      default:throw new Error("Unsupported electrical mode.");
    }
    finite(value,"Result");return {value,unit,formula,assumptions};
  }
  function roof(rise,run){[rise,run].forEach((v,i)=>check(v,i?"Run":"Rise"));if(rise<0||run<=0)throw new RangeError("Rise must be non-negative and run positive.");const ratio=rise/run,angle=Math.atan2(rise,run)*180/Math.PI,slope=ratio*100,rafter=Math.hypot(rise,run);[angle,slope,rafter].forEach(v=>finite(v,"Roof result"));return {angle,slope,rafter,formula:"θ = atan(rise/run); slope = rise/run × 100; rafter = √(rise² + run²)",assumptions:"Rise and horizontal run must use the same length unit. Rafter length excludes overhang, ridge/seat cuts and construction allowances."};}
  function architecture(mode,a,b,c){
    [a,b,c].forEach((v,i)=>{if(v!==undefined)check(v,["A","B","C"][i]);});
    let value,unit,formula,assumptions,details;
    switch(mode){
      case "pythag":if(a<0||b<0)throw new RangeError("Lengths cannot be negative.");value=Math.hypot(a,b);unit="same length unit";formula="c = √(a² + b²)";assumptions="Right-angled triangle; both legs use the same unit.";break;
      case "volume":if(a<=0||b<=0||c<=0)throw new RangeError("Dimensions must be positive.");value=a*b*c;unit="cubic input units";formula="V = length × width × depth";assumptions="Rectangular prism; all dimensions use the same unit.";break;
      case "trapezoid":if(a<0||b<0||c<0)throw new RangeError("Dimensions cannot be negative.");{const scale=Math.max(a,b);value=scale===0?0:scale*(c*((a/scale+b/scale)/2));}unit="square input units";formula="A = (a + b) × h / 2";assumptions="a and b are the parallel sides; h is perpendicular separation.";break;
      case "circle-seg":if(a<0||b<0||b>360)throw new RangeError("Radius must be non-negative and angle 0–360 degrees.");{const t=b*Math.PI/180;const delta=Math.abs(t)<1e-3?t*t*t*(1/6-t*t/120+t*t*t*t/5040):t-Math.sin(t);value=.5*a*a*delta;}unit="square input units";formula="A = r²/2 × (θ − sin θ), θ in radians";assumptions="Minor/major circular segment determined by central angle 0–360°; a small-angle series avoids cancellation near zero; radius is the input length unit.";break;
      case "heron":if(a<=0||b<=0||c<=0||a+b<=c||a+c<=b||b+c<=a)throw new RangeError("Sides must be positive and satisfy triangle inequality.");{const sides=[a,b,c].sort((x,y)=>y-x);const [x,y,z]=sides;const factors=[x+(y+z),z-(x-y),z+(x-y),x+(y-z)];if(factors.some(v=>v<=0))throw new RangeError("Sides must form a non-degenerate triangle.");value=.25*factors.reduce((product,factor)=>product*Math.sqrt(factor),1);}unit="square input units";formula="A = √[s(s−a)(s−b)(s−c)], s = (a+b+c)/2";assumptions="Three side lengths use the same unit and form a non-degenerate triangle.";break;
      case "rebar":if(a<=0||b<0)throw new RangeError("Diameter must be positive and length non-negative.");value=a*((a*b)/162);unit="kg";formula="Mass ≈ (d²/162) × length";assumptions="Approximation for nominal steel bar mass; diameter in mm and length in m; actual manufacturer mass may vary.";break;
      case "beam":if(a<0||b<=0||![1,2].includes(c))throw new RangeError("Load non-negative, span positive, type 1 or 2.");value=c===2?a*(b/8)*b:a*(b/4);unit="kN·m";formula=c===2?"Mmax = wL²/8":"Mmax = PL/4";assumptions=c===2?"Simply supported beam with full-span uniformly distributed load w; a is kN/m and b is m.":"Simply supported beam with a central point load P; a is kN and b is m. This is a bending-moment estimate, not a structural safety check.";break;
      case "stairs":{
        if(a<=0||b<=0||c<=0)throw new RangeError("Total rise, tread depth and maximum riser must be positive.");
        const risers=Math.ceil(a/c),actualRiser=a/risers,treads=Math.max(0,risers-1),run=treads*b;
        finite(run,"Stair run");value=run;unit="mm total run";details={risers,actualRiser,treads,treadDepth:b,totalRun:run};
        formula="Risers = ceil(total rise / maximum riser); treads = max(0, risers − 1); run = treads × tread depth";
        assumptions="Preliminary layout estimate only. Verify local regulations, uniformity, headroom, landings, handrails and complete stair design.";break;
      }
      case "concrete":{
        if(a<=0||(b!==undefined&&b!==7))throw new RangeError("Enter positive wet volume; this fixed illustrative mix requires seven total parts (1:2:4).");
        const dryVolume=a*1.54,cement=(dryVolume/7)*1440,sand=(dryVolume/7)*2*1600,aggregate=(dryVolume/7)*4*1500;
        [dryVolume,cement,sand,aggregate].forEach(v=>finite(v,"Concrete estimate"));
        value=cement;unit="kg cement";details={dryVolume,cement,sand,aggregate};
        formula="Dry volume = wet volume × 1.54; 1:2:4 quantities by volume with assumed bulk densities";
        assumptions="Illustrative material estimate only; not a mix design. Verify grade, water/cement ratio, aggregate grading, moisture, yield, wastage and supplier densities with the project engineer.";break;
      }
      default:throw new Error("Unsupported architecture mode.");
    }
    finite(value,"Result");return {value,unit,formula,assumptions,...(details?{details}:{})};
  }
  root.ZerashEngineeringAnalysis=Object.freeze({electrical,roof,architecture});
})(typeof window!=="undefined"?window:globalThis);
