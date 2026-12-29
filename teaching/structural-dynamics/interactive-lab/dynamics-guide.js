/* Structural Dynamics Virtual Lab: guided experiments (predict, interact, observe, explain).
   The experiments themselves are the "guides" in dynamics-content.js. Progress is stored only in this browser. */
"use strict";
window.labGuide=(()=>{
  const ids=Object.keys(guides),STAGES=['Predict','Interact','Observe','Explain'];
  const guide={id:null,mode:'guided',stage:0,prediction:'',baseline:null};

  /* localStorage can be blocked; the guide then simply forgets between visits. */
  const read=key=>{try{return localStorage.getItem(key)}catch(error){return null}};
  const write=(key,value)=>{try{localStorage.setItem(key,value)}catch(error){}};

  const shell=document.createElement('section');
  shell.className='learning-shell';shell.setAttribute('aria-label','Guided experiment');
  shell.innerHTML=`<div class="learning-toolbar">
      <div class="mode-switch" role="group" aria-label="Learning mode"><button class="mode-button" type="button" data-mode="guided">Guided</button><button class="mode-button" type="button" data-mode="explore">Explore freely</button></div>
      <ol class="guide-steps" aria-label="Guided experiment steps">${STAGES.map((name,i)=>`<li><button class="guide-step" type="button" data-stage="${i}"><span>${i+1}</span>${name}</button></li>`).join('')}</ol>
      <div class="stage-nav"><button class="btn quiet" type="button" data-move="-1">Back</button><button class="btn primary" type="button" data-move="1">Continue</button></div>
    </div>
    <div class="guided-panel">
      <div class="guide-content"><p class="guide-prompt" aria-live="polite"></p>
        <div class="prediction-options" role="group" aria-label="Your prediction (not graded)"><button type="button" data-prediction="decrease">Decrease</button><button type="button" data-prediction="similar">Stay similar</button><button type="button" data-prediction="increase">Increase</button></div>
      </div>
      <details class="misconception-note"><summary>Common misconception</summary><p></p></details>
    </div>`;
  const part=selector=>shell.querySelector(selector),prompt=part('.guide-prompt');

  function readMetric(){
    for(const card of document.querySelectorAll(`#results-${guide.id} .metric`)){
      if(card.querySelector('small').textContent!==guides[guide.id].metric)continue;
      const text=card.querySelector('b').textContent.trim(),value=parseFloat(text.replace('−','-'));
      return Number.isFinite(value)?{value,text}:null;
    }
    return null;
  }
  const same=(a,b)=>typeof a==='number'?Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(b)):a===b;
  function nameOf(key){const control=modules[guide.id].controls.find(c=>c[0]===key);return control?control[1]:(document.querySelector(`label[for="${key}"]`)||{}).textContent||key}
  function amount(key,value){const control=modules[guide.id].controls.find(c=>c[0]===key);return`${numberText(value)}${control&&control[2]?' '+control[2]:''}`}
  const instruction=()=>Object.entries(guides[guide.id].change).map(([key,value])=>`${nameOf(key)} to ${amount(key,value)}`).join(' and ');

  function observation(){
    const now=labSettings(guide.id),end=guidedEnd(guide.id),change=guides[guide.id].change,metric=guides[guide.id].metric;
    if(!guide.baseline)return'No starting value was recorded. Go back to step 2 so the lab can load the starting point.';
    if(Object.keys(change).some(key=>!same(now[key],end[key])))return`The change is not made yet. Set ${instruction()}, then compare.`;
    const after=readMetric();if(!after)return`“${metric}” cannot be read right now.`;
    const before=guide.baseline,delta=after.value-before.value,scale=Math.max(Math.abs(before.value),Math.abs(after.value),1e-9);
    const result=Math.abs(delta)<=.02*scale?'similar':delta>0?'increase':'decrease',words={similar:'stayed about the same',increase:'increased',decrease:'decreased'};
    const verdict=!guide.prediction?'You did not record a prediction this time.':guide.prediction===result?'That matches your prediction.':`You predicted it would ${guide.prediction==='similar'?'stay similar':guide.prediction}, so this result is worth explaining.`;
    const others=Object.keys(end).filter(key=>!(key in change)&&!same(now[key],end[key])&&(modules[guide.id].controls.some(c=>c[0]===key)||key in (MENU_DEFAULTS[guide.id]||{}))&&!['dampingPreset','mdofMode','quadrature'].includes(key));
    return`${metric} went from ${before.text} to ${after.text}: it ${words[result]}. ${verdict}${others.length?` You also changed ${others.map(nameOf).join(', ')}, so this is no longer a one-change comparison.`:''}`;
  }
  function promptText(){
    const g=guides[guide.id];
    if(guide.stage===0)return g.question;
    if(guide.stage===1)return`The starting point is loaded${guide.baseline?`: ${g.metric} = ${guide.baseline.text}`:''}. Now set ${instruction()}. Drag the slider or type the value, then press Continue.`;
    if(guide.stage===2)return observation();
    return`${g.why} In your own words: “When I changed ___, ${g.metric} changed because ___.”`;
  }
  function render(){
    if(!guide.id)return;
    const guided=guide.mode==='guided';
    shell.classList.toggle('explore-mode',!guided);part('.guided-panel').hidden=!guided;
    shell.querySelectorAll('[data-mode]').forEach(button=>{const on=button.dataset.mode===guide.mode;button.classList.toggle('active',on);button.setAttribute('aria-pressed',String(on))});
    shell.querySelectorAll('[data-stage]').forEach(button=>{const on=+button.dataset.stage===guide.stage;button.classList.toggle('active',on);if(on)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current')});
    shell.querySelectorAll('[data-prediction]').forEach(button=>{const on=button.dataset.prediction===guide.prediction;button.classList.toggle('selected',on);button.setAttribute('aria-pressed',String(on))});
    const text=promptText();if(prompt.textContent!==text)prompt.textContent=text;
    part('.prediction-options').hidden=guide.stage!==0;part('[data-move="-1"]').disabled=guide.stage===0;part('[data-move="1"]').textContent=guide.stage===3?'Start again':'Continue';
    part('.misconception-note p').textContent=guides[guide.id].misconception;
    document.querySelectorAll('.control.to-change').forEach(box=>box.classList.remove('to-change'));
    if(guided&&guide.stage===1)Object.keys(guides[guide.id].change).forEach(key=>{const box=controlOf(guide.id,key);if(box)box.classList.add('to-change')});
  }
  function setStage(stage){
    const next=clamp(stage,0,3);
    if(next===0){guide.baseline=null;guide.prediction=''}
    /* Entering step 2, or skipping ahead without it, loads the starting point and records the first reading. */
    if(next===1||(next>1&&!guide.baseline)){applySettings(guide.id,guidedStart(guide.id));guide.baseline=readMetric()}
    guide.stage=next;if(next===3)markDone(guide.id);
    render();update(guide.id);
  }
  function setMode(mode){guide.mode=mode;write('sd-lab-mode',mode);render();if(guide.id)update(guide.id)}

  const done=()=>(read('sd-lab-explored')||'').split(',').filter(id=>ids.includes(id));
  function showProgress(){
    const finished=done(),panel=document.querySelector('#navProgress');
    document.querySelectorAll('.nav-btn').forEach(button=>{const ok=finished.includes(button.dataset.module);button.classList.toggle('done',ok);button.title=ok?'Guided experiment completed':''});
    panel.innerHTML=`<span>${finished.length} of ${ids.length} guided experiments done</span>${finished.length?' · <button type="button">Clear</button>':''}<progress max="${ids.length}" value="${finished.length}" aria-label="Guided experiments completed"></progress>`;
    if(finished.length)panel.querySelector('button').onclick=()=>{write('sd-lab-explored','');showProgress()};
  }
  function markDone(id){const finished=done();if(!finished.includes(id)){write('sd-lab-explored',[...finished,id].join(','));showProgress()}}

  function open(id){
    if(!guides[id]){guide.id=null;shell.remove();return}
    if(guide.id!==id)Object.assign(guide,{id,stage:0,prediction:'',baseline:null});
    document.querySelector(`#mod-${id}>header`).after(shell);render();
  }
  shell.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;const {mode,stage,move,prediction}=button.dataset;
    if(mode)setMode(mode);else if(stage!==undefined)setStage(+stage);else if(move)setStage(guide.stage===3&&move==='1'?0:guide.stage+Number(move));else if(prediction){guide.prediction=prediction;render()}
  });
  /* Keep the comparison in step 3 current while the learner goes on experimenting. */
  const refresh=event=>{if(guide.stage===2&&guide.mode==='guided'&&!shell.contains(event.target)&&event.target.closest('.module'))render()};
  ['input','change','click'].forEach(type=>document.addEventListener(type,refresh));

  if(read('sd-lab-mode')==='explore')guide.mode='explore';
  showProgress();
  /* The readout to watch is highlighted from step 2 onward. */
  return{open,watching:id=>guide.mode==='guided'&&guide.id===id&&guide.stage>0?guides[id].metric:null};
})();
if(active!=='challenge'){window.labGuide.open(active);update(active)}
