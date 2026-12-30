"use strict";
/* Attention Mechanism lesson. Arithmetic comes from attention-math.js; this file only draws it. */

CONCEPT_META.attention={category:"Transformers & Generative Models",title:"Attention Mechanism",summary:"Follow queries, keys and values through one attention head.",question:"How does each word decide which other words matter?"};

/* ---------- Shared HTML helpers for stage lessons ---------- */
function stageColour(value,limit,sequential){
  if(!Number.isFinite(value))return "";
  const strength=Math.min(1,Math.abs(value)/(limit||1)),base=sequential||value>=0?[36,110,170]:[226,120,53],mix=base.map(channel=>Math.round(255-(255-channel)*strength*.92));
  return `background:rgb(${mix.join(",")});color:${strength>.62?"#fff":"#17232d"}`;
}
/* options: caption, shape, rows, columns, digits, sequential, limit, focus (row), cell ([row,column]), pick (cells are clickable), small, percent */
function stageMatrix(data,options={}){
  const {caption="",shape=`${data.length} × ${data[0].length}`,rows=[],columns=[],digits=2,sequential=false,focus=-1,cell=null,pick=false,small=false,percent=false}=options;
  const limit=options.limit||Math.max(1e-9,...data.flat().filter(Number.isFinite).map(Math.abs));
  const text=value=>!Number.isFinite(value)?"−∞":small?"":percent?`${Math.round(value*100)}`:value.toFixed(digits).replace("-","−");
  const head=columns.length?`<thead><tr>${rows.length?"<th></th>":""}${columns.map(column=>`<th scope="col">${column}</th>`).join("")}</tr></thead>`:"";
  const body=data.map((row,r)=>`<tr${r===focus?' class="focus"':""}>${rows.length?`<th scope="row">${rows[r]}</th>`:""}${row.map((value,c)=>`<td class="${pick?"pick":""}${cell&&cell[0]===r&&cell[1]===c?" cell":""}${options.masked&&options.masked(r,c)?" off":""}" style="${stageColour(value,limit,sequential)}"${pick?` data-row="${r}" data-column="${c}"`:""}${small?` title="${rows[r]||r+1} → ${columns[c]||c+1}: ${percent?Math.round(value*100)+"%":fmt(value,2)}"`:""}>${text(value)}</td>`).join("")}</tr>`).join("");
  return `<div class="mx${small?" small":""}"><table><caption>${caption} <small>${shape}</small></caption>${head}<tbody>${body}</tbody></table></div>`;
}
/* Re-rendering replaces the stage HTML, so put keyboard focus back on the control that was used. */
function stageUpdate(stage,html){const key=document.activeElement&&stage.contains(document.activeElement)?document.activeElement.dataset.key:null;stage.innerHTML=html;if(key){const target=stage.querySelector(`[data-key="${key}"]`);if(target)target.focus({preventScroll:true})}}
function viewSwitch(name,label,options,current){return `<div class="train-view-switch${options.length%2?" cnn-view-switch":""}" role="radiogroup" aria-label="${label}">${options.map(([value,text])=>`<label><input type="radio" name="${name}" id="${name}-${value}" value="${value}"${value===current?" checked":""}><span>${text}</span></label>`).join("")}</div>`}
const signed=(value,digits=2)=>value.toFixed(digits).replace("-","−");

