"use strict";
/* Arithmetic for the Attention and Transformers modules. No DOM access: the same file runs in the lab and in
   tests/attention-math.test.mjs. Matrices are arrays of rows. */

/* ---------- Scaled dot-product attention ---------- */
function attnMatMul(a,b){return a.map(row=>b[0].map((_,column)=>row.reduce((sum,value,index)=>sum+value*b[index][column],0)))}
function attnTranspose(a){return a[0].map((_,column)=>a.map(row=>row[column]))}
function attnSoftmax(values){
  const finite=values.filter(Number.isFinite),maximum=finite.length?Math.max(...finite):0;
  const exponentials=values.map(value=>Number.isFinite(value)?Math.exp(value-maximum):0),total=exponentials.reduce((sum,value)=>sum+value,0)||1;
  return exponentials.map(value=>value/total);
}
/* Attention(Q,K,V) = softmax(QKᵀ/√d_k + mask)·V, keeping every intermediate matrix so the lab can show it. */
function attnForward(x,head,{scale=true,causal=false}={}){
  const q=attnMatMul(x,head.wq),k=attnMatMul(x,head.wk),v=attnMatMul(x,head.wv),dk=q[0].length;
  const scores=attnMatMul(q,attnTranspose(k)),divisor=scale?Math.sqrt(dk):1;
  const scaled=scores.map((row,query)=>row.map((value,key)=>causal&&key>query?-Infinity:value/divisor));
  const weights=scaled.map(attnSoftmax);
  return {q,k,v,dk,scores,scaled,weights,z:attnMatMul(weights,v)};
}
function attnEntropy(row){return row.reduce((sum,p)=>p>0?sum-p*Math.log2(p):sum,0)}

/* Word features set by hand: [object, action, load or severity, function word]. Two position features (sin, cos) follow. */
const ATTN_FEATURES=["object","action","load","function","sin p","cos p"];
const ATTN_POSITION_ANGLE=Math.PI/5;
const ATTN_SENTENCES={
  beam:{label:"The steel beam bends under the heavy …",query:3,tokens:["The","steel","beam","bends","under","the","heavy"],
    features:[[0,0,0,1],[.6,0,0,0],[1,0,0,0],[0,1,.2,0],[0,.3,0,.8],[0,0,0,1],[.1,0,1,0]]},
  crack:{label:"A wide crack near the pier grew …",query:6,tokens:["A","wide","crack","near","the","pier","grew"],
    features:[[0,0,0,1],[.1,0,1,0],[1,0,.3,0],[0,.1,0,.8],[0,0,0,1],[.8,0,0,0],[0,1,.1,0]]}
};
function attnEmbed(sentence){return sentence.features.map((word,position)=>[...word,Math.sin(position*ATTN_POSITION_ANGLE),Math.cos(position*ATTN_POSITION_ANGLE)])}
/* Three heads with readable jobs. The "previous" head only rotates the position features by one step, which is the
   property that makes sinusoidal position encodings useful to a linear layer. */
const ATTN_HEADS=(()=>{
  const c=Math.cos(ATTN_POSITION_ANGLE),s=Math.sin(ATTN_POSITION_ANGLE),g=4;
  return {
    object:{name:"Object head",job:"finds the thing being described",
      wq:[[2,0],[2.5,0],[1.5,0],[0,2],[0,0],[0,0]],wk:[[2.5,1.5],[0,0],[0,1],[0,0],[0,0],[0,0]],wv:[[2,0],[0,1],[0,1],[0,0],[0,0],[0,0]]},
    load:{name:"Action–load head",job:"links what happens to what causes it",
      wq:[[0,1],[0,2.5],[2.5,0],[0,0],[0,0],[0,0]],wk:[[0,0],[2.5,0],[0,2.5],[0,0],[0,0],[0,0]],wv:[[0,0],[2,0],[0,2],[0,0],[0,0],[0,0]]},
    previous:{name:"Previous-word head",job:"looks one position back",
      wq:[[0,0],[0,0],[0,0],[0,0],[g*c,g*s],[-g*s,g*c]],wk:[[0,0],[0,0],[0,0],[0,0],[g,0],[0,g]],wv:[[1,0],[0,1],[1,1],[0,0],[0,0],[0,0]]}
  };
})();

/* ---------- Why divide by √d_k: random q and k with unit-variance entries ---------- */
function attnRandom(seed){let state=seed>>>0;return()=>{state=(state+0x6D2B79F5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
function attnNormal(random){return Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random())}
function attnScaleTrial(dk,keys,trials,seed){
  const random=attnRandom(seed),root=Math.sqrt(dk);let square=0,rawMax=0,scaledMax=0,rawSlope=0,scaledSlope=0,first=null;
  const slope=row=>row.reduce((sum,p)=>sum+p*(1-p),0);
  for(let trial=0;trial<trials;trial++){
    const q=Array.from({length:dk},()=>attnNormal(random)),scores=Array.from({length:keys},()=>{let dot=0;for(let i=0;i<dk;i++)dot+=q[i]*attnNormal(random);return dot});
    const raw=attnSoftmax(scores),scaled=attnSoftmax(scores.map(value=>value/root));
    scores.forEach(value=>square+=value*value);rawMax+=Math.max(...raw);scaledMax+=Math.max(...scaled);rawSlope+=slope(raw);scaledSlope+=slope(scaled);
    if(!first)first={scores,raw,scaled};
  }
  return {std:Math.sqrt(square/(trials*keys)),scaledStd:Math.sqrt(square/(trials*keys))/root,rawMax:rawMax/trials,scaledMax:scaledMax/trials,rawSlope:rawSlope/trials,scaledSlope:scaledSlope/trials,first};
}

const ATTENTION_MATH={attnMatMul,attnTranspose,attnSoftmax,attnForward,attnEntropy,attnEmbed,attnRandom,attnNormal,attnScaleTrial,ATTN_FEATURES,ATTN_POSITION_ANGLE,ATTN_SENTENCES,ATTN_HEADS};
if(typeof module!=="undefined"&&module.exports)module.exports=ATTENTION_MATH;
