// app.js - Connects UI elements and network logic

// --- Wait for DOM to load ---
document.addEventListener('DOMContentLoaded', () => {

    // --- Global Variables ---
    let championChromosome = null;
    let network = null; // Will hold Network instance
    let lastPredictionStates = null; // To store intermediate states
    // No npyjs object needed

    // --- Canvas Setup ---
    const canvas = document.getElementById('drawing-canvas');
    const previewCanvas = document.getElementById('preview-canvas'); // Hidden canvas
    const previewContainer = document.getElementById('preview-container'); // Div to show preview

    // --- Verify Canvas Elements ---
    console.log("Canvas element:", canvas);
    console.log("Preview Canvas element:", previewCanvas);
    console.log("Preview Container element:", previewContainer);
    if (!canvas || !previewCanvas || !previewContainer) {
        console.error("One or more canvas elements not found!");
        document.body.innerHTML = "<h1>Error: Canvas elements not found. Check HTML IDs.</h1>";
        return; // Stop script execution
    }


    const ctx = canvas.getContext('2d', { willReadFrequently: true }); // Need willReadFrequently for repeated getImageData
    const previewCtx = previewCanvas.getContext('2d', { willReadFrequently: true });
    let previewImgCtx = null; // Initialize to null

     // Ensure previewContainer has dimensions before trying to get context or append
    previewContainer.style.width = '28px';
    previewContainer.style.height = '28px';

    // Get context or create canvas inside div
    if (previewContainer.tagName.toLowerCase() === 'canvas') {
        previewImgCtx = previewContainer.getContext('2d');
        // Set image rendering for existing canvas if needed
         previewImgCtx.imageSmoothingEnabled = false; // For sharp pixels
    } else { // It's likely a div
        const dynamicPreviewCanvas = document.createElement('canvas');
        dynamicPreviewCanvas.id = 'preview-canvas-dynamic'; // Give it an ID
        dynamicPreviewCanvas.width = 28;
        dynamicPreviewCanvas.height = 28;
        dynamicPreviewCanvas.style.width = '28px';
        dynamicPreviewCanvas.style.height = '28px';
        dynamicPreviewCanvas.style.display = 'block';
        dynamicPreviewCanvas.style.imageRendering = 'pixelated'; // Ensure pixelated rendering
        // Clear container before appending
        previewContainer.innerHTML = '';
        previewContainer.appendChild(dynamicPreviewCanvas);
        previewImgCtx = dynamicPreviewCanvas.getContext('2d');
        previewImgCtx.imageSmoothingEnabled = false; // For sharp pixels
    }

    // --- Verify Contexts ---
    console.log("Main Context:", ctx);
    console.log("Hidden Preview Context:", previewCtx);
    console.log("Visible Preview Context:", previewImgCtx);
     if (!ctx || !previewCtx || !previewImgCtx) {
        console.error("Failed to get one or more canvas contexts!");
         document.body.innerHTML = "<h1>Error: Failed to get canvas contexts. Browser might not support Canvas 2D.</h1>";
        return;
    }


    let isDrawing = false;
    let lastX = 0;
    let lastY = 0;

    // Set initial canvas style
    function initializeCanvasStyle() {
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 20; // Thick line for MNIST-like digits
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
    }
    initializeCanvasStyle(); // Initial setup


    // --- UI Elements ---
    const fileInput = document.getElementById('championFile');
    const clearButton = document.getElementById('clear-button');
    const predictButton = document.getElementById('predict-button');
    const statusDiv = document.getElementById('status');
    const predictionDiv = document.getElementById('prediction');
    const scoresDiv = document.getElementById('scores');
    // --- Visualization Elements ---
    const vizContainer = document.getElementById('visualization');
    const modal = document.getElementById('transformerModal');
    const modalCloseButton = modal.querySelector('.close-button');
    const modalTransformerInfo = document.getElementById('modal-transformer-info');
    const modalInputBits = document.getElementById('modal-input-bits');
    const modalControlBits = document.getElementById('modal-control-bits');
    const modalPermutationInfo = document.getElementById('modal-permutation-info');
    const modalOutputBits = document.getElementById('modal-output-bits');


    // --- Drawing Event Listeners ---
    function getCanvasPos(e) {
        const rect = canvas.getBoundingClientRect();
        let clientX, clientY;
        // Check for mouse event properties first
        if (e.clientX !== undefined && e.clientY !== undefined) {
             clientX = e.clientX;
             clientY = e.clientY;
        } else if (e.touches && e.touches.length > 0) {
            // Use first touch for position if mouse events aren't primary
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else if (e.changedTouches && e.changedTouches.length > 0) {
             // Use changedTouches for touchend events
             clientX = e.changedTouches[0].clientX;
             clientY = e.changedTouches[0].clientY;
        } else {
            // Fallback (shouldn't usually be needed for mouse/touch)
            console.warn("Could not determine event coordinates reliably.");
            return [lastX, lastY]; // Return last known position as fallback
        }
        // Calculate position relative to the canvas, ensuring it's within bounds
        const x = Math.max(0, Math.min(canvas.width, clientX - rect.left));
        const y = Math.max(0, Math.min(canvas.height, clientY - rect.top));
        return [x, y];
    }


    function startDrawing(e) {
        // console.log("Start Drawing Fired", e.type);
        e.preventDefault(); // Prevent default actions like text selection
        isDrawing = true;
        [lastX, lastY] = getCanvasPos(e);
        // Begin the path for drawing
        ctx.beginPath();
        ctx.moveTo(lastX, lastY); // Start path at the click/touch point
    }

    function draw(e) {
        if (!isDrawing) return;
        e.preventDefault();
        const [currentX, currentY] = getCanvasPos(e);
        // Draw line segment from the last point to the current point
        ctx.lineTo(currentX, currentY);
        ctx.stroke();
        // Update last position
        [lastX, lastY] = [currentX, currentY];
    }

    function stopDrawing(e) {
        if (!isDrawing) return; // Prevent multiple triggers
        // console.log("Stop Drawing Fired", e.type);
        e.preventDefault();
        isDrawing = false;
        ctx.beginPath(); // End the current path
        updatePreview(); // Update preview when drawing stops
    }

    // --- Assign Event Listeners ---
    // Mouse Events
    canvas.addEventListener('mousedown', startDrawing);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', stopDrawing);
    canvas.addEventListener('mouseout', stopDrawing); // Handle mouse leaving canvas

    // Touch Events
    canvas.addEventListener('touchstart', startDrawing);
    canvas.addEventListener('touchmove', draw);
    canvas.addEventListener('touchend', stopDrawing);
    canvas.addEventListener('touchcancel', stopDrawing);


    // --- Button Event Listeners ---
    clearButton.addEventListener('click', clearCanvas);
    predictButton.addEventListener('click', predictAndVisualize); // Changed target function
    fileInput.addEventListener('change', loadChampionFile); // Will trigger async load
    modalCloseButton.addEventListener('click', () => { modal.style.display = "none"; });
    // Close modal if clicking outside the content
    window.addEventListener('click', (event) => {
      if (event.target == modal) {
        modal.style.display = "none";
      }
    });


    // --- Functions ---
    function clearCanvas() {
        initializeCanvasStyle(); // Reset style and clear
        predictionDiv.textContent = 'Prediction: ?';
        scoresDiv.textContent = ''; // Clear scores completely
        updatePreview(); // Clear preview too
        clearVisualization(); // Clear visualization
        lastPredictionStates = null; // Reset stored states
    }

    function updatePreview() {
        // 1. Draw 280x280 -> hidden 28x28
        previewCtx.fillStyle = 'white';
        previewCtx.fillRect(0, 0, 28, 28);
        previewCtx.drawImage(canvas, 0, 0, 28, 28);

        // 2. Draw hidden 28x28 -> visible preview area
        if (previewImgCtx) {
            // Ensure sharp pixels - disable smoothing before drawing
            previewImgCtx.imageSmoothingEnabled = false;
            previewImgCtx.fillStyle = 'white';
            previewImgCtx.fillRect(0, 0, 28, 28);
            previewImgCtx.drawImage(previewCanvas, 0, 0);
        } else {
            console.error("Visible preview context (previewImgCtx) is null!");
        }
    }

    function getBinaryImageData() {
        updatePreview();
        // Get pixel data from the 28x28 preview canvas
        const imageData = previewCtx.getImageData(0, 0, 28, 28);
        const data = imageData.data; // RGBA values

        // Convert to binary array (784 elements)
        const binaryImage = new Uint8Array(IMAGE_SIZE);
        for (let i = 0; i < IMAGE_SIZE; i++) {
            // Pixel data is RGBA. Average RGB, then threshold.
            // MNIST expects white digit (1) on black background (0).
            // Canvas is black digit on white background. We need to invert.
            const r = data[i * 4];
            const g = data[i * 4 + 1];
            const b = data[i * 4 + 2];
            const avg = (r + g + b) / 3;
            // If average is dark (<128), it's part of the drawn digit -> output 1
            // If average is light (>=128), it's background -> output 0
            binaryImage[i] = avg < 128 ? 1 : 0;
        }
        return binaryImage;
    }

    // --- Load Champion (Modified for JSON) ---
    async function loadChampionFile(event) {
        const file = event.target.files[0];
        if (!file) {
            statusDiv.textContent = 'No file selected.';
            return;
        }
        // --- Change accepted file type ---
        if (!file.name.endsWith('.json')) {
            statusDiv.textContent = 'Error: Please select a .json champion file.';
            predictButton.disabled = true;
            return;
        }

        statusDiv.textContent = 'Loading champion...';
        predictButton.disabled = true;
        network = null; // Reset network object
        clearVisualization();
        lastPredictionStates = null;

        const reader = new FileReader();

        reader.onload = async (e) => {
            try {
                const jsonContent = e.target.result;
                const chromosomeList = JSON.parse(jsonContent); // Parse the JSON string

                // --- Validate the loaded list ---
                if (!Array.isArray(chromosomeList)) {
                    throw new Error("Invalid JSON format. Expected an array.");
                }
                if (chromosomeList.length !== CHROMOSOME_LENGTH) {
                    throw new Error(`Invalid chromosome length. Expected ${CHROMOSOME_LENGTH}, got ${chromosomeList.length}`);
                }
                // Convert list to Uint8Array
                championChromosome = new Uint8Array(chromosomeList);

                console.log(`Chromosome loaded from JSON. Length: ${championChromosome.length}`);
                statusDiv.textContent = 'Initializing network... (Fetching tables...)';

                // Create network instance
                network = new Network(championChromosome);

                // Wait for tables to load/init
                await network.ensureTransformerReady();

                statusDiv.textContent = 'Champion loaded successfully!';
                predictButton.disabled = false;
                console.log("Network initialized and ready.");
                // Generate initial empty visualization structure
                generateVisualizationStructure();

            } catch (error) {
                console.error("Error processing champion JSON or initializing network:", error);
                statusDiv.textContent = `Error: ${error.message}`;
                predictButton.disabled = true;
                network = null;
            }
        };

        reader.onerror = (e) => {
            console.error("Error reading file:", e);
            statusDiv.textContent = 'Error reading champion file.';
            predictButton.disabled = true;
            network = null;
        };

        // Read the file as text
        reader.readAsText(file);

    } // End async loadChampionFile


    // --- Combined Predict and Visualize Function ---
    async function predictAndVisualize() {
        if (!network || !Transformer._initialized) {
            statusDiv.textContent = 'Error: Network not ready or tables not loaded.';
            return;
        }

        statusDiv.textContent = 'Processing & Visualizing...';
        predictButton.disabled = true; // Disable while processing
        predictionDiv.textContent = 'Prediction: ...';
        scoresDiv.textContent = 'Bin Scores: ...';
        const binaryImage = getBinaryImageData();

        try {
            console.time("Prediction");
            const final_state = await network.predict(binaryImage); // predict now stores intermediate states
            const { predicted_digit, bin_scores } = score_output(final_state);
            console.timeEnd("Prediction");

            lastPredictionStates = network.intermediate_states; // Store for visualization clicks

            predictionDiv.textContent = `Prediction: ${predicted_digit}`;
            scoresDiv.textContent = 'Bin Scores:\n' +
                bin_scores.map((score, i) => `${i}: ${score}`).join('\n');

            // --- Update the Visualization ---
            updateVisualization(lastPredictionStates);
            statusDiv.textContent = 'Prediction complete. Click transformer regions below.';


        } catch (error) {
            console.error("Error during prediction/visualization:", error);
            statusDiv.textContent = `Error: ${error.message}`;
            predictionDiv.textContent = 'Prediction: Error';
            scoresDiv.textContent = '';
            clearVisualization();
            lastPredictionStates = null;
        } finally {
             if (network && Transformer._initialized) {
                 predictButton.disabled = false;
             }
        }
    }


    // --- Visualization Functions ---
    function generateVisualizationStructure() {
        vizContainer.innerHTML = ''; // Clear previous structure
        const stateBarHeight = 400; // Match CSS
        const bitHeight = stateBarHeight / STATE_SIZE; // Height per bit
        const transformerHeight = bitHeight * 4;

        for (let i = 0; i < (LAYERS * 2); i++) { // 10 layers + 9 shuffles + initial = 20 stages
            const stageIndex = i;
            const isShuffleStage = i % 2 !== 0 && i < (LAYERS * 2 - 1); // Indices 1, 3, ..., 17
            const isLayerStage = i % 2 === 0 && i > 0; // Indices 2, 4, ..., 18
            const isInputStage = i === 0;
            const isOutputStage = i === (LAYERS * 2 - 1); // Index 19
            const layerIndex = Math.floor(i / 2); // Layer index (0-9) for layer/shuffle stages

            const column = document.createElement('div');
            column.className = 'layer-column';
            column.id = `stage-${stageIndex}`;

            const label = document.createElement('div');
            label.className = 'layer-label';
            if (isInputStage) label.textContent = "Input";
            else if (isLayerStage) label.textContent = `Layer ${layerIndex}`;
            else if (isShuffleStage) label.textContent = `Shuffle ${layerIndex}`;
            else if (isOutputStage) label.textContent = "Output";

            const barContainer = document.createElement('div');
            barContainer.className = 'state-bar-container';
             // Store stage index for click handlers
            barContainer.dataset.stageIndex = stageIndex;
            barContainer.dataset.layerIndex = layerIndex; // Store layer index too


            // Add transformer regions only for Layer stages (indices 2, 4, ... 18)
            if (isLayerStage) {
                for (let t = 0; t < TRANSFORMERS_PER_LAYER; t++) {
                    const region = document.createElement('div');
                    region.className = 'transformer-region';
                    region.style.top = `${t * transformerHeight}px`;
                    region.dataset.transformerIndex = t; // Store index
                    // Layer index for transformers is (stageIndex / 2)
                    region.dataset.layerIndex = stageIndex / 2;
                    region.addEventListener('click', handleTransformerClick);
                    barContainer.appendChild(region);
                }
            }

            column.appendChild(label);
            column.appendChild(barContainer);

            // Add SVG for shuffle lines after Input and Layer stages (but not after last layer output)
            // Indices 0, 2, 4, ..., 18
            if (!isShuffleStage && !isOutputStage) {
                 const svgNS = "http://www.w3.org/2000/svg";
                 const svg = document.createElementNS(svgNS, "svg");
                 svg.setAttribute("class", "shuffle-svg");
                 svg.setAttribute("width", "30"); // Width of shuffle area
                 svg.setAttribute("height", `${stateBarHeight}`);
                 svg.setAttribute("id", `shuffle-svg-${layerIndex}`); // Use layer index 0-9

                 // Draw shuffle lines (simplified example: connect block halves centers)
                 const midY = stateBarHeight / 2;
                 const midBits = STATE_SIZE / 2;
                 const numLines = 20; // Draw fewer lines for performance
                 const step = Math.floor(midBits / numLines);

                 for(let i=0; i < numLines; i++){
                     const bit = i * step;
                     // Line from top half (left) to even pos (right)
                      const y1_top = (bit + step / 2) * bitHeight; // Midpoint of bit block in top half
                      const y2_even = (bit*2 + step / 2) * bitHeight; // Midpoint of corresponding even bit block
                      const line1 = document.createElementNS(svgNS, "line");
                      line1.setAttribute("x1", "0");
                      line1.setAttribute("y1", `${y1_top}`);
                      line1.setAttribute("x2", "30");
                      line1.setAttribute("y2", `${y2_even}`);
                      line1.setAttribute("class", "shuffle-line");
                      svg.appendChild(line1);

                      // Line from bottom half (left) to odd pos (right)
                       const y1_bottom = (midY + (bit + step / 2) * bitHeight); // Midpoint of bit block in bottom half
                       const y2_odd = ((bit*2 + step) + step / 2) * bitHeight; // Midpoint of corresponding odd bit block
                       const line2 = document.createElementNS(svgNS, "line");
                       line2.setAttribute("x1", "0");
                       line2.setAttribute("y1", `${y1_bottom}`);
                       line2.setAttribute("x2", "30");
                       line2.setAttribute("y2", `${y2_odd}`);
                       line2.setAttribute("class", "shuffle-line");
                       svg.appendChild(line2);
                 }
                 column.appendChild(svg);
            }


            vizContainer.appendChild(column);
        }
    }

    function updateVisualization(states) {
        if (!states || states.length !== (LAYERS * 2)) {
             console.warn("Intermediate states array is invalid for visualization. Expected 20 states.");
             clearVisualization();
             return;
        }
         const stateBarHeight = 400; // Match CSS

        states.forEach((stateData, stageIndex) => {
            const column = document.getElementById(`stage-${stageIndex}`);
            if (!column) return;
            const barContainer = column.querySelector('.state-bar-container');
            if (!barContainer) return;

            // --- Use efficient background image method ---
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = 1;
            tempCanvas.height = STATE_SIZE;
            const tempCtx = tempCanvas.getContext('2d');
            const imgData = tempCtx.createImageData(1, STATE_SIZE);
            for(let i=0; i < STATE_SIZE; i++){
                const colorVal = stateData[i] === 1 ? 0 : 255; // Black for 1, White for 0
                const offset = i * 4;
                imgData.data[offset + 0] = colorVal; // R
                imgData.data[offset + 1] = colorVal; // G
                imgData.data[offset + 2] = colorVal; // B
                imgData.data[offset + 3] = 255;      // A
            }
            tempCtx.putImageData(imgData, 0, 0);
            // Apply as background, scaling it vertically
            barContainer.style.backgroundImage = `url(${tempCanvas.toDataURL()})`;
            barContainer.style.backgroundSize = `100% ${stateBarHeight}px`;
            barContainer.style.backgroundRepeat = 'no-repeat';
        });
    }

    function clearVisualization() {
        // Find all state bars and reset their background
         vizContainer.querySelectorAll('.state-bar-container').forEach(bar => {
             bar.style.backgroundImage = 'none';
             bar.style.backgroundColor = 'white'; // Reset to default
         });
         // Clear modal if open
         if (modal.style.display === "block") {
             modal.style.display = "none";
         }
    }

     function renderBitArray(containerElement, bits) {
         containerElement.innerHTML = ''; // Clear previous
         if (!bits || !Array.isArray(bits)) return;
         bits.forEach(bit => {
             const bitDiv = document.createElement('span');
             bitDiv.className = `bit bit-${bit}`;
             bitDiv.textContent = bit;
             containerElement.appendChild(bitDiv);
         });
     }

    function handleTransformerClick(event) {
        const region = event.currentTarget;
        // Layer index for transformers is stageIndex / 2
        const layerIndex = parseInt(region.dataset.layerIndex);
        const transformerIndex = parseInt(region.dataset.transformerIndex);

        if (isNaN(layerIndex) || layerIndex < 1 || isNaN(transformerIndex) || !lastPredictionStates) {
            console.error("Invalid transformer click data or no prediction states stored.", region.dataset);
            return;
        }

        // State *before* the layer runs is at stageIndex = layerIndex * 2
        // But layerIndex in dataset is 1-based from the click, stage is 0-based
        const stageIndexBefore = layerIndex * 2;
        if(stageIndexBefore < 0 || stageIndexBefore >= lastPredictionStates.length){
             console.error(`Calculated invalid stage index ${stageIndexBefore} for layer ${layerIndex}`);
             return;
        }

        const stateBeforeLayer = lastPredictionStates[stageIndexBefore];

        if (!stateBeforeLayer) {
             console.error(`State data for stage before layer ${layerIndex} (index ${stageIndexBefore}) not found.`);
             return;
        }


        try {
             // Use layerIndex (1-10) for getTransformerDetails, but it expects 0-9
            const details = network.getTransformerDetails(layerIndex - 1, transformerIndex, stateBeforeLayer);

            modalTransformerInfo.textContent = `Layer ${layerIndex}, Transformer ${transformerIndex} (Global ID: ${(layerIndex-1) * TRANSFORMERS_PER_LAYER + transformerIndex})`;
            renderBitArray(modalInputBits, details.inputBits);
            renderBitArray(modalControlBits, details.controlBits);

            // Display more detailed permutation info
            let permText = details.permutationInfo;
            if(details.weightGroup > 0 && details.rawPermutation){
                 // Check if reverseLookupIndex is valid
                 if (details.reverseLookupIndex >= 0 && details.reverseLookupIndex < details.weightGroupStates.length) {
                     const inputStateName = details.weightGroupStates[details.reverseLookupIndex];
                     // Check if output index is valid
                     if (details.reverseLookupIndex < details.rawPermutation.length) {
                         const outputStateIndex = details.rawPermutation[details.reverseLookupIndex];
                         if (outputStateIndex >= 0 && outputStateIndex < details.weightGroupStates.length) {
                             const outputStateName = details.weightGroupStates[outputStateIndex];
                             permText += `\nInput ${details.inputInt} (Index ${details.reverseLookupIndex} in W${details.weightGroup} states [${details.weightGroupStates.join(',')}])`;
                             permText += `\n maps to Index ${outputStateIndex} -> Output ${outputStateName}`;
                         } else {
                            permText += `\n (Error: Invalid output state index ${outputStateIndex})`;
                         }
                     } else {
                         permText += `\n (Error: Invalid index ${details.reverseLookupIndex} for permutation)`;
                     }
                 } else {
                     permText += `\n (Error: Invalid reverse lookup index ${details.reverseLookupIndex} for input ${details.inputInt})`;
                 }

            }
            modalPermutationInfo.textContent = permText;

            renderBitArray(modalOutputBits, details.outputBits);

            modal.style.display = "block"; // Show the modal

        } catch (error) {
            console.error("Error getting transformer details:", error);
            statusDiv.textContent = `Error getting details: ${error.message}`;
            // Optionally close modal on error
             modal.style.display = "none";
        }
    }


    // --- Initial setup ---
    initializeCanvasStyle();
    clearCanvas(); // Ensures canvas and preview are initially white
    generateVisualizationStructure(); // Generate empty structure on load

}); // End of DOMContentLoaded listener
