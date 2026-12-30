/* Structural Dynamics Virtual Lab: experiments, challenges and guided experiments. This is the file to edit for teaching content.
   A plain browser script that also exports to Node; tests/dynamics-content.test.mjs checks every challenge and guided experiment. */
"use strict";
const DM=typeof module!=="undefined"&&module.exports?require("./dynamics-math.js"):DYNAMICS_MATH;

/* Each control: [id, label, unit, slider minimum, slider maximum, starting value, slider step]. */
const modules={
 formulation:{title:'Equation-of-Motion Builder',intro:'Start with the free-body diagram used in the lectures. Change the structural state and see how inertia, damping, stiffness, applied loading, and ground acceleration assemble into dynamic equilibrium.',controls:[['m','Mass m','kg',1,100,10,1],['k','Stiffness k','N/m',100,5000,1000,25],['c','Damping c','N·s/m',0,300,20,2],['u','Relative displacement u','m',-.20,.20,.08,.01],['vel','Relative velocity u̇','m/s',-1,1,.20,.05],['p','Applied force p(t)','N',-300,300,100,5],['ag','Ground acceleration üg','m/s²',-5,5,1,.1]],try:'Reverse the displacement or velocity. Which restoring-force arrow changes direction?'},
 free:{title:'Free Vibration Explorer',intro:'Investigate an SDOF oscillator released from an initial displacement and velocity. Measure decay as well as classifying undamped, underdamped, critical, and overdamped motion.',controls:[['m','Mass m','kg',1,50,10,.5],['k','Stiffness k','N/m',100,5000,1000,25],['c','Damping c','N·s/m',0,500,20,2],['x0','Initial displacement u₀','m',-.2,.2,.10,.01],['v0','Initial velocity u̇₀','m/s',-1,1,0,.05],['ncyc','Measured peak spacing n','cycles',1,10,3,1]],try:'Compare the measured amplitude after three cycles for 1%, 2%, and 5% damping.'},
 forced:{title:'Forced Vibration & Resonance',intro:'Sweep harmonic loading through an SDOF system. Compare the transient, steady-state, and total responses while relating resonance to force balance and phase.',controls:[['m','Mass m','kg',1,50,10,.5],['k','Stiffness k','N/m',100,5000,1000,25],['z','Damping ratio ξ (ζ)','',.005,.3,.05,.005],['F','Force amplitude p₀','N',1,250,50,1],['r','Frequency ratio β = ω̄/ωₙ','',.05,3,1,.01],['cycles','Excitation duration','cycles',1,30,8,1]],try:'At β = 1, reduce damping and increase the duration. Does the resonant amplitude appear immediately?'},
 bandwidth:{title:'Damping & Half-Power Bandwidth',intro:'Relate the width of a measured frequency-response peak to damping. Compare this estimate with the resonant-peak method from the lectures.',controls:[['z','Damping ratio ξ (ζ)','',.01,.25,.05,.005],['fn','Natural frequency fₙ','Hz',.5,12,3,.1],['f','Probe frequency','Hz',.1,20,3,.1]],try:'Compare the bandwidth and resonant-peak estimates at 2% and 10% damping.'},
 base:{title:'Base Excitation & Vibration Isolation',intro:'Move the support and distinguish relative deformation, absolute mass motion, and force transmitted through the spring–damper pair.',controls:[['m','Mass m','kg',1,50,10,.5],['k','Stiffness k','N/m',100,5000,1000,25],['z','Damping ratio ξ (ζ)','',.005,.35,.08,.005],['Y','Base amplitude u𝗀₀','mm',1,30,10,.5],['r','Frequency ratio β','',.05,4,1.8,.01]],try:'Compare low and high damping below resonance and again above the isolation threshold.'},
 periodic:{title:'Periodic Loading & Fourier Lab',intro:'Decompose a non-sinusoidal periodic force into harmonics, then use superposition to calculate structural response. A higher harmonic can cause resonance even when the fundamental does not.',controls:[['m','Mass m','kg',1,50,10,.5],['k','Stiffness k','N/m',100,5000,2500,25],['z','Damping ratio ξ (ζ)','',.005,.20,.05,.005],['P','Force amplitude','N',10,300,100,5],['f0','Fundamental frequency f̄','Hz',.1,5,.5,.05],['N','Fourier terms N','',1,15,5,1]],try:'With the triangular load, the fifth harmonic already sits close to the natural frequency. Raise f̄ until the third harmonic takes over.'},
 nonperiodic:{title:'Non-Periodic Loading Lab',intro:'Investigate how load duration and rise time affect step, pulse, ramp, and impulse response. Results are normalized by the natural period and static displacement so the governing relationships remain visible.',controls:[['m','Mass m','kg',1,50,10,.5],['k','Stiffness k','N/m',100,5000,1000,25],['z','Damping ratio ξ (ζ)','',0,.30,.05,.005],['P','Load magnitude p₀','N',10,300,100,5],['duration','Duration ratio tᴅ/Tₙ','',.02,5,.25,.005],['horizon','Plot horizon','Tₙ',1,8,4,.25],['cursor','Time cursor t/Tₙ','',0,8,.5,.01]],try:'Compare a short pulse with a slowly applied ramp. Which produces more dynamic overshoot?'},
 numerical:{title:'General Loading & Numerical Methods',intro:'Build Duhamel’s integral from delayed impulse responses and compare it with step-by-step direct integration. Change the time step to see accuracy, convergence, and equilibrium effects.',controls:[['m','Mass m','kg',1,50,10,.5],['k','Stiffness k','N/m',100,5000,1000,25],['z','Damping ratio ξ','',0,.20,.05,.005],['P','Load magnitude p₀','N',10,300,100,5],['duration','Load duration','Tₙ',.05,2,.4,.01],['dtRatio','Time step Δt/Tₙ','',.01,.4,.05,.005],['cursor','Observation time t/Tₙ','',0,4,1,.01]],try:'Increase Δt/Tₙ from 1/30 to 1/5 and compare the numerical error. Then choose central difference and push Δt/Tₙ past 1/π ≈ 0.318.'},
 nonlinear:{title:'Nonlinear Response & Hysteresis Lab',intro:'Compare an elastic structure with a yielding bilinear structure under the same dynamic loading. Direct integration enforces equilibrium while the restoring law evolves through loading and unloading.',controls:[['m','Mass m','kg',1,50,10,.5],['k','Initial stiffness k','N/m',100,5000,1000,25],['z','Viscous damping ratio ξ','',0,.15,.03,.005],['P','Peak load p₀','N',10,500,180,5],['fy','Yield force fᵧ','N',20,400,100,5],['alpha','Post-yield ratio α','',0,.20,.02,.005],['duration','Pulse duration','Tₙ',.1,3,.8,.02],['dtRatio','Time step Δt/Tₙ','',.005,.08,.02,.005]],try:'Cause yielding, then reduce the peak load until residual displacement becomes small.'},
 recordspectrum:{title:'Ground Motion & Response Spectrum Constructor',intro:'Solve a family of SDOF systems subjected to the same acceleration record. See how each peak time-history response becomes one point on a record-specific spectrum.',controls:[['T','Selected natural period Tₙ','s',.05,4,1,.01],['z','Selected damping ratio ξ','',0,.20,.05,.005],['weight','Structural weight W','kN',10,5000,1000,10]],try:'Compare pseudo-acceleration with actual peak absolute acceleration at short and long periods.'},
 statespace:{title:'State-Space Explorer',intro:'Rewrite the second-order SDOF equation as two coupled first-order equations. Follow the state trajectory, eigenvalues, inputs, and selected outputs.',controls:[['m','Mass m','kg',1,50,10,.5],['k','Stiffness k','N/m',100,5000,1000,25],['z','Damping ratio ξ','',0,1.5,.05,.01],['u0','Initial displacement u₀','m',-.2,.2,.10,.01],['v0','Initial velocity u̇₀','m/s',-1,1,0,.05],['F','Input amplitude','N or m/s²',0,20,5,.2],['r','Input frequency ratio β','',.1,3,1,.02]],try:'Increase damping and watch the eigenvalues and phase trajectory change.'},
 modes:{title:'Two-DOF Mode Shape Explorer',intro:'Explore a shear-building idealization: k₁ connects mass 1 to ground and k₂ connects mass 2 to mass 1. Eigenvectors describe relative motion, not absolute displacement.',controls:[['m1','Mass m₁','kg',1,50,10,.5],['m2','Mass m₂','kg',1,50,10,.5],['k1','Stiffness k₁','N/m',100,5000,1200,25],['k2','Stiffness k₂','N/m',100,5000,800,25]],try:'Make m₂ much larger than m₁ and observe both frequencies and mode shapes.'},
 mdof:{title:'Multi-Storey Modal Analysis',intro:'Extend the two-DOF idea to an N-storey shear building. Find its modes, see how much mass each mode mobilizes, and compare SRSS and CQC response-spectrum estimates with the exact modal time-history response to the same ground motion.',controls:[['N','Number of storeys','',2,6,4,1],['m','Floor mass m','t',10,200,50,5],['k','Ground-storey stiffness k','MN/m',5,200,40,1],['taper','Top-storey / ground-storey stiffness','',.3,1,1,.05],['z','Modal damping ratio ξ','',.01,.2,.05,.005]],try:'Lower the top-storey stiffness ratio and watch the first mode lose effective mass. Then compare SRSS and CQC with the exact time-history peak.'},
 tmd:{title:'Tuned Mass Damper Designer',intro:'Attach a secondary oscillator to split and suppress the primary resonance. Compare the coupled complex frequency response with the primary system alone.',controls:[['mp','Primary mass mₚ','kg',100,2000,1000,10],['kp','Primary stiffness kₚ','kN/m',100,3000,1000,10],['zp','Primary damping ζₚ','',.005,.15,.02,.005],['mt','TMD mass mₜ','kg',5,200,50,5],['tune','Tuning ratio fₜ/fₚ','',.7,1.3,1,.005],['zt','TMD damping ζₜ','',.005,.3,.08,.005],['r','Excitation ratio r','',.5,1.5,1,.005]],try:'Adjust tuning and TMD damping to make the primary peak as small as possible.'},
 spectrum:{title:'Synthetic Spectrum & Design-Shape Explorer',intro:'Explore an intentionally simplified spectrum shape for qualitative learning. This is neither record-specific nor a building-code design spectrum.',controls:[['T','Natural period Tₙ','s',.05,4,1,.01],['z','Damping ratio ζ','',.02,.20,.05,.005]],try:'Move the period from very short to long and compare pseudo-Sₐ and Sᴅ.'}
};

