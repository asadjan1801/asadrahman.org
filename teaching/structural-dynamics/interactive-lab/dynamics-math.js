/* Structural Dynamics Virtual Lab: the calculations. SI units throughout.
   A plain browser script; it also exports to Node, so tests/dynamics-math.test.mjs checks the code that runs in the lab. */
"use strict";
const PI=Math.PI, clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), fmt=(x,d=3)=>Number.isFinite(x)?Number(x).toFixed(d):'—';
/* Largest absolute value. A loop, because Math.max(...array) fails on long records. */
function peakOf(values){let peak=0;for(const x of values)peak=Math.max(peak,Math.abs(x));return peak}

/* --- Plot helpers --- */
/* Round tick values (1, 2, 2.5 or 5 × 10ⁿ) from 0 up to max, with labels that are exact. */
function axisTicks(max,target=5.5){
  if(!(max>0)||!Number.isFinite(max))return[{value:0,label:'0'}];
  const rough=max/target,power=10**Math.floor(Math.log10(rough)),steps=[1,2,2.5,5,10].map(m=>m*power).filter(s=>s<=max*(1+1e-9)),step=steps.find(s=>s>=rough*(1-1e-9))||steps.at(-1),count=Math.floor(max/step*(1+1e-9));
  const digits=Math.max(0,-Math.floor(Math.log10(step)+1e-9)+(Math.abs(step/power-2.5)<1e-6?1:0)),scientific=max>=1e5||max<1e-3;
  return Array.from({length:count+1},(_,i)=>{const value=Number((i*step).toPrecision(12));return{value,label:!value?'0':scientific?value.toExponential().replace('e+','e'):value.toFixed(digits)}});
}
/* Sample positions for a frequency sweep: an even grid plus extra points around each sharp peak, so light damping is not cut short. */
function sweepPoints(max,peaks,width,count=300){
  const points=Array.from({length:count+1},(_,i)=>max*i/count);
  for(const peak of peaks)for(let i=-40;i<=40;i++){const x=peak+Math.sign(i)*(i/40)**2*8*width;if(x>=0&&x<=max)points.push(x)}
  return points.sort((a,b)=>a-b);
}

/* --- Equation of motion and free vibration --- */
function formulationCalc(v,kind){let rhs=kind==='force'?v.p:-v.m*v.ag,a=(rhs-v.c*v.vel-v.k*v.u)/v.m;return{rhs,a,fI:-v.m*a,fD:-v.c*v.vel,fS:-v.k*v.u}}
function freeCalc(v,t){let wn=Math.sqrt(v.k/v.m),cc=2*v.m*wn,z=v.c/cc,x;if(z<1-1e-4){let wd=wn*Math.sqrt(1-z*z),A=v.x0,B=(v.v0+z*wn*v.x0)/wd;x=Math.exp(-z*wn*t)*(A*Math.cos(wd*t)+B*Math.sin(wd*t))}else if(z<=1+1e-4){x=Math.exp(-wn*t)*(v.x0+(v.v0+wn*v.x0)*t)}else{let s=Math.sqrt(z*z-1),r1=-wn*(z-s),r2=-wn*(z+s),A=(v.v0-r2*v.x0)/(r1-r2),B=v.x0-A;x=A*Math.exp(r1*t)+B*Math.exp(r2*t)}return{x,wn,cc,z,wd:z<1?wn*Math.sqrt(1-z*z):NaN}}

/* --- Harmonic loading, damping identification and base motion --- */
function forcedCalc(v,r=v.r){let M=1/Math.sqrt((1-r*r)**2+(2*v.z*r)**2);return{M,X:v.F/v.k*M,phi:Math.atan2(2*v.z*r,1-r*r)}}
function forcedTime(v,t){let q=forcedCalc(v),wn=Math.sqrt(v.k/v.m),Om=v.r*wn,wd=wn*Math.sqrt(Math.max(0,1-v.z*v.z)),up=q.X*Math.sin(Om*t-q.phi),A=q.X*Math.sin(q.phi),B=wd?(-q.X*Om*Math.cos(q.phi)+v.z*wn*A)/wd:0,uh=Math.exp(-v.z*wn*t)*(A*Math.cos(wd*t)+B*Math.sin(wd*t));return{up,uh,total:up+uh}}
function hpCalc(z,fn){let rp= z<1/Math.sqrt(2)?Math.sqrt(1-2*z*z):0,peak=1/Math.sqrt((1-rp*rp)**2+(2*z*rp)**2),target=peak/Math.sqrt(2),roots=[];for(let i=1;i<=6000;i++){let a=3*(i-1)/6000,b=3*i/6000,fa=1/Math.sqrt((1-a*a)**2+(2*z*a)**2)-target,fb=1/Math.sqrt((1-b*b)**2+(2*z*b)**2)-target;if(fa*fb<=0)roots.push((a+b)/2)}return{peak,target,f1:(roots[0]||NaN)*fn,f2:(roots[1]||NaN)*fn,rp}}
function tr(z,r){return Math.sqrt((1+(2*z*r)**2)/((1-r*r)**2+(2*z*r)**2))}

