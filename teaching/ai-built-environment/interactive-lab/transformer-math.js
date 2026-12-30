"use strict";
/* Transformer arithmetic without DOM access: position encodings, parameter counts and a tiny one-block transformer
   with hand-written backpropagation. Tested in tests/transformer-math.test.mjs. */

/* PE(p,2i) = sin(p/base^(2i/d)), PE(p,2i+1) = cos(p/base^(2i/d)) — Vaswani et al. (2017). */
function tfPositionEncoding(length,d,base=10000){
  return Array.from({length},(_,position)=>Array.from({length:d},(_,index)=>{const angle=position/base**(2*Math.floor(index/2)/d);return index%2?Math.cos(angle):Math.sin(angle)}));
}

/* Parameters of a standard pre-norm transformer with biases in the blocks and an output layer tied to the embedding. */
function tfParameters({d,layers,ff=4,vocab=0,context=0,patch=0,channels=3,classes=0}){
  const attention=4*(d*d+d),mlp=d*(ff*d)+ff*d+(ff*d)*d+d,norms=2*2*d,block=attention+mlp+norms;
  const embedding=patch?patch*patch*channels*d+d:vocab*d,position=patch?(context+1)*d:context*d,special=patch?d:0,finalNorm=2*d,head=patch?classes*d+classes:0;
  return {attention,mlp,norms,block,embedding,position,special,finalNorm,head,total:embedding+position+special+layers*block+finalNorm+head};
}