/* ---------- Attention lesson ---------- */
const ATTN_STEPS=["Embed","Q, K, V","Score","Scale","Softmax","Mix"];
function attnLineChart(series,xLabels,marker,yLabel){
  const w=760,h=250,left=50,right=16,top=16,bottom=40,x=index=>left+index/(xLabels.length-1)*(w-left-right),y=value=>top+(1-value)*(h-top-bottom);
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${yLabel} against key size">${[0,.25,.5,.75,1].map(value=>`<line x1="${left}" x2="${w-right}" y1="${y(value)}" y2="${y(value)}" stroke="#d8e0e4"/><text x="${left-8}" y="${y(value)+4}" text-anchor="end">${Math.round(value*100)}%</text>`).join("")}${xLabels.map((label,index)=>`<text x="${x(index)}" y="${h-20}" text-anchor="middle">${label}</text>`).join("")}<text class="strong" x="${(w+left)/2}" y="${h-3}" text-anchor="middle">key size dₖ</text><line x1="${x(marker)}" x2="${x(marker)}" y1="${top}" y2="${h-bottom}" stroke="#17232d" stroke-dasharray="4 4"/>${series.map(({values,colour})=>`<polyline points="${values.map((value,index)=>`${x(index)},${y(value)}`).join(" ")}" fill="none" stroke="${colour}" stroke-width="3" stroke-linejoin="round"/><circle cx="${x(marker)}" cy="${y(values[marker])}" r="5.5" fill="${colour}" stroke="#fff" stroke-width="2"/>`).join("")}</svg>`;
}
function setupAttention(){
  setConcept(CONCEPT_META.attention,"","One attention head, step by step","","");
  const stage=useConceptStage();
  conceptState={view:"steps",sentence:"beam",head:"object",query:3,key:2,step:0,scale:true,causal:false,power:4};
  conceptElements.controls.innerHTML=viewSwitch("attnView","Attention view",[["steps","Step by step"],["heads","Several heads"],["scaling","Why ÷ √d"]],"steps")
    +`<div data-attn-views="steps heads">${selectControl("attnSentence","Sentence",Object.entries(ATTN_SENTENCES).map(([id,item])=>[id,item.label]))}</div>`
    +`<div data-attn-views="steps">${selectControl("attnHead","Attention head",Object.entries(ATTN_HEADS).map(([id,head])=>[id,`${head.name}: ${head.job}`]))}</div>`
    +`<div data-attn-views="steps heads"><label class="field-label" for="attnQuery">Query word</label><select id="attnQuery"></select><div class="toggle-row"><label data-attn-views="steps"><input id="attnScale" type="checkbox" checked> <span>Divide scores by √dₖ</span></label><label><input id="attnCausal" type="checkbox"> Causal mask: hide later words, as GPT does</label></div></div>`
    +`<div data-attn-views="scaling"><div class="control"><label for="attnPower">Key size <em>dₖ</em><output id="attnPowerOut">4</output></label><input id="attnPower" type="range" min="0" max="9" step="1" value="2"></div></div>`
    +'<div class="control-note" id="attnNote"></div>';
  conceptElements.actions.innerHTML='<button class="button primary" id="attnNext" type="button" data-attn-views="steps">Next step</button><button class="button" id="attnPlay" type="button" data-attn-views="steps" data-idle-label="▶ Play all steps">▶ Play all steps</button><button class="button" id="attnNextWord" type="button" data-attn-views="steps heads">Next word</button><button class="button quiet" id="attnReset" type="button">Reset</button>';
  const sentence=()=>ATTN_SENTENCES[conceptState.sentence],x=()=>attnEmbed(sentence()),run=head=>attnForward(x(),ATTN_HEADS[head],{scale:conceptState.scale,causal:conceptState.causal});
  const strongest=row=>row.indexOf(Math.max(...row));
  let sweep=null;

  const tokenRow=(weights,showWeights)=>`<div class="stage-tokens" role="group" aria-label="Choose the query word">${sentence().tokens.map((token,index)=>{const masked=conceptState.causal&&index>conceptState.query;return `<button type="button" class="stage-token${index===conceptState.query?" query":""}${masked?" masked":""}" data-key="token-${index}" data-token="${index}" aria-pressed="${index===conceptState.query}" style="--w:${showWeights?Math.round(weights[index]*100):0}%"><i></i><b>${token}</b><small>${showWeights?(masked?"hidden":`${Math.round(weights[index]*100)}%`):""}</small></button>`}).join("")}</div>`;

  const stepView=()=>{
    const s=conceptState,tokens=sentence().tokens,out=run(s.head),q=s.query,k=s.key,row=out.weights[q],dimension=["1","2"],off=(r,c)=>s.causal&&c>r;
    const op=(symbol,matrix)=>`<div class="stage-group"><span class="stage-op">${symbol}</span>${matrix}</div>`,vector=values=>`[${values.map(value=>signed(value)).join(", ")}]`;
    const query=stageMatrix(out.q,{caption:"Q",rows:tokens,columns:dimension,focus:q}),scoreOptions={rows:tokens,columns:tokens,focus:q,cell:[q,k],pick:true};
    const dot=out.scores[q][k],divisor=s.scale?Math.sqrt(out.dk):1,hidden=off(q,k);
    const views=[
      {note:"Each word starts as a row of numbers. Here six hand-set features make the numbers readable: four describe meaning and two (sin p, cos p) describe the word’s position. GPT-3 uses 12,288 learned features per word.",
        body:stageMatrix(x(),{caption:"X, the embeddings",rows:tokens,columns:ATTN_FEATURES,focus:q}),worked:`x(${tokens[q]}) = ${vector(x()[q])}`},
      {note:"Three weight matrices turn every embedding into a query (what am I looking for?), a key (what do I offer?) and a value (what do I pass on?).",
        body:`<div class="stage-row">${query}${stageMatrix(out.k,{caption:"K",rows:tokens,columns:dimension,focus:q})}${stageMatrix(out.v,{caption:"V",rows:tokens,columns:dimension,focus:q})}</div>`,worked:`q(${tokens[q]}) = x(${tokens[q]}) · W<sub>Q</sub> = ${vector(out.q[q])}`},
      {note:`The query of one word is compared with the key of every word by a dot product. A large score means a good match. Click any score to see its arithmetic.`,
        body:`<div class="stage-row">${query}${op("·",stageMatrix(attnTranspose(out.k),{caption:"Kᵀ",rows:dimension,columns:tokens}))}${op("=",stageMatrix(out.scores,{...scoreOptions,caption:"Scores QKᵀ"}))}</div>`,
        worked:`q(${tokens[q]}) · k(${tokens[k]}) = ${out.q[q].map((value,index)=>`${signed(value)} × ${signed(out.k[k][index])}`).join(" + ")} = <b>${signed(dot)}</b>`},
      {note:`${s.scale?`Every score is divided by √dₖ = √${out.dk} = ${Math.sqrt(out.dk).toFixed(2)}, which stops the scores growing with the key size.`:"Scaling is switched off, so the scores stay as they were."}${s.causal?" The causal mask then replaces every later word with −∞.":""}`,
        body:stageMatrix(out.scaled,{...scoreOptions,caption:s.causal?"Scaled and masked scores":"Scaled scores",masked:off}),
        worked:hidden?`${tokens[k]} comes after ${tokens[q]}, so its score becomes <b>−∞</b>`:`${signed(dot)} ÷ ${divisor.toFixed(2)} = <b>${signed(dot/divisor)}</b>`},
      {note:"Softmax turns each row of scores into weights that are positive and add up to 100%. This row is where the chosen word “looks”.",
        body:stageMatrix(out.weights,{...scoreOptions,caption:"Attention weights A, in %",sequential:true,limit:1,percent:true,masked:off}),
        worked:hidden?`${tokens[k]} is masked, so its weight is exactly <b>0%</b>`:`e<sup>${signed(dot/divisor)}</sup> ÷ (sum over the row) = <b>${Math.round(row[k]*100)}%</b>`},
      {note:`The output for “${tokens[q]}” is a weighted average of all value vectors. It now carries information from the words it attended to.`,
        body:`<div class="stage-row">${stageMatrix(out.weights,{...scoreOptions,caption:"A, in %",sequential:true,limit:1,percent:true,masked:off})}${op("·",stageMatrix(out.v,{caption:"V",rows:tokens,columns:dimension}))}${op("=",stageMatrix(out.z,{caption:"Output Z",rows:tokens,columns:dimension,focus:q}))}</div>`,
        worked:`z(${tokens[q]}) = ${row.map((weight,index)=>({weight,index})).sort((a,b)=>b.weight-a.weight).slice(0,3).map(({weight,index})=>`${Math.round(weight*100)}% × v(${tokens[index]})`).join(" + ")} + … = <b>${vector(out.z[q])}</b>`}
    ],view=views[s.step];
    stageUpdate(stage,`${tokenRow(row,s.step>=4)}<ol class="stage-steps">${ATTN_STEPS.map((name,index)=>`<li><button type="button" data-key="step-${index}" data-step="${index}"${index===s.step?' aria-current="step"':""}>${index+1}. ${name}</button></li>`).join("")}</ol><p class="stage-note">${view.note}</p>${view.body}<div class="stage-worked">${view.worked}</div>`);
    const best=strongest(row);
    metricCards([{label:"Strongest match",value:tokens[best],note:`for the query “${tokens[q]}”`},{label:"Largest weight",value:`${Math.round(row[best]*100)}%`,note:"after softmax"},{label:"Its raw score",value:signed(out.scores[q][best]),note:"q · k before scaling"},{label:"Spread of attention",value:`${attnEntropy(row).toFixed(2)} bits`,note:`${Math.log2(tokens.length).toFixed(2)} bits = equal weights`}]);
    legend([{label:"Chosen query word",color:"#c4590d"},{label:"Positive or strong",color:"#246eaa"},{label:"Negative",color:"#e27835"}]);
    $("#attnNext").textContent=s.step===5?"Back to step 1":"Next step";
    const math=$("#attnMath");if(math)math.innerHTML=`For <b>${tokens[q]}</b> and <b>${tokens[k]}</b>: q·k = ${signed(dot)}, divided by ${divisor.toFixed(2)} gives ${signed(dot/divisor)}, and softmax gives a weight of <b>${(row[k]*100).toFixed(1)}%</b>.`;
  };

  const headsView=()=>{
    const s=conceptState,tokens=sentence().tokens,outs=Object.entries(ATTN_HEADS).map(([id,head])=>({id,head,out:run(id)})),off=(r,c)=>s.causal&&c>r;
    const cards=outs.map(({head,out})=>{const row=out.weights[s.query],best=strongest(row);return `<div class="head-card"><h4>${head.name}</h4><p>${head.job}</p>${stageMatrix(out.weights,{caption:"Weights",rows:tokens,columns:tokens.map(token=>token.slice(0,3)),focus:s.query,sequential:true,limit:1,percent:true,small:true,pick:true,masked:off})}<p class="answer">“${tokens[s.query]}” looks at <b>${tokens[best]}</b> (${Math.round(row[best]*100)}%)</p></div>`}).join("");
    const joined=outs.flatMap(({out})=>out.z[s.query]);
    stageUpdate(stage,`${tokenRow([],false)}<p class="stage-note">Each head has its own W<sub>Q</sub>, W<sub>K</sub> and W<sub>V</sub>, so each can follow a different relationship in the same sentence. Rows are queries; darker means more attention.</p><div class="head-grid">${cards}</div><div class="stage-worked">The three outputs are joined end to end and mixed by a final matrix W<sub>O</sub>: concat(z₁, z₂, z₃) = <b>[${joined.map(value=>signed(value)).join(", ")}]</b></div>`);
    metricCards(outs.map(({head,out})=>{const row=out.weights[s.query];return {label:head.name,value:`${Math.round(Math.max(...row)*100)}%`,note:`largest weight, on “${tokens[strongest(row)]}”`}}).concat({label:"Size per head",value:"6 ÷ 3 = 2",note:"dₖ = d ÷ number of heads"}));
    legend([{label:"Chosen query word",color:"#c4590d"},{label:"Strong attention",color:"#246eaa"}]);
  };

  const scalingView=()=>{
    const s=conceptState,dk=2**s.power,powers=Array.from({length:10},(_,power)=>power);
    if(!sweep)sweep=powers.map(power=>attnScaleTrial(2**power,8,150,3));
    const now=sweep[s.power],colours={raw:"#e27835",scaled:"#246eaa"};
    const bars=(values,colour,label)=>`<div><h4>${label}</h4><svg class="chart" viewBox="0 0 360 150" role="img" aria-label="${label}: ${values.map(value=>Math.round(value*100)+"%").join(", ")}">${values.map((value,index)=>`<rect x="${10+index*43}" y="${124-value*100}" width="33" height="${Math.max(1,value*100)}" rx="2" fill="${colour}"/><text x="${26.5+index*43}" y="${118-value*100}" text-anchor="middle">${Math.round(value*100)}</text><text x="${26.5+index*43}" y="142" text-anchor="middle">key ${index+1}</text>`).join("")}</svg></div>`;
    stageUpdate(stage,`<p class="stage-note">Take a random query and eight random keys, all with entries of variance 1. Their dot products spread like √d<sub>k</sub>. Without scaling, a large d<sub>k</sub> pushes softmax towards one winner, and its gradient nearly vanishes.</p><div class="stage-split">${bars(now.first.raw,colours.raw,"One example: softmax(q·k), in %")}${bars(now.first.scaled,colours.scaled,"Same example: softmax(q·k ÷ √dₖ), in %")}</div><h4 style="margin:18px 0 4px">Largest weight, averaged over 150 random examples</h4>${attnLineChart([{values:sweep.map(item=>item.rawMax),colour:colours.raw},{values:sweep.map(item=>item.scaledMax),colour:colours.scaled}],powers.map(power=>2**power),s.power,"Average largest attention weight")}`);
    metricCards([{label:"Raw score spread",value:now.std.toFixed(2),note:`theory: √${dk} = ${Math.sqrt(dk).toFixed(2)}`},{label:"Raw largest weight",value:`${Math.round(now.rawMax*100)}%`,note:"average, no scaling"},{label:"Scaled largest weight",value:`${Math.round(now.scaledMax*100)}%`,note:"average, with ÷ √dₖ"},{label:"Softmax slope",value:`${now.rawSlope.toFixed(2)} vs ${now.scaledSlope.toFixed(2)}`,note:"raw vs scaled, Σp(1 − p)"}]);
    legend([{label:"Without scaling",color:colours.raw},{label:"With ÷ √dₖ",color:colours.scaled}]);
  };

  const copy={
    steps:{title:"One attention head, step by step",help:"Click a word to make it the query. Click a score or weight to choose the key.",note:"The weights in this lesson are set by hand so that each head has a readable job. A real model learns them from data; the Transformers lesson trains some in front of you.",
      intuition:"<p>Attention lets a word collect information from other words. “Bends” on its own says nothing about what bends or why. After attention, its vector also contains “beam” or “heavy”, depending on the head.</p>",try:"Keep “bends” as the query and go to step 5. Compare the object head with the action–load head, then switch on the causal mask. Which head loses the word it needs?"},
    heads:{title:"Three heads read the same sentence",help:"Click a word or a matrix row to change the query.",note:"Head names are ours. In a trained model, heads are not labelled and many do not have such a clear job.",
      intuition:"<p>One head gives one set of weights per word, so it can follow only one pattern at a time. Several heads run in parallel and their outputs are joined, so the next layer sees what the word describes, what acts on it and what came before it.</p>",try:"Step through the words with “Next word”. The previous-word head uses only the two position features, so it behaves the same in both sentences."},
    scaling:{title:"What the √dₖ is for",help:"Move the key size and compare the two bar charts.",note:"Random vectors stand in for an untrained model, which is when vanishing gradients do the most harm.",
      intuition:"<p>A dot product of two d<sub>k</sub>-long vectors adds up d<sub>k</sub> terms, so its typical size grows like √d<sub>k</sub>. Dividing by √d<sub>k</sub> keeps the scores in the range where softmax still responds to small changes.</p>",try:"Move dₖ from 1 to 512. The scaled curve stays flat while the raw curve climbs towards 100%."}
  };
  const showView=()=>{
    const text=copy[conceptState.view];
    document.querySelectorAll("[data-attn-views]").forEach(element=>element.hidden=!element.dataset.attnViews.split(" ").includes(conceptState.view));
    conceptElements.plotTitle.textContent=text.title;conceptElements.help.textContent=text.help;$("#attnNote").innerHTML=`<p>${text.note}</p>`;
    setExplanation(`${text.intuition}<div class="try-card"><strong>Try this</strong><p>${text.try}</p></div>`,'<div class="formula compact">Attention(Q, K, V) = softmax( QKᵀ / √d<sub>k</sub> ) V</div><p id="attnMath">Open the step-by-step view to see these numbers for one pair of words.</p>','<ul class="plain-list"><li>Comparing every word with every other word costs n² scores, which is why long contexts are expensive.</li><li>Self-attention takes Q, K and V from the same sequence. Cross-attention takes Q from one sequence and K, V from another, for example words asking about image patches.</li><li>Without position features, attention treats a sentence as an unordered set of words.</li><li>A high weight shows where information flows inside one head. It is not a full explanation of the model’s answer.</li></ul>');
  };
  const updateWords=()=>{$("#attnQuery").innerHTML=sentence().tokens.map((token,index)=>`<option value="${index}">${index+1}. ${token}</option>`).join("");$("#attnQuery").value=conceptState.query};
  const setQuery=query=>{const n=sentence().tokens.length;conceptState.query=(query+n)%n;$("#attnQuery").value=conceptState.query;conceptState.key=strongest(run(conceptState.head).weights[conceptState.query]);conceptRender()};
  const setStep=step=>{conceptState.step=(step+6)%6;conceptRender()};
  conceptRender=()=>({steps:stepView,heads:headsView,scaling:scalingView})[conceptState.view]();

  document.querySelectorAll('input[name="attnView"]').forEach(input=>input.addEventListener("change",()=>{if(!input.checked)return;stopConceptAnimation();conceptState.view=input.value;showView();conceptRender();if(window.labGuideChanged)window.labGuideChanged()}));
  $("#attnSentence").addEventListener("change",event=>{stopConceptAnimation();conceptState.sentence=event.target.value;conceptState.query=sentence().query;updateWords();setQuery(conceptState.query)});
  $("#attnHead").addEventListener("change",event=>{conceptState.head=event.target.value;setQuery(conceptState.query)});
  $("#attnQuery").addEventListener("change",event=>setQuery(Number(event.target.value)));
  $("#attnScale").addEventListener("change",event=>{conceptState.scale=event.target.checked;conceptRender()});
  $("#attnCausal").addEventListener("change",event=>{conceptState.causal=event.target.checked;setQuery(conceptState.query)});
  $("#attnPower").addEventListener("input",event=>{conceptState.power=Number(event.target.value);$("#attnPowerOut").textContent=2**conceptState.power;conceptRender()});
  $("#attnNext").addEventListener("click",()=>{stopConceptAnimation();setStep(conceptState.step+1)});
  $("#attnNextWord").addEventListener("click",()=>{stopConceptAnimation();setQuery(conceptState.query+1)});
  $("#attnPlay").addEventListener("click",()=>{if(conceptTimer){stopConceptAnimation();return}setStep(0);$("#attnPlay").textContent="Pause";conceptTimer=setInterval(()=>{if(conceptState.step>=5){stopConceptAnimation();return}setStep(conceptState.step+1)},window.labDelay?window.labDelay(2600):2600)});
  $("#attnReset").addEventListener("click",()=>{const view=conceptState.view;stopConceptAnimation();setupAttention();if(view!=="steps"){const input=$(`#attnView-${view}`);input.checked=true;input.dispatchEvent(new Event("change",{bubbles:true}))}});
  stage.onclick=event=>{
    const target=event.target.closest("[data-token],[data-step],td.pick");if(!target)return;stopConceptAnimation();
    if(target.dataset.token!==undefined)setQuery(Number(target.dataset.token));
    else if(target.dataset.step!==undefined)setStep(Number(target.dataset.step));
    else if(conceptState.view==="heads")setQuery(Number(target.dataset.row));
    else{conceptState.query=Number(target.dataset.row);conceptState.key=Number(target.dataset.column);$("#attnQuery").value=conceptState.query;conceptRender()}
  };
  conceptState.power=2;updateWords();showView();setQuery(3);
}
CONCEPT_SETUPS.attention=setupAttention;
window.LAB_GUIDE_VARIANT.attention=()=>activeConcept==="attention"&&conceptState&&conceptState.view!=="steps"?conceptState.view:null;