/* --- Periodic loading --- */
function waveValue(kind,x){let a=((x%(2*PI))+2*PI)%(2*PI);if(kind==='square')return Math.sin(a)>=0?1:-1;if(kind==='triangle')return 2/PI*Math.asin(Math.sin(a));if(kind==='saw')return a/PI-1;if(kind==='pulse')return a<PI/2?1:0;if(kind==='half')return Math.max(0,Math.sin(a));return Math.sin(a)}
const fourierMemo={};
function fourierCoeffs(kind,N){let key=kind+N;if(fourierMemo[key])return fourierMemo[key];let M=1440,a0=0,a=Array(N+1).fill(0),b=Array(N+1).fill(0);for(let j=0;j<M;j++){let x=2*PI*(j+.5)/M,y=waveValue(kind,x);a0+=y/M;for(let n=1;n<=N;n++){a[n]+=2*y*Math.cos(n*x)/M;b[n]+=2*y*Math.sin(n*x)/M}}return fourierMemo[key]={a0,a,b}}

/* --- Non-periodic loading --- */
function stepRatio(t,z,wn){if(t<0)return 0;let wd=wn*Math.sqrt(1-z*z);return 1-Math.exp(-z*wn*t)*(Math.cos(wd*t)+(z*wn/wd)*Math.sin(wd*t))}
function nonForce(type,t,d,P){if(t<0)return 0;if(type==='step')return P;if(type==='pulse'||type==='impulse')return t<=d?P:0;if(type==='ramp')return P*Math.min(t/d,1);if(type==='arbitrary'){if(t<=d)return P*Math.sin(PI*t/d);let s=t-1.35*d;if(s>=0&&s<=.7*d)return-.6*P*Math.sin(PI*s/(.7*d));return 0}return 0}
function nonPeriodicData(v,type){let wn=Math.sqrt(v.k/v.m),wd=wn*Math.sqrt(1-v.z*v.z),T=2*PI/wn,d=v.duration*T,tmax=v.horizon*T,n=440,dt=tmax/n,load=[],response=[],pseudo=[],approx=[],compare=[];for(let i=0;i<=n;i++){let t=i*dt,x=t/T,p=nonForce(type,t,d,v.P),R;if(type==='step')R=stepRatio(t,v.z,wn);else if(type==='pulse'||type==='impulse')R=stepRatio(t,v.z,wn)-stepRatio(t-d,v.z,wn);else{let u=0;for(let j=0;j<i;j++){let tau=(j+.5)*dt,lag=t-tau,pp=nonForce(type,tau,d,v.P);u+=pp*Math.exp(-v.z*wn*lag)*Math.sin(wd*lag)/(v.m*wd)*dt}R=v.k*u/v.P}load.push([x,p/v.P]);response.push([x,R]);pseudo.push([x,p/v.P]);if(type==='impulse'){let J=v.P*d,Ri=v.k/v.P*(J/(v.m*wd))*Math.exp(-v.z*wn*t)*Math.sin(wd*t);approx.push([x,Ri]);compare.push([x,.5*(stepRatio(t,v.z,wn)-stepRatio(t-2*d,v.z,wn))])}}let peak=Math.max(...response.map(p=>Math.abs(p[1]))),peakIndex=response.findIndex(p=>Math.abs(p[1])>=.999*peak),max={value:response[peakIndex][1],time:response[peakIndex][0],index:peakIndex};let error=0;if(type==='impulse'){let scale=Math.max(.0001,...response.map(p=>Math.abs(p[1])));error=Math.max(...response.map((p,i)=>Math.abs(p[1]-approx[i][1])))/scale}return{wn,wd,T,d,tmax,load,response,pseudo,approx,compare,max,error}}

/* Shock spectra: the maximum response against pulse duration or rise time. Time is in natural periods, so Tₙ = 1 and ωₙ = 2π, and the
   response ratio R = ku/p₀ depends only on the load shape, the duration ratio and damping. */
function shockResponse(type,ratio,z){
  const wn=2*PI,wd=wn*Math.sqrt(1-z*z),step=t=>stepRatio(t,z,wn);
  if(type==='step')return step;
  if(type==='pulse'||type==='impulse')return t=>step(t)-step(t-ratio);
  /* A ramp is a train of small steps, so its response is the integral of the step response. */
  const area=t=>t<=0?0:t-2*z/wn+Math.exp(-z*wn*t)*(2*z/wn*Math.cos(wd*t)+(2*z*z-1)/wd*Math.sin(wd*t));
  if(type==='ramp')return t=>(area(t)-area(t-ratio))/ratio;
  const dt=Math.min(.005,ratio/40),n=Math.ceil((3*ratio+1.5)/dt),u=pwExact(Array.from({length:n+1},(_,i)=>wn*wn*nonForce(type,i*dt,ratio,1)),dt,wn,z).u;
  return t=>u[clamp(Math.round(t/dt),0,n)];
}
function shockMaximum(type,ratio,z){
  const R=shockResponse(type,ratio,z),end=(type==='step'?0:type==='arbitrary'?2.05*ratio:ratio)+1.25,n=Math.ceil(end*400),values=Array.from({length:n+1},(_,i)=>Math.abs(R(end*i/n)));
  const value=peakOf(values);return{value,time:end*values.findIndex(x=>x>=value*(1-1e-5))/n};
}