/* ---------- Tiny transformer: embeddings → one-head attention → MLP → output, with residual paths ---------- */
const TF_TASKS={
  reverse:{label:"Reverse the sequence",rule:"output i copies input n − 1 − i",target:tokens=>[...tokens].reverse()},
  previous:{label:"Repeat the previous symbol",rule:"output i copies input i − 1",target:tokens=>tokens.map((token,index)=>index?tokens[index-1]:token)},
  sort:{label:"Sort the symbols",rule:"output lists the inputs from smallest to largest",target:tokens=>[...tokens].sort((a,b)=>a-b)}
};
function tfRandom(seed){let state=seed>>>0;return()=>{state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
function tfCreate({vocab=8,length=8,d=24,hidden=48,seed=1}={}){
  const random=tfRandom(seed),normal=()=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random());
  const make=(rows,columns,scale)=>{const data=new Float64Array(rows*columns);for(let i=0;i<data.length;i++)data[i]=normal()*scale;return data};
  const s=1/Math.sqrt(d),parameters={e:make(vocab,d,.5),p:make(length,d,.5),wq:make(d,d,s),wk:make(d,d,s),wv:make(d,d,s),wo:make(d,d,s),w1:make(d,hidden,s),b1:new Float64Array(hidden),w2:make(hidden,d,1/Math.sqrt(hidden)),u:make(d,vocab,s)};
  const zeros=()=>Object.fromEntries(Object.entries(parameters).map(([key,value])=>[key,new Float64Array(value.length)]));
  return {vocab,length,d,hidden,parameters,m:zeros(),v:zeros(),step:0};
}
function tfCount(model){return Object.values(model.parameters).reduce((sum,value)=>sum+value.length,0)}
/* c += a·b for row-major a (n×m) and b (m×p) */
function tfMul(a,b,n,m,p,c=new Float64Array(n*p)){for(let i=0;i<n;i++)for(let j=0;j<m;j++){const x=a[i*m+j];if(x===0)continue;for(let k=0;k<p;k++)c[i*p+k]+=x*b[j*p+k]}return c}
/* c += aᵀ·b for a (n×m) and b (n×p) */
function tfMulTa(a,b,n,m,p,c=new Float64Array(m*p)){for(let i=0;i<n;i++)for(let j=0;j<m;j++){const x=a[i*m+j];if(x===0)continue;for(let k=0;k<p;k++)c[j*p+k]+=x*b[i*p+k]}return c}
/* c = a·bᵀ for a (n×m) and b (p×m) */
function tfMulTb(a,b,n,m,p){const c=new Float64Array(n*p);for(let i=0;i<n;i++)for(let k=0;k<p;k++){let sum=0;for(let j=0;j<m;j++)sum+=a[i*m+j]*b[k*m+j];c[i*p+k]=sum}return c}
function tfAdd(a,b){const c=new Float64Array(a.length);for(let i=0;i<a.length;i++)c[i]=a[i]+b[i];return c}

function tfForward(model,tokens,{position=true,causal=false}={}){
  const {vocab,d,hidden,parameters:w}=model,n=tokens.length,x=new Float64Array(n*d);
  for(let i=0;i<n;i++)for(let j=0;j<d;j++)x[i*d+j]=w.e[tokens[i]*d+j]+(position?w.p[i*d+j]:0);
  const q=tfMul(x,w.wq,n,d,d),k=tfMul(x,w.wk,n,d,d),v=tfMul(x,w.wv,n,d,d),a=tfMulTb(q,k,n,d,n),root=Math.sqrt(d);
  for(let i=0;i<n;i++){let maximum=-Infinity,total=0;for(let j=0;j<n;j++){a[i*n+j]=causal&&j>i?-Infinity:a[i*n+j]/root;maximum=Math.max(maximum,a[i*n+j])}for(let j=0;j<n;j++){a[i*n+j]=Math.exp(a[i*n+j]-maximum);total+=a[i*n+j]}for(let j=0;j<n;j++)a[i*n+j]/=total}
  const av=tfMul(a,v,n,n,d),x1=tfAdd(x,tfMul(av,w.wo,n,d,d)),h=tfMul(x1,w.w1,n,d,hidden);
  for(let i=0;i<n;i++)for(let j=0;j<hidden;j++)h[i*hidden+j]=Math.max(0,h[i*hidden+j]+w.b1[j]);
  const x2=tfAdd(x1,tfMul(h,w.w2,n,hidden,d)),probabilities=tfMul(x2,w.u,n,d,vocab);
  for(let i=0;i<n;i++){let maximum=-Infinity,total=0;for(let j=0;j<vocab;j++)maximum=Math.max(maximum,probabilities[i*vocab+j]);for(let j=0;j<vocab;j++){probabilities[i*vocab+j]=Math.exp(probabilities[i*vocab+j]-maximum);total+=probabilities[i*vocab+j]}for(let j=0;j<vocab;j++)probabilities[i*vocab+j]/=total}
  return {x,q,k,v,a,av,x1,h,x2,probabilities};
}
/* Mean cross-entropy over a batch of {tokens,target}, with gradients for every parameter. */
function tfLossAndGradients(model,batch,options={}){
  const {vocab,d,hidden,parameters:w}=model,{position=true}=options,root=Math.sqrt(d),g=Object.fromEntries(Object.entries(w).map(([key,value])=>[key,new Float64Array(value.length)]));
  let loss=0,correct=0,count=0;const scale=1/(batch.length*batch[0].tokens.length);
  batch.forEach(({tokens,target})=>{
    const n=tokens.length,f=tfForward(model,tokens,options),dLogits=new Float64Array(n*vocab);
    for(let i=0;i<n;i++){let best=0;for(let j=0;j<vocab;j++){const p=f.probabilities[i*vocab+j];if(p>f.probabilities[i*vocab+best])best=j;dLogits[i*vocab+j]=(p-(j===target[i]?1:0))*scale}loss-=Math.log(Math.max(1e-12,f.probabilities[i*vocab+target[i]]))*scale;correct+=best===target[i]?1:0;count++}
    tfMulTa(f.x2,dLogits,n,d,vocab,g.u);const dX2=tfMulTb(dLogits,w.u,n,vocab,d);
    tfMulTa(f.h,dX2,n,hidden,d,g.w2);const dH=tfMulTb(dX2,w.w2,n,d,hidden);
    for(let i=0;i<n;i++)for(let j=0;j<hidden;j++){if(f.h[i*hidden+j]<=0)dH[i*hidden+j]=0;g.b1[j]+=dH[i*hidden+j]}
    tfMulTa(f.x1,dH,n,d,hidden,g.w1);const dX1=tfAdd(dX2,tfMulTb(dH,w.w1,n,hidden,d));
    tfMulTa(f.av,dX1,n,d,d,g.wo);const dAv=tfMulTb(dX1,w.wo,n,d,d),dV=tfMulTa(f.a,dAv,n,n,d),dA=tfMulTb(dAv,f.v,n,d,n),dS=new Float64Array(n*n);
    for(let i=0;i<n;i++){let mean=0;for(let j=0;j<n;j++)mean+=dA[i*n+j]*f.a[i*n+j];for(let j=0;j<n;j++)dS[i*n+j]=f.a[i*n+j]*(dA[i*n+j]-mean)/root}
    const dQ=tfMul(dS,f.k,n,n,d),dK=tfMulTa(dS,f.q,n,n,d);
    tfMulTa(f.x,dQ,n,d,d,g.wq);tfMulTa(f.x,dK,n,d,d,g.wk);tfMulTa(f.x,dV,n,d,d,g.wv);
    const dX=tfAdd(tfAdd(dX1,tfMulTb(dQ,w.wq,n,d,d)),tfAdd(tfMulTb(dK,w.wk,n,d,d),tfMulTb(dV,w.wv,n,d,d)));
    for(let i=0;i<n;i++)for(let j=0;j<d;j++){g.e[tokens[i]*d+j]+=dX[i*d+j];if(position)g.p[i*d+j]+=dX[i*d+j]}
  });
  return {loss,accuracy:correct/count,gradients:g};
}
function tfBatch(task,size,random,{vocab=8,length=8}={}){return Array.from({length:size},()=>{const tokens=Array.from({length},()=>Math.floor(random()*vocab));return {tokens,target:TF_TASKS[task].target(tokens)}})}
function tfTrainStep(model,batch,options={}){
  const {rate=.005}=options,result=tfLossAndGradients(model,batch,options),b1=.9,b2=.99;model.step++;
  const c1=1-b1**model.step,c2=1-b2**model.step;
  Object.entries(model.parameters).forEach(([key,values])=>{const g=result.gradients[key],m=model.m[key],v=model.v[key];for(let i=0;i<values.length;i++){m[i]=b1*m[i]+(1-b1)*g[i];v[i]=b2*v[i]+(1-b2)*g[i]*g[i];values[i]-=rate*(m[i]/c1)/(Math.sqrt(v[i]/c2)+1e-8)}});
  return result;
}

const TRANSFORMER_MATH={tfPositionEncoding,tfParameters,TF_TASKS,tfRandom,tfCreate,tfCount,tfForward,tfLossAndGradients,tfBatch,tfTrainStep};
if(typeof module!=="undefined"&&module.exports)module.exports=TRANSFORMER_MATH;