/* Starting values of the drop-down menus, by element id, and of the two on/off choices the challenges use. */
const MENU_DEFAULTS={
  formulation:{excitation:'force'},free:{dampingPreset:'custom'},periodic:{waveform:'triangle'},nonperiodic:{nonLoad:'step'},
  numerical:{numLoad:'step',quadrature:'left',directMethod:'linear'},nonlinear:{nlLoad:'blast'},recordspectrum:{gmRecord:'resonant',gmUnits:'g'},
  statespace:{ssInput:'free',ssOutput:'u'},mdof:{mdofRecord:'broadband',mdofMode:'1'},spectrum:{shape:'firm'}
};
const FLAG_DEFAULTS={bandwidth:{identified:false},nonperiodic:{compared:false}};
function defaultSettings(id){return{...Object.fromEntries(modules[id].controls.map(c=>[c[0],c[5]])),...MENU_DEFAULTS[id],...FLAG_DEFAULTS[id]}}

/* A typed value may go beyond the slider, up to the limits below. Quantities not listed (ratios, durations, counts) keep the slider's
   range, because the plots are drawn for that range. */
const TYPED_BY_UNIT={'kg':[.01,1e7],'N/m':[1,1e10],'N·s/m':[0,1e9],'kN/m':[1,1e7],'MN/m':[.01,1e5],'t':[.1,1e5],'kN':[.01,1e7],'m':[-10,10],'m/s':[-100,100],'m/s²':[-100,100],'mm':[.001,1e4],'N or m/s²':[0,1e8]};
const TYPED_BY_CONTROL={
  'formulation.p':[-1e8,1e8],'forced.F':[.001,1e8],'periodic.P':[.001,1e8],'nonperiodic.P':[.001,1e8],'numerical.P':[.001,1e8],'nonlinear.P':[.001,1e8],'nonlinear.fy':[.001,1e8],
  'forced.z':[.001,.99],'bandwidth.z':[.005,.35],'bandwidth.fn':[.05,100],'bandwidth.f':[.01,200],'base.z':[.001,.99],'periodic.z':[.001,.99],'periodic.f0':[.01,100],
  'nonperiodic.z':[0,.99],'numerical.z':[0,.99],'nonlinear.z':[0,.99],'recordspectrum.z':[0,.99],'statespace.z':[0,5],'mdof.z':[.001,.5],'tmd.zp':[.001,.99],'tmd.zt':[.001,.99],'spectrum.z':[.01,.5]
};
function typedLimits(id,control){return TYPED_BY_CONTROL[`${id}.${control[0]}`]||TYPED_BY_UNIT[control[2]]||[control[3],control[4]]}
const isWholeNumber=control=>control[6]===1&&Number.isInteger(control[3])&&['','cycles'].includes(control[2]);