/* --- General loading: Duhamel quadrature and direct integration --- */
/* The time step is used exactly as entered; the last step ends at or just before 4Tₙ. */
const stepsInFourPeriods=ratio=>Math.floor(4/ratio+1e-9);
function numericLoad(type,t,d,P){if(type==='step')return P;if(type==='pulse')return t<=d?P:0;if(type==='ramp')return P*Math.min(1,t/d);if(type==='double'){if(t<=d)return P;if(t>=1.5*d&&t<=2.2*d)return-.6*P;return 0}return 0}
function duhamelDiscrete(p,dt,m,wn,z,method){let wd=wn*Math.sqrt(1-z*z),u=Array(p.length).fill(0),h=s=>s<0?0:Math.exp(-z*wn*s)*Math.sin(wd*s)/(m*wd);for(let i=1;i<p.length;i++){let sum=0;if(method==='left'){for(let j=0;j<i;j++)sum+=p[j]*h((i-j)*dt);u[i]=dt*sum}else if(method==='trap'){for(let j=0;j<=i;j++)sum+=(j===0||j===i ? .5 : 1)*p[j]*h((i-j)*dt);u[i]=dt*sum}else{let end=i%2===0?i:i-1;for(let j=0;j<=end;j++)sum+=(j===0||j===end?1:j%2?4:2)*p[j]*h((i-j)*dt);u[i]=dt/3*sum;if(i%2)u[i]+=.5*dt*(p[i-1]*h(dt)+p[i]*h(0))}}return u}
function newmark(p,dt,m,c,k,gamma,beta){let u=Array(p.length).fill(0),v=Array(p.length).fill(0),a=Array(p.length).fill(0);a[0]=(p[0]-c*v[0]-k*u[0])/m;let kt=k+gamma/(beta*dt)*c+m/(beta*dt*dt),A=m/(beta*dt)+gamma/beta*c,B=m/(2*beta)+dt*(gamma/(2*beta)-1)*c;for(let i=0;i<p.length-1;i++){let du=(p[i+1]-p[i]+A*v[i]+B*a[i])/kt,dv=gamma/(beta*dt)*du-gamma/beta*v[i]+dt*(1-gamma/(2*beta))*a[i],da=du/(beta*dt*dt)-v[i]/(beta*dt)-a[i]/(2*beta);u[i+1]=u[i]+du;v[i+1]=v[i]+dv;a[i+1]=a[i]+da}return{u,v,a,kt}}
function centralDifference(p,dt,m,c,k){let n=p.length,u=Array(n).fill(0),v=Array(n).fill(0),a=Array(n).fill(0);a[0]=(p[0]-c*v[0]-k*u[0])/m;let uPrev=u[0]-dt*v[0]+dt*dt/2*a[0],kt=m/(dt*dt)+c/(2*dt),A=m/(dt*dt)-c/(2*dt),B=k-2*m/(dt*dt);for(let i=0;i<n-1;i++){let um=i?u[i-1]:uPrev;u[i+1]=(p[i]-A*um-B*u[i])/kt;if(i){v[i]=(u[i+1]-um)/(2*dt);a[i]=(u[i+1]-2*u[i]+um)/(dt*dt)}}v[n-1]=(u[n-1]-u[n-2])/dt;a[n-1]=(p[n-1]-c*v[n-1]-k*u[n-1])/m;return{u,v,a,kt}}
const DIRECT_METHODS={linear:{name:'Linear acceleration',run:(p,dt,m,c,k)=>newmark(p,dt,m,c,k,.5,1/6),limit:Math.sqrt(3)/PI},average:{name:'Average acceleration',run:(p,dt,m,c,k)=>newmark(p,dt,m,c,k,.5,.25),limit:Infinity},central:{name:'Central difference',run:centralDifference,limit:1/PI}};
function linearAcceleration(p,dt,m,c,k){let u=Array(p.length).fill(0),v=Array(p.length).fill(0),a=Array(p.length).fill(0);a[0]=(p[0]-c*v[0]-k*u[0])/m;let kt=k+3*c/dt+6*m/(dt*dt);for(let i=0;i<p.length-1;i++){let dp=p[i+1]-p[i],dpt=dp+m*(6*v[i]/dt+3*a[i])+c*(3*v[i]+dt*a[i]/2),du=dpt/kt,dv=3*du/dt-3*v[i]-dt*a[i]/2,da=6*du/(dt*dt)-6*v[i]/dt-3*a[i];u[i+1]=u[i]+du;v[i+1]=v[i]+dv;a[i+1]=a[i]+da}return{u,v,a,kt}}
function numericalData(v,type,method,directMethod='linear',overrides=new Map()){let wn=Math.sqrt(v.k/v.m),T=2*PI/wn,dt=v.dtRatio*T,n=stepsInFourPeriods(v.dtRatio),actualDt=dt,d=v.duration*T,t=Array.from({length:n+1},(_,i)=>i*actualDt),p=t.map((x,i)=>overrides.has(i)?overrides.get(i):numericLoad(type,x,d,v.P)),hasManual=[...overrides.keys()].some(i=>i<=n),c=2*v.z*v.m*wn,duh=duhamelDiscrete(p,actualDt,v.m,wn,v.z,method),direct=DIRECT_METHODS[directMethod].run(p,actualDt,v.m,c,v.k),ref=t.map(x=>!hasManual&&type==='step'?v.P/v.k*stepRatio(x,v.z,wn):!hasManual&&type==='pulse'?v.P/v.k*(stepRatio(x,v.z,wn)-stepRatio(x-d,v.z,wn)):NaN);let base=ref.every(Number.isFinite)?ref:duh,scale=Math.max(1e-8,...base.map(Math.abs)),errD=Math.max(...duh.map((x,i)=>Math.abs(x-base[i])))/scale,directPeak=Math.max(...direct.u.map(x=>Number.isFinite(x)?Math.abs(x):Infinity)),diverged=!Number.isFinite(directPeak)||directPeak>1e3*scale||(actualDt/T>DIRECT_METHODS[directMethod].limit&&directPeak>5*scale),errI=diverged?Infinity:Math.max(...direct.u.map((x,i)=>Math.abs(x-base[i])))/scale,residual=Math.max(...p.map((x,i)=>Math.abs(x-v.m*direct.a[i]-c*direct.v[i]-v.k*direct.u[i])));return{directMethod,diverged,wn,T,dt:actualDt,n,d,t,p,duh,direct,ref,errD,errI,residual,scale,hasManual}}

