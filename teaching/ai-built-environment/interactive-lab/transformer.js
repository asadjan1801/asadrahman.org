"use strict";
/* Transformers lesson: architecture, positions, a tiny transformer trained in the browser, and image patches.
   Arithmetic comes from transformer-math.js and attention-math.js. */

CONCEPT_META.transformer={category:"Transformers & Generative Models",title:"Transformers",summary:"Assemble the architecture, train a tiny one and apply it to image patches.",question:"What turns attention into a complete model?"};

const TF_PRESETS={
  tiny:{label:"Small demo model",d:128,heads:4,layers:2,vocab:1000,context:128,n:16},
  gpt2:{label:"GPT-2 small (2019)",d:768,heads:12,layers:12,vocab:50257,context:1024,n:16},
  gpt3:{label:"GPT-3 (2020)",d:12288,heads:96,layers:96,vocab:50257,context:2048,n:16},
  vit:{label:"ViT-B/16 for images (2020)",d:768,heads:12,layers:12,patch:16,context:196,classes:1000,n:197}
};
const TF_SYMBOL_COLOURS=["#246eaa","#c4590d","#2b6b58","#6956a5","#b6423c","#0f7c8a","#8a6d00","#5a6873"];
const tfSymbol=token=>String.fromCharCode(65+token);
function tfBig(value){return value>=1e9?`${(value/1e9).toFixed(1)} B`:value>=1e6?`${(value/1e6).toFixed(1)} M`:value>=1e4?`${(value/1e3).toFixed(1)} K`:value.toLocaleString("en-US")}

/* A 224 × 224 concrete surface with a crack and a rust stain, drawn from a fixed seed. */
function vitScene(){
  const canvas=document.createElement("canvas");canvas.width=canvas.height=224;const context=canvas.getContext("2d"),random=attnRandom(5),image=context.createImageData(224,224);
  for(let i=0;i<224*224;i++){const shade=186+(random()-.5)*16+6*Math.sin(i%224/31)+5*Math.cos(Math.floor(i/224)/23);image.data.set([shade,shade-2,shade-7,255],i*4)}
  context.putImageData(image,0,0);
  const stain=context.createRadialGradient(172,58,4,172,58,40);stain.addColorStop(0,"rgba(150,72,28,.85)");stain.addColorStop(.6,"rgba(160,86,40,.5)");stain.addColorStop(1,"rgba(160,86,40,0)");context.fillStyle=stain;context.fillRect(125,12,99,95);
  context.lineJoin="round";context.strokeStyle="#2d2a28";let x=22,y=214;const path=[[x,y]];while(y>18&&x<205){x+=3+random()*7;y-=6+random()*9;path.push([x,y])}
  path.slice(1).forEach(([px,py],index)=>{context.lineWidth=2.4+random()*2.6;context.beginPath();context.moveTo(...path[index]);context.lineTo(px,py);context.stroke()});
  return canvas;
}
/* Patch tokens: four measured features (brightness, contrast, darkest part, redness), standardised over the image. */
function vitPatches(scene,size){
  const count=224/size,pixels=scene.getContext("2d").getImageData(0,0,224,224).data,features=[];
  for(let row=0;row<count;row++)for(let column=0;column<count;column++){
    const lights=[];let red=0;for(let y=row*size;y<(row+1)*size;y++)for(let x=column*size;x<(column+1)*size;x++){const i=(y*224+x)*4;lights.push((pixels[i]+pixels[i+1]+pixels[i+2])/3);red+=pixels[i]-pixels[i+2]}
    const mean=lights.reduce((a,b)=>a+b,0)/lights.length,spread=Math.sqrt(lights.reduce((a,b)=>a+(b-mean)**2,0)/lights.length);features.push([mean,spread,lights.filter(value=>value<110).length/lights.length*100,red/lights.length]);
  }
  const columns=attnTranspose(features).map(values=>{const mean=values.reduce((a,b)=>a+b,0)/values.length,spread=Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/values.length)||1;return values.map(value=>(value-mean)/spread)});
  return {count,tokens:attnTranspose(columns)};
}