/* check(s) receives the learner's current settings and returns [passed, message]. No challenge may pass on the starting values. */
const recordOf=s=>s.motion||DM.builtInMotion(s.gmRecord);
function tmdReduction(s){let alone=0,damped=0;for(let i=0;i<=300;i++){const q=DM.tmdCalc(s,.5+i/300);alone=Math.max(alone,q.alone);damped=Math.max(damped,q.with)}return(1-damped/alone)*100}
const challenges=[
 {m:'formulation',title:'Create instantaneous equilibrium',text:'Use the applied-force model and choose u, u̇, and p(t) so the computed acceleration magnitude is below 0.10 m/s².',hint:'For nearly zero acceleration, make p(t) approximately equal to cu̇ + ku.',
  check(s){const q=DM.formulationCalc(s,s.excitation);return[s.excitation==='force'&&Math.abs(q.a)<.1,`Current model: ${s.excitation}; ü = ${DM.fmt(q.a,2)} m/s².`]}},
 {m:'forced',title:'Control a resonant machine',text:'Make the dynamic magnification D less than 1.5 while keeping the frequency ratio β between 0.85 and 1.15.',hint:'Near resonance only damping limits the response. Type a damping ratio above the slider’s 0.30 if you need to.',
  check(s){const D=DM.forcedCalc(s).M;return[D<1.5&&s.r>=.85&&s.r<=1.15,`Current D = ${DM.fmt(D,2)} at β = ${DM.fmt(s.r,2)}.`]}},
 {m:'free',title:'Create 5% damping',text:'Create an underdamped free-vibration case with damping ratio between 4.5% and 5.5%.',hint:'Critical damping is 2mωₙ; set c to about 5% of that.',
  check(s){const z=DM.freeCalc(s,0).z;return[z>=.045&&z<=.055,`Current ξ = ${DM.fmt(z,3)} (${DM.fmt(z*100,1)}%).`]}},
 {m:'base',title:'Isolate the mass',text:'Cut the absolute motion of the mass below 15% of the base motion while keeping at least 5% damping.',hint:'Isolation needs a frequency ratio well beyond √2. Watch what extra damping does there.',
  check(s){const x=DM.tr(s.z,s.r);return[x<.15&&s.z>=.05,`Current uₜ/u𝗀₀ = ${DM.fmt(x,2)} with ξ = ${DM.fmt(s.z,3)}.`]}},
 {m:'modes',title:'Lower the first mode',text:'Reduce the first natural frequency below 0.8 Hz.',hint:'Increase one or both masses, or reduce a stiffness.',
  check(s){const f=DM.modesCalc(s).w[0]/2/Math.PI;return[f<.8,`Current f₁ = ${DM.fmt(f,2)} Hz.`]}},
 {m:'mdof',title:'Hit a target period',text:'Design a 5-storey shear building whose fundamental period lies between 0.50 s and 0.55 s.',hint:'T₁ grows with √(m/k). Start from the default mass and raise the storey stiffness.',
  check(s){const M=DM.mdofModel(s);return[M.N===5&&M.modes[0].T>=.5&&M.modes[0].T<=.55,`Storeys: ${M.N}; T₁ = ${DM.fmt(M.modes[0].T,3)} s.`]}},
 {m:'mdof',title:'Make higher modes matter',text:'Find a building in which the first mode carries less than 82% of the total mass.',hint:'A soft upper storey (low top/ground stiffness ratio) and more storeys shift mass participation to higher modes.',
  check(s){const M=DM.mdofModel(s);return[M.modes[0].share<.82,`Mode 1 effective mass = ${DM.fmt(M.modes[0].share*100,1)}%.`]}},
 {m:'tmd',title:'Tune a light mass damper',text:'With a TMD no heavier than 2% of the primary mass, reduce the peak response by at least 68%.',hint:'A light damper must be tuned slightly below the primary frequency. Try the Den Hartog button, then fine-tune.',
  check(s){const red=tmdReduction(s),mu=s.mt/s.mp;return[mu<=.02+1e-9&&red>=68,`Mass ratio ${DM.fmt(mu*100,1)}%; peak reduction ${DM.fmt(red,1)}%.`]}},
 {m:'bandwidth',title:'Estimate light damping',text:'Set the actual damping to about 2% (1.5% to 2.5%), identify the half-power points, and obtain an estimate within 0.2 percentage points.',hint:'Set ξ around 0.02, then use “Identify half-power points”.',
  check(s){const q=DM.hpCalc(s.z,s.fn),est=(q.f2-q.f1)/(2*s.fn);return[s.identified&&s.z>=.015&&s.z<=.025&&Math.abs(est-s.z)<.002,`Actual ξ = ${DM.fmt(s.z,3)}; estimated ξ = ${DM.fmt(est,3)}.${s.identified?'':' Identify the points first.'}`]}},
 {m:'periodic',title:'Find hidden harmonic resonance',text:'Use a square wave with at least five terms and tune its third harmonic to within 5% of the natural frequency.',hint:'The condition is 3f̄ ≈ fₙ. Adjust stiffness, mass, or fundamental frequency.',
  check(s){const b=3*2*Math.PI*s.f0/Math.sqrt(s.k/s.m);return[s.waveform==='square'&&s.N>=5&&Math.abs(b-1)<.05,`Waveform: ${s.waveform}; third-harmonic ratio β₃ = ${DM.fmt(b,3)}; N = ${s.N}.`]}},
 {m:'nonperiodic',title:'Make residual vibration govern',text:'Use a rectangular pulse shorter than half a natural period and make its maximum response occur after load removal.',hint:'Select the rectangular pulse and try the ⅛ Tₙ preset.',
  check(s){const q=DM.nonPeriodicData(s,s.nonLoad);return[s.nonLoad==='pulse'&&s.duration<.5&&q.max.time>s.duration,`Load: ${s.nonLoad}; tᴅ/Tₙ = ${DM.fmt(s.duration,3)}; peak at ${DM.fmt(q.max.time,3)} Tₙ.`]}},
 {m:'nonperiodic',title:'Apply a load pseudostatically',text:'Use a ramp loading and keep the maximum response ratio below 1.10, with the complete rise visible in the plot.',hint:'Make the rise time several natural periods; compare the 3Tₙ and 5Tₙ presets.',
  check(s){const q=DM.nonPeriodicData(s,s.nonLoad);return[s.nonLoad==='ramp'&&s.duration<s.horizon&&Math.abs(q.max.value)<1.1,`Load: ${s.nonLoad}; maximum R = ${DM.fmt(Math.abs(q.max.value),3)}; horizon = ${DM.fmt(s.horizon,1)} Tₙ.`]}},
 {m:'nonperiodic',title:'Validate the impulse approximation',text:'Create a short impulse with approximation error below 10% and activate the equal-impulse comparison.',hint:'Use tᴅ/Tₙ well below 0.1, then compare equal impulses.',
  check(s){const q=DM.nonPeriodicData(s,s.nonLoad);return[s.nonLoad==='impulse'&&q.error<.1&&s.compared,`Load: ${s.nonLoad}; approximation error = ${DM.fmt(q.error*100,1)}%; comparison ${s.compared?'on':'off'}.`]}},
 {m:'numerical',title:'Converge two numerical methods',text:'For a step load, make both Duhamel and direct-integration errors less than 1%.',hint:'Use a fine time step—approximately Δt/Tₙ ≤ 1/30—and a higher-order quadrature.',
  check(s){const q=DM.numericalData(s,s.numLoad,s.quadrature,s.directMethod,s.overrides);return[s.numLoad==='step'&&q.errD<.01&&q.errI<.01,`Load: ${s.numLoad}; Duhamel error ${DM.fmt(q.errD*100,2)}%; direct error ${DM.fmt(q.errI*100,2)}%.`]}},
 {m:'numerical',title:'Break an explicit method',text:'Use central difference and choose the largest time step for which it is still stable. Then increase Δt/Tₙ by one notch and confirm that it diverges.',hint:'The central-difference limit is Δt/Tₙ = 1/π ≈ 0.318. Check passes when the current step is within 0.02 above that limit and the solution has diverged.',
  check(s){const q=DM.numericalData(s,s.numLoad,s.quadrature,s.directMethod,s.overrides),r=q.dt/q.T;return[s.directMethod==='central'&&q.diverged&&r-1/Math.PI<.02,`Method: ${DM.DIRECT_METHODS[s.directMethod].name}; Δt/Tₙ = ${DM.fmt(r,3)}; ${q.diverged?'diverged':'stable'}.`]}},
 {m:'nonlinear',title:'Enter the inelastic range',text:'Cause yielding with peak ductility above 1.5 while keeping the residual displacement below 30 mm.',hint:'Raise the load above the yield force, then increase the post-yield ratio α: a hardening structure is pulled back toward its starting position.',
  check(s){const q=DM.nonlinearResponse(s,s.nlLoad,s.overrides),mu=DM.peakOf(q.u)/(s.fy/s.k),res=Math.abs(q.up[q.n]);return[q.yieldSteps>0&&mu>1.5&&res<.03,`Ductility μ = ${DM.fmt(mu,2)}; residual = ${DM.fmt(res*1000,1)} mm.`]}},
 {m:'recordspectrum',title:'Verify the rigid-system limit',text:'Choose a very short period for which pseudo-acceleration is within 20% of the record PGA.',hint:'Move Tₙ close to the left edge of the spectrum.',
  check(s){const motion=recordOf(s),q=DM.groundResponse(motion,s.T,s.z),pga=DM.peakOf(motion.a);return[s.T<=.15&&Math.abs(q.A-pga)/pga<.2,`Tₙ = ${DM.fmt(s.T,2)} s; A/PGA = ${DM.fmt(q.A/pga,2)}.`]}},
 {m:'statespace',title:'Build the base-acceleration output model',text:'Select harmonic ground acceleration as input and acceleration as the output.',hint:'For relative acceleration, the state-space feedthrough term is D = −1.',
  check(s){return[s.ssInput==='base'&&s.ssOutput==='a',`Input: ${s.ssInput}; output: ${s.ssOutput}.`]}},
 {m:'spectrum',title:'Limit displacement with damping',text:'On the firm-soil spectrum, keep the spectral displacement below 150 mm for a period of at least 0.70 s.',hint:'Sᴅ grows with period, so stay near 0.70 s and add damping.',
  check(s){const q=DM.spectrum(s.T,s.z,s.shape);return[s.shape==='firm'&&s.T>=.7&&q.Sd<.15,`Spectrum: ${s.shape}; Tₙ = ${DM.fmt(s.T,2)} s; Sᴅ = ${DM.fmt(q.Sd*1000,1)} mm.${s.shape==='firm'?'':' Switch the shape to Firm soil.'}`]}}
];