/* --- Bilinear hysteresis --- */
function nonlinearLoad(type,t,d,P){if(type==='blast')return t<=d?P*(1-t/d):0;if(type==='pulse')return t<=d?P:0;if(type==='cyclic')return t<=2*d?P*Math.sin(2*PI*t/d):0;return 0}
function bilinearEval(u,up,k,fy,H){let trial=k*(u-up),xi=trial-H*up;if(Math.abs(xi)<=fy)return{f:trial,kt:k,up};let dg=(Math.abs(xi)-fy)/(k+H),next=up+dg*Math.sign(xi);return{f:k*(u-next),kt:k*H/(k+H),up:next}}
function nonlinearResponse(v,type,overrides=new Map()){let wn=Math.sqrt(v.k/v.m),T=2*PI/wn,dt=v.dtRatio*T,n=stepsInFourPeriods(v.dtRatio),d=v.duration*T,c=2*v.z*v.m*wn,beta=1/6,gamma=.5,H=v.alpha>=.999?1e9:v.alpha*v.k/(1-v.alpha),t=Array.from({length:n+1},(_,i)=>i*dt),p=t.map((x,i)=>overrides.has(i)?overrides.get(i):nonlinearLoad(type,x,d,v.P)),elastic=linearAcceleration(p,dt,v.m,c,v.k),u=Array(n+1).fill(0),vel=Array(n+1).fill(0),acc=Array(n+1).fill(0),fs=Array(n+1).fill(0),up=Array(n+1).fill(0);acc[0]=p[0]/v.m;let Eh=0,yieldSteps=0,maxIter=0;for(let i=0;i<n;i++){let uPred=u[i]+dt*vel[i]+dt*dt*(.5-beta)*acc[i],vPred=vel[i]+dt*(1-gamma)*acc[i],guess=uPred,state;for(let it=0;it<15;it++){state=bilinearEval(guess,up[i],v.k,v.fy,H);let anew=(guess-uPred)/(beta*dt*dt),vnew=vPred+gamma*dt*anew,res=p[i+1]-v.m*anew-c*vnew-state.f,keff=v.m/(beta*dt*dt)+c*gamma/(beta*dt)+state.kt,inc=res/keff;guess+=inc;maxIter=Math.max(maxIter,it+1);if(Math.abs(inc)<1e-10)break}state=bilinearEval(guess,up[i],v.k,v.fy,H);u[i+1]=guess;up[i+1]=state.up;fs[i+1]=state.f;acc[i+1]=(u[i+1]-uPred)/(beta*dt*dt);vel[i+1]=vPred+gamma*dt*acc[i+1];let dup=up[i+1]-up[i];if(Math.abs(dup)>1e-10){yieldSteps++;Eh+=v.fy*Math.abs(dup)}}return{wn,T,dt,n,t,p,u,vel,acc,fs,up,elastic,Eh,yieldSteps,maxIter,c}}

/* --- Ground motion and response spectra --- */
/* Three deterministic records. "broadband" is random-phase noise with a Clough–Penzien (filtered Kanai–Tajimi) spectrum on
   firm ground, shaped by a build-up / strong-motion / decay envelope and scaled to 0.35 g. It is synthetic, not a recorded earthquake. */
