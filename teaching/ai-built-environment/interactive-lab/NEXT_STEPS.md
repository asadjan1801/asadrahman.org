# Interactive ML & Deep Learning Lab — Next Steps

All 24 lessons are live. Keep every module lightweight, browser-only, and free of paid or cloud APIs.

## Done (December 2026)

- New lesson: Attention Mechanism (step-by-step Q, K, V arithmetic; three heads; why scores are divided by √dₖ). The heads are set by hand; every number is computed in `attention-math.js`.
- New lesson: Transformers (architecture with parameter counts, position encodings, a tiny transformer trained in the browser, and image patches). `transformer-math.js` has hand-written backpropagation, checked against finite differences, and its parameter counts reproduce GPT-2 small and ViT-B/16.
- Redesign shared with the structural-dynamics lab (`/labs.css`): compact top bar, one lesson header, action buttons above the plot, controls that stay beside the plot, and the plot first on phones.
- Lesson search, and a tick in the lesson list when a guided experiment reaches step 4 (stored only in the browser).
- Lessons can draw HTML and SVG with `useConceptStage()` instead of the canvas.

## Done (November 2026)

- CNN Playground: Leaky ReLU/ELU, dilation, stride 3, padding 2 and three self-generated grayscale scenes; new views for multi-channel convolution (Channels), stacked layers and receptive fields (Layers & RF) and layer cost (Cost); a pool backward pass and a softmax classifier head in the Pipeline detail strip. The arithmetic is in `cnn-math.js`.
- New module: Object Detection (IoU, NMS, anchors, box offsets, precision–recall and AP), with the arithmetic in `detection-math.js`.
- Unit tests for the CNN and detection arithmetic: `node --test 'tests/*.test.mjs'`. They reproduce the d2l.ai anchor and NMS worked examples.
- Guided mode supports per-view experiments (`PREDICTION_VARIANTS` and `MISCONCEPTION_VARIANTS` in `learning.js`), chosen through `window.LAB_GUIDE_VARIANT[moduleId]`.

- Guided mode now uses one specific experiment per module (`PREDICTION_SCENARIOS` in `learning.js`). It records the named readout when the student reaches step 2 and reports the actual change against the prediction in step 3.
- The lab follows the operating-system reduce-motion setting until the student chooses otherwise.
- The redundant "Live" badges have been removed from the module list.

## Next

### 1. Built-environment context

Add civil-engineering presets alongside the abstract datasets:

- concrete strength vs. water–cement ratio for regression
- crack / no-crack features for logistic regression, KNN, and SVM
- bridge-deck condition ratings for decision trees
- an accelerometer record containing a damage event for the RNN
- crack and spalling pixel patterns for the CNN
- anomaly detection on vibration signatures for the autoencoder
- inspection captions such as "exposed rebar on pier cap" for the vision–language module

### 2. A module that links the two labs

Damage detection from natural-frequency shifts using the structural-dynamics models, or a small surrogate that learns spectral displacement.

### 3. Concept checks

- Two or three auto-graded questions per module.

### 4. Accessibility and responsive testing

- Complete keyboard-operation checks.
- Improve canvas text alternatives.
- On phones, keep the plot visible while a control is being adjusted (it now comes before the controls, but still scrolls away).
- Dark mode for both labs. The canvases use fixed light colours.

### 5. Final validation

Re-run the scripted check of every guided experiment after any change to module controls or readout labels. A scenario fails quietly if its `metric` label no longer matches a metric card.

## Optional future modules

- Embeddings and similarity
- Generative adversarial networks
- Transfer learning
- Reinforcement learning