/* Guided experiments: predict, interact, observe, explain. "start" is loaded for the learner; "change" is what the learner must set.
   "metric" must match a readout label. "expect" is checked by the tests against the lab's own calculation. */
const guides={
 formulation:{metric:'Computed acceleration ü',start:{},change:{u:-.08},expect:'increase',
  question:'The mass is displaced 0.08 m to the right while a 100 N force pushes it right. You will move it to 0.08 m on the left, with the same force. Will the acceleration decrease, stay similar, or increase?',
  why:'The spring always pulls back toward zero displacement. On the right it opposes the load; on the left it pushes the same way as the load, so the two add up.',
  misconception:'Velocity and acceleration need not point the same way. A mass moving right is already being pulled left when the spring force dominates.'},
 free:{metric:'Damped frequency fᴅ',start:{},change:{c:40},expect:'similar',
  question:'The oscillator has 10% damping. You will double the damping coefficient c from 20 to 40 N·s/m. Will the damped frequency decrease, stay similar, or increase?',
  why:'fᴅ = fₙ√(1 − ξ²). Going from 10% to 20% damping changes the square root only from 0.995 to 0.980. Damping controls how fast the motion dies out, not how fast it oscillates.',
  misconception:'More damping does not noticeably slow the oscillation in real structures. Below about 20% damping, fᴅ and fₙ are practically equal.'},
 forced:{metric:'Magnification D',start:{r:2},change:{z:.1},expect:'similar',
  question:'The load runs at twice the natural frequency (β = 2) with 5% damping. You will double the damping to 10%. Will the magnification D decrease, stay similar, or increase?',
  why:'At β = 2 the inertia force controls the response: (1 − β²)² = 9, while the damping term (2ξβ)² is only 0.04 or 0.16. Damping matters near β = 1, where the first term vanishes.',
  misconception:'Adding damping is not a cure for every vibration problem. Away from resonance, changing the stiffness or mass does far more.'},
 bandwidth:{metric:'Bandwidth Δf',start:{identified:true},change:{z:.1},expect:'increase',
  question:'The half-power points are marked for 5% damping. You will double the damping to 10%. Will the bandwidth Δf decrease, stay similar, or increase?',
  why:'For light damping Δf ≈ 2ξfₙ, so doubling ξ doubles the width while the peak drops to half. That is why the width of a measured peak reveals the damping.',
  misconception:'A tall, narrow peak means low damping, not a strong structure. It shows how little energy is lost in each cycle.'},
 base:{metric:'Absolute mass amplitude',start:{r:3,z:.05},change:{z:.2},expect:'increase',
  question:'The support shakes at three times the natural frequency, so the mass is isolated. You will raise the damping from 5% to 20%. Will the motion of the mass decrease, stay similar, or increase?',
  why:'Above β = √2 the damper becomes a path that carries base motion into the mass. Damping helps while passing through resonance but makes isolation worse.',
  misconception:'More damping is not always better. Isolators need just enough to survive resonance on the way up to speed.'},
 periodic:{metric:'Total peak response',start:{waveform:'square',f0:1},change:{N:15},expect:'similar',
  question:'A square-wave load is built from 5 Fourier terms and looks wavy. You will use 15 terms, which makes it look much more like a square wave. Will the peak response of the structure decrease, stay similar, or increase?',
  why:'The added harmonics lie far above the natural frequency, where the structure hardly responds. The structure acts as a filter: a few low harmonics decide the response.',
  misconception:'A load does not have to be represented perfectly to get the response right. What matters is the harmonics near and below the natural frequency.'},
 nonperiodic:{metric:'Maximum response ratio',start:{nonLoad:'pulse',duration:.6},change:{duration:2.4},expect:'similar',
  question:'A rectangular pulse lasts 0.6 natural periods. You will make it four times longer (2.4 Tₙ) with the same force. Will the maximum response decrease, stay similar, or increase?',
  why:'The first peak arrives half a natural period after the load starts. Any pulse longer than 0.5 Tₙ is still acting then, so the maximum is already reached: about twice the static displacement, less damping.',
  misconception:'A longer load does not always mean a larger response. Duration matters mainly for pulses shorter than half the natural period.'},
 numerical:{metric:'Direct reference error',start:{},change:{dtRatio:.1},expect:'increase',
  question:'Direct integration uses 20 steps per natural period. You will double the time step, so only 10 steps remain. Will its error decrease, stay similar, or increase, and by how much?',
  why:'The method is second-order accurate: error grows with Δt². Doubling the step gives roughly four times the error, not twice.',
  misconception:'A stable solution is not automatically an accurate one. This time step is well inside the stability limit, yet the error is already several percent.'},
 nonlinear:{metric:'Maximum displacement',start:{fy:200},change:{fy:100},expect:'increase',
  question:'A blast-type pulse with a 180 N peak acts on a structure that yields at 200 N. You will halve the yield force to 100 N. Will the maximum displacement decrease, stay similar, or increase?',
  why:'Once the structure yields, its resistance stays near 100 N while the load is still pushing. The extra work must be absorbed by plastic deformation, so the structure moves much farther.',
  misconception:'Yielding is not the same as failure. It limits the force and absorbs energy, but the price is permanent displacement.'},
 recordspectrum:{metric:'Base-shear coefficient A/g',start:{gmRecord:'broadband',T:.5},change:{T:2},expect:'decrease',
  question:'A structure with a 0.5 s period is shaken by the broadband record. You will make it more flexible, with a 2.0 s period. Will its base-shear coefficient decrease, stay similar, or increase?',
  why:'A flexible structure lets the ground move underneath it, so less acceleration reaches the mass. Compare the spectral deformation D as well: the lower force is paid for with a much larger displacement.',
  misconception:'A stiffer structure is not automatically safer in an earthquake. It moves less but can attract much larger forces.'},
 statespace:{metric:'Eigenvalues λ₁,₂',start:{},change:{m:20,k:2000},expect:'similar',
  question:'You will double both the mass and the stiffness, keeping the damping ratio at 5%. Will the size of the eigenvalues decrease, stay similar, or increase?',
  why:'The eigenvalues are −ξωₙ ± iωₙ√(1 − ξ²). They depend only on ωₙ = √(k/m) and ξ, and doubling both m and k leaves ωₙ unchanged.',
  misconception:'A heavier structure does not always vibrate more slowly. Only the ratio of stiffness to mass sets the frequency.'},
 modes:{metric:'Mode 1 frequency',start:{},change:{k2:5000},expect:'increase',
  question:'You will make the upper spring k₂ about six times stiffer (800 to 5000 N/m) and leave k₁ alone. Will the first-mode frequency decrease, stay similar, or increase? Try to guess how much.',
  why:'It rises only from about 1.0 to 1.2 Hz. The lower spring is now the weak link: even with a rigid upper spring, both masses would move together on k₁ at √(k₁/(m₁+m₂)) = 1.23 Hz.',
  misconception:'Stiffening one storey six times does not raise the frequency by √6. The softest part of the load path controls the first mode.'},
 mdof:{metric:'Mode 1 effective mass',start:{},change:{taper:.3},expect:'decrease',
  question:'A four-storey building has equal storey stiffness. You will reduce the top storey to 30% of the ground-storey stiffness, tapering in between. Will the first mode’s share of the mass decrease, stay similar, or increase?',
  why:'The softer upper storeys deform more, so the first mode shape is concentrated near the roof and the lower floors take less part. Higher modes pick up the difference.',
  misconception:'One mode is not always enough. When the first mode carries less than 90% of the mass, codes ask for more modes.'},
 tmd:{metric:'Peak reduction',start:{tune:.95,zt:.125},change:{zt:.3},expect:'decrease',
  question:'The damper is close to its best tuning, with 12.5% damping. You will raise the TMD damping to 30%. Will the peak reduction decrease, stay similar, or increase?',
  why:'Too much damping locks the small mass to the structure. It stops moving relative to it, absorbs less energy, and the two split peaks merge back into one.',
  misconception:'A tuned mass damper does not work by adding weight or as much damping as possible. It works by moving a lot, slightly out of step with the structure.'},
 spectrum:{metric:'Spectral displacement Sᴅ',start:{},change:{T:2},expect:'increase',
  question:'You will double the natural period from 1.0 to 2.0 s on the firm-soil shape. The acceleration will drop. Will the spectral displacement decrease, stay similar, or increase?',
  why:'Sᴅ = Sₐ/ω². The acceleration halves, but 1/ω² becomes four times larger, so the displacement doubles.',
  misconception:'Lower acceleration does not mean lower demand. Long-period structures trade force for displacement, and drift often governs their design.'}
};
const guidedStart=id=>({...defaultSettings(id),...guides[id].start}), guidedEnd=id=>({...guidedStart(id),...guides[id].change});

if(typeof module!=="undefined"&&module.exports)module.exports={modules,MENU_DEFAULTS,FLAG_DEFAULTS,defaultSettings,typedLimits,isWholeNumber,tmdReduction,challenges,guides,guidedStart,guidedEnd};