function broadbandMotion(){
  const dt=.01,duration=24,n=Math.round(duration/dt),df=.05,wg=15.6,zg=.6,wf=1.6,zf=.6,waves=[];
  let seed=20260112;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let f=.1;f<=15;f+=df){
    const w=2*PI*(f+df*(random()-.5)),g=(w/wg)**2,l=(w/wf)**2;
    const ground=(1+4*zg*zg*g)/((1-g)**2+4*zg*zg*g),lowCut=l*l/((1-l)**2+4*zf*zf*l);
    waves.push([w,Math.sqrt(ground*lowCut),2*PI*random()]);
  }
  const envelope=t=>t<2?(t/2)**2:t<9?1:Math.exp(-.28*(t-9))*Math.min(1,(duration-t)/2);
  const t=Array.from({length:n+1},(_,i)=>i*dt),noise=t.map(x=>envelope(x)*waves.reduce((sum,[w,amp,phase])=>sum+amp*Math.sin(w*x+phase),0));
  /* Baseline correction: remove the small trend c₁τ + c₂τ² that would leave the ground moving, and displaced, at the end. */
  const {endV,endD}=integrateGround(noise,dt),v=endV/duration,d=endD/duration**2,c1=12*d*2-6*v,c2=12*v-36*d,raw=noise.map((x,i)=>x-c1*(i/n)-c2*(i/n)**2),scale=.35*9.81/peakOf(raw);
  return{t,a:raw.map(x=>x*scale),name:'broadband'};
}
const motionMemo={};
function builtInMotion(kind){return motionMemo[kind]||(motionMemo[kind]=kind==='broadband'?broadbandMotion():kind==='elcentro'?elCentroMotion():simpleMotion(kind))}
/* The recorded El Centro 1940 motion. Its data and source are in el-centro-1940.js. */
function elCentroMotion(){
  const record=typeof EL_CENTRO_1940!=='undefined'?EL_CENTRO_1940:require('./el-centro-1940.js');
  return{t:record.values.map((_,i)=>i*record.dt),a:record.values.map(x=>x/1000),name:'elcentro',published:{V:record.peakVelocity,D:record.peakDisplacement},longestPeriod:record.longestPeriod};
}
/* Ground velocity and displacement from rest, for an acceleration that is linear between samples. */
function integrateGround(a,dt){
  let v=0,d=0,V=0,D=0;
  for(let i=1;i<a.length;i++){d+=v*dt+(2*a[i-1]+a[i])*dt*dt/6;v+=(a[i-1]+a[i])*dt/2;V=Math.max(V,Math.abs(v));D=Math.max(D,Math.abs(d))}
  return{V,D,endV:v,endD:d};
}
/* Peak ground acceleration, velocity and displacement. V and D are given only if they can be trusted: published with the record, or
   integrated from a record that leaves the ground at rest. A drifting record has no meaningful long-period response either. */
function groundPeaks(motion){
  const A=peakOf(motion.a);if(motion.published)return{A,...motion.published,longestPeriod:motion.longestPeriod};
  const q=integrateGround(motion.a,motion.t[1]-motion.t[0]),atRest=Math.abs(q.endV)<=.05*q.V;
  return atRest?{A,V:q.V,D:q.D,longestPeriod:50}:{A,V:NaN,D:NaN,longestPeriod:10};
}
function simpleMotion(kind){let dt=.02,dur=kind==='resonant'?12:4,n=Math.round(dur/dt),t=Array.from({length:n+1},(_,i)=>i*dt),a=t.map(x=>{if(kind==='resonant')return .25*9.81*Math.sin(2*PI*.9*x)*Math.sin(PI*x/dur)**2;if(x<.45)return .6*9.81*Math.sin(PI*x/.45);if(x<.9)return-.28*9.81*Math.sin(PI*(x-.45)/.45);return 0});return{t,a,name:kind}}
/* Reads an earthquake record as text. Returns {t,a,format,note,unit} or {error}. Two layouts are accepted:
   PEER .AT2 (header with NPTS and DT, then values only) and two columns, time then acceleration. Nothing is guessed silently. */