function setupTransformer(){
  setConcept(CONCEPT_META.transformer,"","The architecture","","");
  const stage=useConceptStage();
  conceptState={view:"build",preset:"gpt2",...TF_PRESETS.gpt2,part:"attention",peD:32,peP:10,task:"reverse",position:true,causal:false,rate:.005,history:[],accuracy:null,patchSize:32,at:[.4,.58],sharpness:1};
  const S=conceptState;
  const choices=(id,label,values,current)=>`<label class="field-label" for="${id}">${label}</label><select id="${id}">${values.map(value=>`<option value="${value}"${value===current?" selected":""}>${value.toLocaleString("en-US")}</option>`).join("")}</select>`;
  conceptElements.controls.innerHTML=viewSwitch("tfView","Transformer view",[["build","Architecture"],["position","Positions"],["train","Train one"],["vision","Images (ViT)"]],"build")
    +`<div data-tf-views="build">${selectControl("tfPreset","Model size",Object.entries(TF_PRESETS).map(([id,preset])=>[id,preset.label]))}${choices("tfD","Width d (numbers per token)",[128,256,384,768,1024,1600,4096,12288],768)}${choices("tfHeads","Attention heads h",[1,2,4,8,12,16,24,32,96],12)}${choices("tfLayers","Blocks L",[1,2,4,6,12,24,48,96],12)}</div>`
    +`<div data-tf-views="position">${rangeControl("tfPosition","Selected position","p",0,63,1,10)}${rangeControl("tfPositionD","Encoding size","d",8,64,8,32)}</div>`
    +`<div data-tf-views="train">${selectControl("tfTask","Task",Object.entries(TF_TASKS).map(([id,task])=>[id,task.label]))}<div class="toggle-row"><label><input id="tfUsePosition" type="checkbox" checked> Add position embeddings</label><label><input id="tfCausal" type="checkbox"> Causal mask: hide later symbols</label></div><label class="field-label" for="tfRate">Learning rate</label><select id="tfRate"><option value="0.001">0.001</option><option value="0.005" selected>0.005</option><option value="0.02">0.02</option></select></div>`
    +`<div data-tf-views="vision"><label class="field-label" for="tfPatchSize">Patch size P</label><select id="tfPatchSize"><option value="56">56 × 56 pixels</option><option value="32" selected>32 × 32 pixels</option><option value="16">16 × 16 pixels (ViT-B/16)</option></select>${rangeControl("tfSharp","Attention sharpness","β",.2,3,.1,1)}</div><div class="control-note" id="tfNote"></div>`;
  conceptElements.actions.innerHTML='<button class="button primary" id="tfNextPart" type="button" data-tf-views="build">Next part</button><button class="button primary" id="tfTrain" type="button" data-tf-views="train" data-idle-label="▶ Train">▶ Train</button><button class="button" id="tfStep" type="button" data-tf-views="train">Train 10 steps</button><button class="button" id="tfExample" type="button" data-tf-views="train">New example</button><button class="button" id="tfNextPatch" type="button" data-tf-views="vision">Next patch</button><button class="button quiet" id="tfReset" type="button">Reset</button>';
  $("#tfPreset").value="gpt2";

  /* ----- Architecture ----- */
  const parts=()=>{
    const p=tfParameters({d:S.d,layers:S.layers,vocab:S.vocab,context:S.context,patch:S.patch,classes:S.classes}),n=S.n,d=S.d.toLocaleString("en-US"),shape=`${n} × ${d}`,vit=Boolean(S.patch),dk=S.d/S.heads,fits=Number.isInteger(dk);
    return {p,fits,dk,list:[
      {id:"tokens",name:vit?"Image patches":"Tokens",shape:vit?`196 × ${S.patch}²·3`:`${n} ids`,count:0,text:vit?"The image is cut into 196 square patches. Each patch is flattened into one long row of pixel values.":"The text is split into pieces from a fixed vocabulary. Each piece becomes one whole number, its token id.",formula:vit?"224 ÷ 16 = 14, and 14 × 14 = 196 patches":"“The steel beam” → a list of ids"},
      {id:"embed",name:vit?"Patch embedding":"Token embedding",shape,count:p.embedding+p.special,text:vit?"One linear layer turns each patch into a vector of d numbers. A learned class token is added in front to collect the answer.":"A lookup table gives each token id its own learned vector of d numbers.",formula:vit?"x = patch · E":"x = E[id]"},
      {id:"position",name:"+ Position",shape,count:p.position,text:"Attention alone cannot tell which token came first. Adding one vector per position gives the model a sense of order.",formula:"x ← x + P[position]"},
      {id:"norm1",name:"Layer norm",shape,count:p.norms/2,block:1,text:"Rescales each token’s vector to zero mean and unit variance, then applies a learned scale and shift. This keeps training stable when many blocks are stacked.",formula:"x̂ = γ (x − mean) / std + β"},
      {id:"attention",name:"Multi-head attention",shape,count:p.attention,block:1,text:`The only place where tokens exchange information. ${fits?`The width is shared between ${S.heads} heads of size ${dk.toLocaleString("en-US")}`:`The width cannot be shared equally between ${S.heads} heads`}, so more heads means smaller heads, not more parameters.`,formula:"x ← x + concat(head₁ … headₕ) W<sub>O</sub>"},
      {id:"norm2",name:"Layer norm",shape,count:p.norms/2,block:2,text:"The same rescaling again, with its own learned scale and shift, before the MLP.",formula:"x̂ = γ (x − mean) / std + β"},
      {id:"mlp",name:"MLP (feed-forward)",shape,count:p.mlp,block:2,text:"Each token is processed separately by a two-layer network that is four times wider inside. About two thirds of a block’s parameters are here.",formula:"x ← x + W₂ · GELU(W₁ x)"},
      {id:"final",name:"Final layer norm",shape,count:p.finalNorm,text:"One last rescaling after the final block.",formula:"x̂ = γ (x − mean) / std + β"},
      {id:"output",name:vit?"Class scores":"Next-token scores",shape:vit?"1 × 1,000":`${n} × ${S.vocab.toLocaleString("en-US")}`,count:p.head,text:vit?"The class token’s final vector is turned into one score per class, and softmax makes them probabilities.":"Each final vector is compared with every token embedding. Softmax turns the scores into probabilities for the next token. The embedding table is reused, so this adds no parameters.",formula:vit?"softmax(x · W + b)":"softmax(x · Eᵀ)"}
    ]};
  };
  const buildView=()=>{
    const {p,fits,dk,list}=parts(),selected=list.find(part=>part.id===S.part)||list[0],node=part=>`<button type="button" class="arch-node" data-key="part-${part.id}" data-part="${part.id}" aria-pressed="${part.id===selected.id}">${part.name}<small>${part.shape}</small></button>`;
    const group=block=>`<div class="arch-residual">${list.filter(part=>part.block===block).map(node).join("")}</div>`,outside=ids=>list.filter(part=>ids.includes(part.id)).map(node).join("");
    const repeated=selected.block?S.layers:1,total=selected.count*repeated;
    stageUpdate(stage,`<div class="arch"><div class="arch-flow">${outside(["tokens","embed","position"])}<div class="arch-block"><p>One block, repeated ${S.layers} times</p>${group(1)}${group(2)}</div>${outside(["final","output"])}</div><div class="arch-detail"><h4>${selected.name}</h4><p>${selected.text}</p><div class="formula compact">${selected.formula}</div><dl><dt>Data leaving this part</dt><dd>${selected.shape}</dd><dt>Parameters here</dt><dd>${selected.count.toLocaleString("en-US")}${repeated>1&&selected.count?` × ${repeated} blocks`:""}</dd><dt>Share of the model</dt><dd>${(total/p.total*100).toFixed(1)}%</dd></dl></div></div>`);
    metricCards([{label:"Parameters",value:tfBig(p.total),note:S.patch?"with 1,000 output classes":`vocabulary of ${S.vocab.toLocaleString("en-US")}`},{label:"Per block",value:tfBig(p.block),note:"attention + MLP + norms"},{label:"Size per head",value:fits?dk.toLocaleString("en-US"):"not possible",note:fits?"dₖ = d ÷ h":"d must be divisible by h"},{label:"Attention scores",value:tfBig(S.n**2*S.heads*S.layers),note:`n²·h·L for n = ${S.n} tokens`}]);
    legend([{label:"Residual path: input added to output",color:"#c4590d"},{label:"Selected part",color:"#17577f"}]);
    const math=$("#tfMath");if(math)math.innerHTML=`Attention uses 4(d² + d) = <b>${p.attention.toLocaleString("en-US")}</b> parameters per block and the MLP uses 8d² + 5d = <b>${p.mlp.toLocaleString("en-US")}</b>. The number of heads does not appear in either formula.`;
  };

  /* ----- Positions ----- */
  const positionView=()=>{
    const length=64,pe=tfPositionEncoding(length,S.peD),dot=(a,b)=>a.reduce((sum,value,index)=>sum+value*b[index],0)/(S.peD/2),similar=pe.map(row=>dot(row,pe[S.peP])),w=380,h=310,left=40,bottom=42,x=p=>left+p/(length-1)*(w-left-14),y=v=>14+(1-v)/2*(h-bottom-14);
    if(!stage.querySelector(".pe-map"))stage.innerHTML=`<p class="stage-note">Each position gets its own pattern of sines and cosines. Fast waves on the left separate neighbours; slow waves on the right separate distant positions.</p><div class="stage-split"><div><h4>Encoding values: rows are positions 0 to 63</h4><canvas class="pe-map" id="peMap" role="img" aria-label="Heat map of sinusoidal position encodings"></canvas></div><div><h4 id="peTitle"></h4><div id="peChart"></div></div></div>`;
    const map=$("#peMap"),context=map.getContext("2d"),cell=12;map.width=S.peD*cell;map.height=length*cell;
    pe.forEach((row,r)=>row.forEach((value,c)=>{const base=value>=0?[36,110,170]:[226,120,53],m=Math.abs(value);context.fillStyle=`rgb(${base.map(channel=>Math.round(255-(255-channel)*m)).join(",")})`;context.fillRect(c*cell,r*cell,cell,cell)}));
    context.strokeStyle="#17232d";context.lineWidth=5;context.strokeRect(2,S.peP*cell,S.peD*cell-4,cell);
    $("#peTitle").textContent=`How similar is position ${S.peP} to every other position?`;
    $("#peChart").innerHTML=`<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Similarity of position ${S.peP} with all positions">${[-1,-.5,0,.5,1].map(v=>`<line x1="${left}" x2="${w-14}" y1="${y(v)}" y2="${y(v)}" stroke="#d8e0e4"/><text x="${left-8}" y="${y(v)+4}" text-anchor="end">${signed(v,1)}</text>`).join("")}${[0,16,32,48,63].map(p=>`<text x="${x(p)}" y="${h-20}" text-anchor="middle">${p}</text>`).join("")}<text class="strong" x="${(w+left)/2}" y="${h-3}" text-anchor="middle">other position</text><polyline points="${similar.map((v,p)=>`${x(p)},${y(v)}`).join(" ")}" fill="none" stroke="#246eaa" stroke-width="3"/><circle cx="${x(S.peP)}" cy="${y(1)}" r="6" fill="#c4590d" stroke="#fff" stroke-width="2"/></svg>`;
    const next=S.peP<63?S.peP+1:S.peP-1,far=(S.peP+32)%64;
    metricCards([{label:"Selected position",value:S.peP,note:"row outlined on the map"},{label:"Neighbour similarity",value:dot(pe[S.peP],pe[next]).toFixed(3),note:`with position ${next}`},{label:"Distant similarity",value:signed(dot(pe[S.peP],pe[far]),3),note:`with position ${far}, 32 steps away`},{label:"Numbers per position",value:S.peD,note:`${S.peD/2} sine–cosine pairs`}]);
    legend([{label:"Positive",color:"#246eaa"},{label:"Negative",color:"#e27835"}]);
    const math=$("#tfMath");if(math)math.innerHTML=`PE(${S.peP}, 0) = sin(${S.peP}) = <b>${signed(pe[S.peP][0],3)}</b> and PE(${S.peP}, 1) = cos(${S.peP}) = <b>${signed(pe[S.peP][1],3)}</b>.`;
  };

  /* ----- Train one ----- */
  let model,random,example;const options=()=>({position:S.position,causal:S.causal,rate:S.rate});
  const measure=()=>{const batch=tfBatch(S.task,40,tfRandom(99)),result=tfLossAndGradients(model,batch,options());S.loss=result.loss;S.accuracy=result.accuracy};
  const newExample=()=>{example=tfBatch(S.task,1,random)[0]};
  const resetTraining=()=>{model=tfCreate({seed:1});random=tfRandom(7);S.history=[];newExample();measure();S.history.push([0,S.loss])};
  const trainSteps=count=>{for(let i=0;i<count;i++)tfTrainStep(model,tfBatch(S.task,24,random),options());measure();S.history.push([model.step,S.loss])};
  const trainView=()=>{
    const n=8,f=tfForward(model,example.tokens,options()),weights=Array.from({length:n},(_,i)=>Array.from(f.a.slice(i*n,i*n+n))),predicted=Array.from({length:n},(_,i)=>{const row=f.probabilities.slice(i*8,i*8+8);return row.indexOf(Math.max(...row))}),chips=(tokens,check)=>`<div class="symbols">${tokens.map((token,i)=>`<span style="background:${TF_SYMBOL_COLOURS[token]}"${check&&token!==check[i]?' class="wrong"':""}>${tfSymbol(token)}</span>`).join("")}</div>`;
    const w=380,h=262,left=34,bottom=42,chance=Math.log(8),top=Math.max(2.6,...S.history.map(([,loss])=>loss)),last=Math.max(100,S.history[S.history.length-1][0]),x=step=>left+step/last*(w-left-16),y=loss=>12+(1-loss/top)*(h-bottom-12);
    stageUpdate(stage,`<div class="symbol-rows"><span>Input</span>${chips(example.tokens)}<span>Wanted output</span>${chips(example.target)}<span>Model output</span>${chips(predicted,example.target)}</div><div class="stage-split"><div>${stageMatrix(weights,{caption:"What each output looks at, in %",rows:example.target.map((_,i)=>`out ${i+1}`),columns:example.tokens.map((token,i)=>`${tfSymbol(token)}<sub>${i+1}</sub>`),sequential:true,limit:1,percent:true,masked:(r,c)=>S.causal&&c>r})}</div><div><h4>Loss on 40 unseen sequences</h4><svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Loss curve, now ${S.loss.toFixed(2)}">${[0,1,2].map(v=>`<line x1="${left}" x2="${w-16}" y1="${y(v)}" y2="${y(v)}" stroke="#d8e0e4"/><text x="${left-8}" y="${y(v)+4}" text-anchor="end">${v}</text>`).join("")}<line x1="${left}" x2="${w-16}" y1="${y(chance)}" y2="${y(chance)}" stroke="#c4590d" stroke-dasharray="5 4"/><text x="${w-18}" y="${y(chance)-6}" text-anchor="end">pure guessing, ln 8</text><polyline points="${S.history.map(([step,loss])=>`${x(step)},${y(loss)}`).join(" ")}" fill="none" stroke="#246eaa" stroke-width="3" stroke-linejoin="round"/><circle cx="${x(model.step)}" cy="${y(S.loss)}" r="5" fill="#246eaa"/>${[0,last/2,last].map(step=>`<text x="${x(step)}" y="${h-20}" text-anchor="middle">${Math.round(step)}</text>`).join("")}<text class="strong" x="${(w+left)/2}" y="${h-3}" text-anchor="middle">training steps</text></svg></div></div>`);
    metricCards([{label:"Training steps",value:model.step,note:"24 sequences per step"},{label:"Loss",value:S.loss.toFixed(3),note:"cross-entropy, guessing = 2.079"},{label:"Symbols correct",value:`${Math.round(S.accuracy*100)}%`,note:"on unseen sequences, guessing = 13%"},{label:"Parameters",value:tfCount(model).toLocaleString("en-US"),note:"all trained in your browser"}]);
    legend([{label:"Strong attention",color:"#246eaa"},{label:"Wrong symbol",color:"#b6423c"}]);
    const math=$("#tfMath");if(math)math.innerHTML=`Task: <b>${TF_TASKS[S.task].rule}</b>. The model has one head and one MLP with residual paths, and no layer norm. Gradients come from backpropagation through every matrix.`;
  };

  /* ----- Images ----- */
  let scene=null;
  const visionView=()=>{
    scene=scene||vitScene();const {count,tokens}=vitPatches(scene,S.patchSize),N=count*count;const chosen=Math.floor(S.at[1]*count)*count+Math.floor(S.at[0]*count);
    const query=tokens[chosen],scores=tokens.map(token=>-S.sharpness*token.reduce((sum,value,index)=>sum+(value-query[index])**2,0)/2),weights=attnSoftmax(scores),maximum=Math.max(...weights);
    if(!stage.querySelector("#vitMap"))stage.innerHTML='<p class="stage-note">A vision transformer cuts the image into patches and treats each patch as a word. Click any patch to make it the query: the brighter a patch stays on the right, the more attention it receives.</p><div class="stage-split"><div><h4>Image and patch grid</h4><canvas class="vit-map" id="vitImage" width="448" height="448" role="img" aria-label="Concrete surface with a crack and a rust stain, divided into patches"></canvas></div><div><h4 id="vitTitle"></h4><canvas class="vit-map" id="vitMap" width="448" height="448" role="img" aria-label="Attention from the selected patch to all patches"></canvas></div></div>';
    [["#vitImage",false],["#vitMap",true]].forEach(([id,overlay])=>{
      const context=$(id).getContext("2d"),cell=448/count;context.drawImage(scene,0,0,448,448);
      if(overlay)weights.forEach((weight,index)=>{context.fillStyle=`rgba(16,30,42,${.86*(1-weight/maximum)})`;context.fillRect(index%count*cell,Math.floor(index/count)*cell,cell,cell)});
      context.strokeStyle=overlay?"rgba(255,255,255,.25)":"rgba(255,255,255,.75)";context.lineWidth=1;for(let i=1;i<count;i++){context.beginPath();context.moveTo(i*cell,0);context.lineTo(i*cell,448);context.moveTo(0,i*cell);context.lineTo(448,i*cell);context.stroke()}
      context.strokeStyle="#ff8a2a";context.lineWidth=4;context.strokeRect(chosen%count*cell+2,Math.floor(chosen/count)*cell+2,cell-4,cell-4);
    });
    $("#vitTitle").textContent=`Attention from patch ${chosen+1}`;
    const top=[...weights].sort((a,b)=>b-a).slice(0,Math.ceil(N*.1)).reduce((a,b)=>a+b,0);
    metricCards([{label:"Tokens N",value:N,note:`(224 ÷ ${S.patchSize})² patches`},{label:"Attention scores",value:(N*N).toLocaleString("en-US"),note:"N² per head and block"},{label:"Numbers per patch",value:(S.patchSize**2*3).toLocaleString("en-US"),note:`${S.patchSize} × ${S.patchSize} × 3 colours`},{label:"Weight on top 10%",value:`${Math.round(top*100)}%`,note:"of patches"}]);
    legend([{label:"Query patch",color:"#ff8a2a"}]);
    const math=$("#tfMath");if(math)math.innerHTML=`Halving the patch size gives four times as many tokens and sixteen times as many attention scores: N = (224 ÷ P)², cost ∝ N².`;
  };

  const copy={
    build:{title:"The architecture",help:"Click a part to see what it does, what shape leaves it and how many parameters it holds.",note:"This is the decoder layout used by GPT models, with layer norm placed before each part. ViT uses the same blocks without the causal mask.",
      intuition:"<p>A transformer repeats two moves. Attention lets tokens share information, and the MLP lets each token think about what it received. The orange residual paths add each result to its input, so a block only has to learn a correction.</p>",try:"Load GPT-3 and select the attention part. Then change the number of heads. Which numbers move, and which stay the same?"},
    position:{title:"Giving the model a sense of order",help:"Click a row of the map or move the slider.",note:"Sinusoidal encodings come from the original 2017 transformer. GPT models learn their position vectors instead.",
      intuition:"<p>The curve has the same shape around every position. The similarity between two positions depends only on how far apart they are, so “three words back” looks alike at the start and at the end of a text.</p>",try:"Move the selected position from 5 to 50. The peak follows it, and its shape stays the same."},
    train:{title:"A transformer trained in your browser",help:"Each row of the matrix is one output symbol. Watch the attention pattern appear as the loss falls.",note:"Changing the task, positions or mask starts a new model with the same starting weights.",
      intuition:"<p>Nothing here is prepared. The model starts with random weights and sees only examples of input and output. To reverse a sequence, output 1 must look at input 8, output 2 at input 7, and so on, so a diagonal line appears in the matrix.</p>",try:"Train the reverse task to 200 steps. Then switch off the position embeddings and train again. After that, try the causal mask: outputs 1 to 4 need symbols that are still hidden."},
    vision:{title:"Image patches as tokens",help:"Click a patch in either picture.",note:"The four patch features (brightness, contrast, dark area, redness) are measured from the image, and attention compares them directly. A trained ViT learns its own features and projections.",
      intuition:"<p>Attention connects distant patches in a single step. A patch on the crack can find the rest of the crack across the whole image, while a convolution sees only its neighbourhood.</p>",try:"Click a patch on the crack, then one on the rust stain, then plain concrete. Next, reduce the patch size and watch the number of attention scores."}
  };
  const showView=()=>{
    const text=copy[S.view];stage.innerHTML="";
    document.querySelectorAll("[data-tf-views]").forEach(element=>element.hidden=!element.dataset.tfViews.split(" ").includes(S.view));
    conceptElements.plotTitle.textContent=text.title;conceptElements.help.textContent=text.help;$("#tfNote").innerHTML=`<p>${text.note}</p>`;
    setExplanation(`${text.intuition}<div class="try-card"><strong>Try this</strong><p>${text.try}</p></div>`,'<div class="formula compact">x ← x + Attention(LN(x)) &nbsp;&nbsp; x ← x + MLP(LN(x))</div><p id="tfMath"></p>','<ul class="plain-list"><li>Encoder models such as BERT and ViT let every token see every other token. Decoder models such as GPT use a causal mask so they can be trained to predict the next token.</li><li>The original 2017 transformer had both: an encoder for the source sentence and a decoder that reads it through cross-attention.</li><li>All tokens are processed in parallel, unlike an RNN, which reads one step at a time. The price is memory and time that grow with n².</li><li>In inspection work the tokens can be image patches or groups of points in a point cloud. The blocks stay the same.</li></ul>');
  };
  conceptRender=()=>({build:buildView,position:positionView,train:trainView,vision:visionView})[S.view]();
  const onChange=(id,handler)=>$(id).addEventListener("change",event=>{handler(event.target);conceptRender()});

  document.querySelectorAll('input[name="tfView"]').forEach(input=>input.addEventListener("change",()=>{if(!input.checked)return;stopConceptAnimation();S.view=input.value;if(S.view==="train"&&!model)resetTraining();showView();conceptRender();if(window.labGuideChanged)window.labGuideChanged()}));
  onChange("#tfPreset",target=>{const preset=TF_PRESETS[target.value];Object.assign(S,{patch:0,classes:0,vocab:0},preset,{preset:target.value});$("#tfD").value=S.d;$("#tfHeads").value=S.heads;$("#tfLayers").value=S.layers});
  onChange("#tfD",target=>S.d=Number(target.value));onChange("#tfHeads",target=>S.heads=Number(target.value));onChange("#tfLayers",target=>S.layers=Number(target.value));
  bindRange("tfPosition",value=>S.peP=value,0);bindRange("tfPositionD",value=>S.peD=value,0);bindRange("tfSharp",value=>S.sharpness=value,1);
  const restart=()=>{stopConceptAnimation();resetTraining()};
  onChange("#tfTask",target=>{S.task=target.value;restart()});onChange("#tfUsePosition",target=>{S.position=target.checked;restart()});onChange("#tfCausal",target=>{S.causal=target.checked;restart()});onChange("#tfRate",target=>{S.rate=Number(target.value);restart()});
  onChange("#tfPatchSize",target=>{S.patchSize=Number(target.value)});
  $("#tfNextPart").addEventListener("click",()=>{const ids=parts().list.map(part=>part.id);S.part=ids[(ids.indexOf(S.part)+1)%ids.length];conceptRender()});
  $("#tfTrain").addEventListener("click",()=>{if(conceptTimer){stopConceptAnimation();return}$("#tfTrain").textContent="Pause";conceptTimer=setInterval(()=>{trainSteps(5);conceptRender();if(model.step>=600)stopConceptAnimation()},window.labDelay?window.labDelay(120):120)});
  $("#tfStep").addEventListener("click",()=>{stopConceptAnimation();trainSteps(10);conceptRender()});
  $("#tfExample").addEventListener("click",()=>{newExample();conceptRender()});
  $("#tfNextPatch").addEventListener("click",()=>{const count=224/S.patchSize,next=(Math.floor(S.at[1]*count)*count+Math.floor(S.at[0]*count)+1)%count**2;S.at=[(next%count+.5)/count,(Math.floor(next/count)+.5)/count];conceptRender()});
  $("#tfReset").addEventListener("click",()=>{const view=S.view;stopConceptAnimation();setupTransformer();if(view!=="build"){const input=$(`#tfView-${view}`);input.checked=true;input.dispatchEvent(new Event("change",{bubbles:true}))}});
  stage.onclick=event=>{
    const part=event.target.closest("[data-part]");if(part){S.part=part.dataset.part;conceptRender();return}
    const rect=event.target.getBoundingClientRect(),u=(event.clientX-rect.left)/rect.width,v=(event.clientY-rect.top)/rect.height;
    if(event.target.id==="peMap"){S.peP=clamp(Math.floor(v*64),0,63);$("#tfPosition").value=S.peP;$("#tfPositionOut").textContent=S.peP;conceptRender()}
    if(event.target.classList.contains("vit-map")){S.at=[clamp(u,0,.9999),clamp(v,0,.9999)];conceptRender()}
  };
  showView();conceptRender();
}
CONCEPT_SETUPS.transformer=setupTransformer;
window.LAB_GUIDE_VARIANT.transformer=()=>activeConcept==="transformer"&&conceptState&&conceptState.view!=="build"?conceptState.view:null;