const MOTION_LIMIT=200000;
function parseMotion(text){
  const lines=String(text).replace(/^\uFEFF/,'').split(/\r\n|\n|\r/),number='[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?';
  const toNumbers=line=>line.trim().split(/[\s,;]+/).filter(Boolean).map(Number);
  const header=lines.findIndex((line,i)=>i<12&&/NPTS/i.test(line));
  if(header>=0){
    const about=lines.slice(0,header+1).join(' ');
    if(/(VELOCITY|DISPLACEMENT) TIME SERIES/i.test(about))return{error:'This file holds velocity or displacement. Choose the acceleration file (.AT2).'};
    const named=lines[header].match(new RegExp('DT\\s*=\\s*('+number+')','i')),older=lines[header].match(new RegExp('^\\s*\\d+[\\s,]+('+number+')')),dt=Number((named||older||[])[1]);
    if(!(dt>0))return{error:'The header mentions NPTS, but no time step DT could be read from it.'};
    const count=Number((lines[header].match(/NPTS\s*=\s*(\d+)/i)||lines[header].match(/^\s*(\d+)/)||[])[1]),a=[];
    for(const line of lines.slice(header+1))for(const x of toNumbers(line)){if(!Number.isFinite(x))return{error:`“${line.trim().slice(0,40)}” is not a row of numbers.`};a.push(x)}
    if(a.length<3)return{error:'No acceleration values were found after the header.'};
    if(a.length>MOTION_LIMIT)return{error:`The record has more than ${MOTION_LIMIT.toLocaleString('en')} points.`};
    return{t:a.map((_,i)=>i*dt),a,format:'PEER',unit:/UNITS OF G\b/i.test(about)?'g':null,note:count&&count!==a.length?`The header promises ${count} values, but the file has ${a.length}.`:''};
  }
  const rows=[];
  for(const line of lines){
    if(!line.trim())continue;
    const values=toNumbers(line),numeric=values.length&&values.every(Number.isFinite);
    if(!numeric){if(rows.length)return{error:`“${line.trim().slice(0,40)}” is not a row of numbers.`};continue}
    if(values.length<2)return{error:'Only one column was found. Add a time column, or use a PEER .AT2 file with NPTS and DT in its header.'};
    rows.push(values);
  }
  if(rows.length<3)return{error:'At least three rows of time and acceleration are needed.'};
  if(rows.length>MOTION_LIMIT)return{error:`The record has more than ${MOTION_LIMIT.toLocaleString('en')} points.`};
  for(let i=1;i<rows.length;i++)if(!(rows[i][0]>rows[i-1][0]))return{error:`The first column must be time and must increase in every row. It does not at row ${i+1}. For a PEER file, keep its header lines.`};
  return{t:rows.map(r=>r[0]),a:rows.map(r=>r[1]),format:'columns',unit:null,note:rows[0].length>2?`The file has ${rows[0].length} columns: column 1 was read as time and column 2 as acceleration.`:''};
}
const ACCELERATION_UNITS={g:9.81,si:1,gal:.01};
/* Same record on a uniform time step, in m/s². */
function resampleMotion(source,factor){
  const n=source.t.length,start=source.t[0],dt=(source.t[n-1]-start)/(n-1),t=Array.from({length:n},(_,i)=>i*dt);let j=0;
  const a=t.map(x=>{const target=x+start;while(j<n-2&&source.t[j+1]<target)j++;const f=(target-source.t[j])/(source.t[j+1]-source.t[j]||1);return(source.a[j]+f*(source.a[j+1]-source.a[j]))*factor});
  return{t,a,name:'uploaded'};
}
/* Piecewise-exact (Nigam–Jennings) recurrence for ü+2ξωu̇+ω²u=p(t) with p linear within each step: exact at the samples and unconditionally stable. */
function pwCoefficients(dt,wn,z){let k=wn*wn,r=Math.sqrt(1-z*z),wd=wn*r,e=Math.exp(-z*wn*dt),s=Math.sin(wd*dt),c=Math.cos(wd*dt),A=e*(z/r*s+c),B=e*s/wd,C=(2*z/(wn*dt)+e*(((1-2*z*z)/(wd*dt)-z/r)*s-(1+2*z/(wn*dt))*c))/k,D=(1-2*z/(wn*dt)+e*((2*z*z-1)/(wd*dt)*s+2*z/(wn*dt)*c))/k,A1=-e*wn/r*s,B1=e*(c-z/r*s),C1=(-1/dt+e*((wn/r+z/(dt*r))*s+c/dt))/k,D1=(1-e*(z/r*s+c))/(k*dt);return{A,B,C,D,A1,B1,C1,D1}}
function pwExact(p,dt,wn,z){let k=wn*wn,{A,B,C,D,A1,B1,C1,D1}=pwCoefficients(dt,wn,z),n=p.length,u=Array(n).fill(0),v=Array(n).fill(0),a=Array(n).fill(0);a[0]=p[0];for(let i=0;i<n-1;i++){u[i+1]=A*u[i]+B*v[i]+C*p[i]+D*p[i+1];v[i+1]=A1*u[i]+B1*v[i]+C1*p[i]+D1*p[i+1];a[i+1]=p[i+1]-2*z*wn*v[i+1]-k*u[i+1]}return{u,v,a}}
/* A record sampled every 0.02 s gives a 0.06 s oscillator only three points per cycle, so its peak would fall between them. Each step is
   therefore split until the oscillator gets at least 32 points per cycle. The record is linear between samples, so this adds no error. */
const splitCount=(dt,T)=>clamp(Math.ceil(32*dt/T-1e-9),1,64);
function splitSteps(values,parts){
  if(parts===1)return values;
  const out=new Array((values.length-1)*parts+1);
  for(let i=0;i<values.length-1;i++)for(let j=0;j<parts;j++)out[i*parts+j]=values[i]+(values[i+1]-values[i])*j/parts;
  out[out.length-1]=values[values.length-1];return out;
}
/* Peaks come from the split steps; the histories u, v, a and absA are returned at the record's own times. */
function groundResponse(motion,T,z){
  const wn=2*PI/T,dt=motion.t[1]-motion.t[0],parts=splitCount(dt,T),ag=splitSteps(motion.a,parts),q=pwExact(ag.map(a=>-a),dt/parts,wn,z),absA=q.a.map((a,i)=>a+ag[i]);
  const D=peakOf(q.u),own=values=>parts===1?values:motion.a.map((_,i)=>values[i*parts]);
  return{u:own(q.u),v:own(q.v),a:own(q.a),absA:own(absA),D,V:wn*D,A:wn*wn*D,actualV:peakOf(q.v),actualA:peakOf(absA),wn};
}
/* The same peak deformation as groundResponse, without storing the history: a spectrum needs hundreds of them. */
function peakDeformation(motion,T,z){
  const dt=motion.t[1]-motion.t[0],parts=splitCount(dt,T),{A,B,C,D,A1,B1,C1,D1}=pwCoefficients(dt/parts,2*PI/T,z),ag=motion.a;let u=0,v=0,peak=0;
  for(let i=0;i<ag.length-1;i++){
    const slope=(ag[i]-ag[i+1])/parts;let p=-ag[i];
    for(let j=0;j<parts;j++){const next=p+slope,un=A*u+B*v+C*p+D*next;v=A1*u+B1*v+C1*p+D1*next;u=un;p=next;if(u>peak)peak=u;else if(-u>peak)peak=-u}
  }
  return peak;
}
/* D, V = ωD and A = ω²D at evenly spaced points on a logarithmic period axis, closer together where the spectrum changes quickly. */
function spectrumFromRecord(motion,z,from=.05,to=4,count=120){
  return Array.from({length:count},(_,i)=>{const T=from*(to/from)**(i/(count-1)),wn=2*PI/T,D=peakDeformation(motion,T,z);return{T,D,V:wn*D,A:wn*wn*D}});
}
function spectrum(T,z,shape){let cfg=shape==='soft'?[.18,1.0,3.0]:shape==='pulse'?[.12,.65,3.6]:[.12,.55,2.5],Ta=cfg[0],Tb=cfg[1],plateau=cfg[2],Sa=T<Ta?1+(plateau-1)*T/Ta:T<Tb?plateau:plateau*Tb/T;Sa*=Math.sqrt(.05/z);Sa=Math.max(.25,Sa);let w=2*PI/T,Sd=Sa*9.81/(w*w),Sv=w*Sd;return{Sa,Sd,Sv}}

/* --- State space --- */
function stateResponse(v,input){let wn=Math.sqrt(v.k/v.m),T=2*PI/wn,dt=T/120,n=720,c=2*v.z*v.m*wn,B2=input==='base'?-1:1/v.m,t=Array.from({length:n+1},(_,i)=>i*dt),u=Array(n+1).fill(0),vel=Array(n+1).fill(0),acc=Array(n+1).fill(0),inp=Array(n+1).fill(0);u[0]=v.u0;vel[0]=v.v0;let force=x=>input==='free'?0:input==='step'?v.F:v.F*Math.sin(v.r*wn*x),deriv=(x,time)=>{let f=force(time);return[x[1],-wn*wn*x[0]-2*v.z*wn*x[1]+B2*f]};for(let i=0;i<=n;i++){inp[i]=force(t[i]);acc[i]=deriv([u[i],vel[i]],t[i])[1];if(i===n)break;let x=[u[i],vel[i]],k1=deriv(x,t[i]),k2=deriv([x[0]+dt*k1[0]/2,x[1]+dt*k1[1]/2],t[i]+dt/2),k3=deriv([x[0]+dt*k2[0]/2,x[1]+dt*k2[1]/2],t[i]+dt/2),k4=deriv([x[0]+dt*k3[0],x[1]+dt*k3[1]],t[i]+dt);u[i+1]=x[0]+dt*(k1[0]+2*k2[0]+2*k3[0]+k4[0])/6;vel[i+1]=x[1]+dt*(k1[1]+2*k2[1]+2*k3[1]+k4[1])/6}return{wn,T,dt,n,t,u,vel,acc,inp,B2,c}}

/* --- Two-DOF and multi-storey systems --- */
function modesCalc(v){let a=v.k1+v.k2,b=-v.k2,d=v.k2,A=v.m1*v.m2,B=-(a*v.m2+d*v.m1),C=a*d-b*b,disc=Math.sqrt(Math.max(0,B*B-4*A*C)),l=[(-B-disc)/(2*A),(-B+disc)/(2*A)];let vec=l.map(L=>{let x=1,y=(a-v.m1*L)/v.k2,m=Math.max(Math.abs(x),Math.abs(y));return[x/m,y/m]});return{w:l.map(Math.sqrt),vec}}
function jacobiEig(A0){let n=A0.length,A=A0.map(r=>[...r]),V=A.map((r,i)=>r.map((_,j)=>i===j?1:0));for(let sweep=0;sweep<60;sweep++){let off=0;for(let p=0;p<n;p++)for(let q=p+1;q<n;q++)off+=A[p][q]**2;if(off<1e-22)break;for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){if(Math.abs(A[p][q])<1e-300)continue;let phi=.5*Math.atan2(2*A[p][q],A[q][q]-A[p][p]),c=Math.cos(phi),s=Math.sin(phi);for(let k=0;k<n;k++){let a=A[k][p],b=A[k][q];A[k][p]=c*a-s*b;A[k][q]=s*a+c*b;a=V[k][p];b=V[k][q];V[k][p]=c*a-s*b;V[k][q]=s*a+c*b}for(let k=0;k<n;k++){let a=A[p][k],b=A[q][k];A[p][k]=c*a-s*b;A[q][k]=s*a+c*b}}}return{values:A.map((r,i)=>r[i]),vectors:V}}
function mdofModel(v){let N=Math.round(v.N),m=v.m*1000,ks=Array.from({length:N},(_,j)=>v.k*1e6*(1+(v.taper-1)*(N>1?j/(N-1):0))),K=Array.from({length:N},()=>Array(N).fill(0));for(let j=0;j<N;j++){K[j][j]=ks[j]+(j+1<N?ks[j+1]:0);if(j+1<N){K[j][j+1]=-ks[j+1];K[j+1][j]=-ks[j+1]}}let e=jacobiEig(K.map(r=>r.map(x=>x/m))),order=e.values.map((x,i)=>i).sort((a,b)=>e.values[a]-e.values[b]),total=N*m,modes=order.map(i=>{let phi=e.vectors.map(r=>r[i]),top=phi[N-1]||1,mx=Math.max(...phi.map(Math.abs));phi=phi.map(x=>x/mx*Math.sign(top));let L=m*phi.reduce((a,b)=>a+b,0),Mn=m*phi.reduce((a,b)=>a+b*b,0),w=Math.sqrt(Math.max(e.values[i],1e-12));return{w,T:2*Math.PI/w,phi,gamma:L/Mn,Meff:L*L/Mn,share:L*L/Mn/total}});return{N,m,ks,K,modes,total}}
function cqcRho(wi,wj,z){let b=wi/wj;return 8*z*z*(1+b)*b**1.5/((1-b*b)**2+4*z*z*b*(1+b)**2)}
function combine(vals,modes,z){let srss=Math.sqrt(vals.reduce((a,x)=>a+x*x,0)),cqc=0;vals.forEach((ri,i)=>vals.forEach((rj,j)=>cqc+=cqcRho(modes[i].w,modes[j].w,z)*ri*rj));return{srss,cqc:Math.sqrt(Math.max(0,cqc))}}
/* Linear modal time history of the building, and the SRSS and CQC estimates for the same record. */
function mdofResponse(M,motion,z){
  const N=M.N,step=motion.t[1]-motion.t[0],parts=splitCount(step,Math.min(...M.modes.map(md=>md.T))),dt=step/parts,p=splitSteps(motion.a,parts).map(a=>-a),D=M.modes.map(md=>pwExact(p,dt,md.w,z).u),env=Array(N).fill(0);let VbMax=0;
  for(let i=0;i<p.length;i++){let u0=0;for(let j=0;j<N;j++){let u=0;for(let n=0;n<N;n++)u+=M.modes[n].gamma*M.modes[n].phi[j]*D[n][i];env[j]=Math.max(env[j],Math.abs(u));if(j===0)u0=u}VbMax=Math.max(VbMax,Math.abs(M.ks[0]*u0))}
  const Dmax=D.map(peakOf),floorModal=Array.from({length:N},(_,j)=>M.modes.map((md,n)=>md.gamma*md.phi[j]*Dmax[n])),floorComb=floorModal.map(r=>combine(r,M.modes,z)),Vb=combine(M.modes.map((md,n)=>md.Meff*md.w*md.w*Dmax[n]),M.modes,z);
  return{env,VbMax,floorModal,floorComb,Vb};
}

/* --- Tuned mass damper --- */
function complexDiv(ar,ai,br,bi){let d=br*br+bi*bi;return[(ar*br+ai*bi)/d,(ai*br-ar*bi)/d]}
function tmdCalc(v,r){let kp=v.kp*1000,wp=Math.sqrt(kp/v.mp),w=r*wp,ct=2*v.zt*v.mt*(v.tune*wp),kt=v.mt*(v.tune*wp)**2,cp=2*v.zp*v.mp*wp;let a=kp+kt-v.mp*w*w,ai=w*(cp+ct),d=kt-v.mt*w*w,di=w*ct,b=-kt,bi=-w*ct,detR=a*d-ai*di-(b*b-bi*bi),detI=a*di+ai*d-2*b*bi;let X=complexDiv(d,di,detR,detI),Xt=complexDiv(kt,w*ct,detR,detI);let amp=Math.hypot(...X),alone=1/Math.hypot(kp-v.mp*w*w,cp*w);return{with:amp,alone,wp,kt,ct,X,Xt,stroke:Math.hypot(Xt[0]-X[0],Xt[1]-X[1])}}
function denHartog(mu){return{tune:1/(1+mu),zeta:Math.sqrt(3*mu/(8*(1+mu)**3))}}

const DYNAMICS_MATH={elCentroMotion,groundPeaks,integrateGround,peakDeformation,shockMaximum,shockResponse,axisTicks,bilinearEval,broadbandMotion,builtInMotion,centralDifference,combine,complexDiv,cqcRho,denHartog,duhamelDiscrete,forcedCalc,forcedTime,formulationCalc,fourierCoeffs,freeCalc,groundResponse,hpCalc,jacobiEig,linearAcceleration,mdofModel,mdofResponse,modesCalc,newmark,nonForce,nonPeriodicData,nonlinearLoad,nonlinearResponse,numericLoad,numericalData,parseMotion,peakOf,pwExact,resampleMotion,simpleMotion,spectrum,spectrumFromRecord,stateResponse,stepRatio,sweepPoints,tmdCalc,tr,waveValue,DIRECT_METHODS,stepsInFourPeriods,ACCELERATION_UNITS,clamp,fmt};
if(typeof module!=="undefined"&&module.exports)module.exports=DYNAMICS_MATH;
