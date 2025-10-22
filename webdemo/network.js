// network.js - Pure JavaScript implementation of the reversible network

// --- Constants (mirroring C++) ---
const STATE_SIZE = 800;
const IMAGE_SIZE = 784; // 28 * 28
const LAYERS = 10;
const TRANSFORMERS_PER_LAYER = STATE_SIZE / 4; // 200
const BITS_PER_TRANSFORMER = 20;
const CHROMOSOME_LENGTH = TRANSFORMERS_PER_LAYER * LAYERS * BITS_PER_TRANSFORMER; // 40000

// --- Helper: Generate Permutations (for small arrays like size 4) ---
function getPermutations(arr) {
    if (arr.length === 0) return [[]];
    const first = arr[0];
    const rest = arr.slice(1);
    const permsWithoutFirst = getPermutations(rest);
    const allPermutations = [];
    permsWithoutFirst.forEach(perm => {
        for (let i = 0; i <= perm.length; i++) {
            const permWithFirst = [...perm.slice(0, i), first, ...perm.slice(i)];
            allPermutations.push(permWithFirst);
        }
    });
    // Ensure consistent sorting (lexicographical) like std::next_permutation
    allPermutations.sort((a, b) => {
        for (let i = 0; i < a.length; i++) {
            if (a[i] !== b[i]) return a[i] - b[i];
        }
        return 0;
    });
    return allPermutations;
}

// --- Transformer Class ---
class Transformer {
    static _initialized = false;
    static _isInitializing = false; // Prevent multiple initializations
    static _initPromise = null; // Store the initialization promise

    // Static properties to hold loaded/generated tables
    static _WEIGHT_1_STATES;
    static _WEIGHT_2_STATES;
    static _WEIGHT_3_STATES;
    static _PERMUTATIONS_W1_W3;
    static _PERMUTATIONS_W2; // Loaded from JSON
    static _REVERSE_LOOKUP_W1;
    static _REVERSE_LOOKUP_W2;
    static _REVERSE_LOOKUP_W3;

    // --- ASYNCHRONOUS Initialization ---
    static async initialize_tables() {
        // Use a promise to handle concurrent calls and ensure init runs only once
        if (Transformer._initialized) return Promise.resolve();
        if (Transformer._isInitializing) return Transformer._initPromise;

        Transformer._isInitializing = true;
        console.log("Initializing Transformer tables...");

        Transformer._initPromise = new Promise(async (resolve, reject) => {
            try {
                // Define fixed tables directly
                Transformer._WEIGHT_1_STATES = Uint8Array.from([1, 2, 4, 8]);
                Transformer._WEIGHT_2_STATES = Uint8Array.from([3, 5, 6, 9, 10, 12]);
                Transformer._WEIGHT_3_STATES = Uint8Array.from([7, 11, 13, 14]);

                // Generate W1/W3 permutations
                Transformer._PERMUTATIONS_W1_W3 = getPermutations([0, 1, 2, 3]).map(p => Uint8Array.from(p));

                // --- Load W2 Permutations from JSON ---
                console.log("Fetching permutations_w2.json...");
                const response = await fetch('permutations_w2.json');
                if (!response.ok) {
                    throw new Error(`HTTP error fetching permutations_w2.json! status: ${response.status}`);
                }
                const perms_w2_lists = await response.json();
                console.log(`Loaded ${perms_w2_lists.length} W2 permutations.`);

                if (!Array.isArray(perms_w2_lists) || perms_w2_lists.length !== 720) {
                     throw new Error("Invalid format or incorrect number (expected 720) of permutations in JSON file.");
                }
                // Convert to Uint16Arrays
                Transformer._PERMUTATIONS_W2 = perms_w2_lists.map(p => Uint16Array.from(p));
                // --- End Loading W2 Permutations ---


                // Generate reverse lookup tables
                Transformer._REVERSE_LOOKUP_W1 = new Uint8Array(16).fill(0);
                Transformer._WEIGHT_1_STATES.forEach((val, i) => { Transformer._REVERSE_LOOKUP_W1[val] = i; });
                Transformer._REVERSE_LOOKUP_W2 = new Uint8Array(16).fill(0);
                Transformer._WEIGHT_2_STATES.forEach((val, i) => { Transformer._REVERSE_LOOKUP_W2[val] = i; });
                Transformer._REVERSE_LOOKUP_W3 = new Uint8Array(16).fill(0);
                Transformer._WEIGHT_3_STATES.forEach((val, i) => { Transformer._REVERSE_LOOKUP_W3[val] = i; });

                Transformer._initialized = true;
                Transformer._isInitializing = false;
                console.log("Transformer tables initialized successfully.");
                 // Verify table sizes (should be 24 and 720)
                console.log("W1/W3 Permutations count:", Transformer._PERMUTATIONS_W1_W3.length);
                console.log("W2 Permutations count:", Transformer._PERMUTATIONS_W2.length);

                resolve(); // Resolve the promise

            } catch (error) {
                console.error("Failed to initialize Transformer tables:", error);
                Transformer._isInitializing = false;
                // Make sure to reset initialized flag if error occurs during init
                Transformer._initialized = false;
                reject(error); // Reject the promise
            }
        });
        return Transformer._initPromise;
    }

    // Constructor remains synchronous
    constructor() {
        if (!Transformer._initialized) {
            console.warn("Transformer instantiated before tables initialized. Call ensureTransformerReady() on Network instance.");
            // We don't throw an error here, but `process` will fail later if tables aren't ready.
        }
    }

    bits_to_int(bits, start = 0, end = bits.length) {
        let result = 0;
        // Optimization: Avoid slice if using full array
        if (start === 0 && end === bits.length) {
             for (let i = 0; i < bits.length; i++) {
                result = (result << 1) | bits[i];
            }
        } else {
             // Handle views (like subarray) which might not have slice
             // Iterate using indices directly on the original typed array if possible
             if (bits.subarray) { // Check if it's a TypedArray supporting subarray
                 for (let i = start; i < end; i++) {
                     result = (result << 1) | bits[i];
                 }
             } else { // Fallback for regular arrays if needed (though we use TypedArrays)
                 const relevantBits = bits.slice(start, end);
                 for (let i = 0; i < relevantBits.length; i++) {
                    result = (result << 1) | relevantBits[i];
                 }
             }
        }
        return result;
    }


    process(input_4_bits, control_20_bits, output_4_bits) {
         if (!Transformer._initialized) {
            throw new Error("Transformer tables not initialized yet. Ensure async initialization completed.");
         }

        // Calculate weight (sum of bits) - handle TypedArray input
        let weight = input_4_bits[0] + input_4_bits[1] + input_4_bits[2] + input_4_bits[3];


        if (weight === 0 || weight === 4) {
            output_4_bits.set(input_4_bits); // Copy input to output
            return;
        }

        const input_int = this.bits_to_int(input_4_bits);
        let perm_index;
        let input_index;
        let output_int;
        let permutation;

        try {
            if (weight === 1) {
                perm_index = this.bits_to_int(control_20_bits, 0, 5); // First 5 bits
                perm_index %= Transformer._PERMUTATIONS_W1_W3.length; // 24
                input_index = Transformer._REVERSE_LOOKUP_W1[input_int];
                permutation = Transformer._PERMUTATIONS_W1_W3[perm_index];
                const output_idx = permutation[input_index];
                output_int = Transformer._WEIGHT_1_STATES[output_idx];
            } else if (weight === 2) {
                perm_index = this.bits_to_int(control_20_bits, 5, 15); // Next 10 bits
                perm_index %= Transformer._PERMUTATIONS_W2.length; // 720
                input_index = Transformer._REVERSE_LOOKUP_W2[input_int];
                permutation = Transformer._PERMUTATIONS_W2[perm_index];
                const output_idx = permutation[input_index];
                output_int = Transformer._WEIGHT_2_STATES[output_idx];
            } else { // weight === 3
                perm_index = this.bits_to_int(control_20_bits, 15, 20); // Last 5 bits
                perm_index %= Transformer._PERMUTATIONS_W1_W3.length; // 24
                input_index = Transformer._REVERSE_LOOKUP_W3[input_int];
                permutation = Transformer._PERMUTATIONS_W1_W3[perm_index];
                const output_idx = permutation[input_index];
                output_int = Transformer._WEIGHT_3_STATES[output_idx];
            }

            // Convert output_int back to 4 bits
            output_4_bits[0] = (output_int >> 3) & 1;
            output_4_bits[1] = (output_int >> 2) & 1;
            output_4_bits[2] = (output_int >> 1) & 1;
            output_4_bits[3] = output_int & 1;

        } catch (e) {
             console.error("Error during Transformer process:", e);
             console.error("Input:", input_4_bits, "Control:", control_20_bits, "Weight:", weight, "InputInt:", input_int, "PermIndex:", perm_index);
             // Fallback: copy input to output to prevent crash cascade
             output_4_bits.set(input_4_bits);
        }
    }
} // End Transformer Class

// --- Network Class ---
class Network {
    // Constructor still takes chromosome, but doesn't create transformer yet
    constructor(chromosome_array) {
        if (!chromosome_array || chromosome_array.length !== CHROMOSOME_LENGTH) {
            throw new Error(`Chromosome length must be ${CHROMOSOME_LENGTH}, got ${chromosome_array ? chromosome_array.length : 'undefined'}`);
        }
        this.chromosome = (chromosome_array instanceof Uint8Array) ? chromosome_array : Uint8Array.from(chromosome_array);
        // Defer transformer creation until tables are ready
        this.transformer = null;

        // --- Add storage for intermediate states ---
        this.intermediate_states = [];

        // Pre-allocate temporary arrays
        this._temp_state = new Uint8Array(STATE_SIZE);
        // Slices can now be views (subarrays) rather than separate arrays
        this._output_slice = new Uint8Array(4); // Still need for output buffer
    }

    // --- Async method to ensure transformer is ready ---
    async ensureTransformerReady() {
        if (!this.transformer) {
            // Wait for tables to load/init (handles concurrent calls safely)
            await Transformer.initialize_tables();
            // Now create the transformer instance
            this.transformer = new Transformer();
        }
    }


    perfect_shuffle(state) {
        // Use the pre-allocated temporary state for the copy
        this._temp_state.set(state); // Copy current state
        const mid = STATE_SIZE / 2;
        for (let i = 0; i < mid; i++) {
            state[2 * i] = this._temp_state[i];
            state[2 * i + 1] = this._temp_state[mid + i];
        }
    }

    // run_layer doesn't need to be async itself if ensureTransformerReady is called before predict
    run_layer(state, layer_index) {
        if (!this.transformer) {
             throw new Error("Transformer not initialized. Call ensureTransformerReady before predict.");
        }
        // Use the pre-allocated temporary state to build the output
        this._temp_state.set(state); // Copy current state to build upon

        for (let i = 0; i < TRANSFORMERS_PER_LAYER; i++) {
            const input_start = i * 4;
            // Use subarray (view) for input slice - more efficient
            const inputView = state.subarray(input_start, input_start + 4);
            // Use subarray (view) for control slice
            const transformer_id = (layer_index * TRANSFORMERS_PER_LAYER) + i;
            const gene_start = transformer_id * BITS_PER_TRANSFORMER;
            const controlView = this.chromosome.subarray(gene_start, gene_start + BITS_PER_TRANSFORMER);

            // Process uses views directly, output goes to pre-allocated slice
            this.transformer.process(inputView, controlView, this._output_slice);

            // Copy output slice into the correct position in temp_state
            this._temp_state.set(this._output_slice, input_start);
        }
        // Copy the completed next state back from temp_state
        state.set(this._temp_state);
    }

    // --- Predict becomes ASYNCHRONOUS ---
    async predict(image_784_bits) {
        // Ensure tables loaded & transformer created before starting
        await this.ensureTransformerReady();

        const state = new Uint8Array(STATE_SIZE);
        // Ensure input isn't too long and copy efficiently
        state.set(image_784_bits.subarray(0, IMAGE_SIZE));
        // Array is already zero-initialized beyond IMAGE_SIZE

        // --- Clear and store intermediate states ---
        this.intermediate_states = [state.slice()]; // Store initial state (make a copy)

        for (let i = 0; i < LAYERS; i++) {
            // run_layer is synchronous again, modifies state in place
            this.run_layer(state, i);
            this.intermediate_states.push(state.slice()); // Store state after layer (make a copy)
            if (i < LAYERS - 1) {
                this.perfect_shuffle(state);
                this.intermediate_states.push(state.slice()); // Store state after shuffle (make a copy)
            }
        }
        // console.log("Intermediate states stored:", this.intermediate_states.length); // Should be 20
        return state; // Return the final 800-bit state
    }

    // --- Helper for Visualization ---
    getTransformerDetails(layerIndex, transformerIndex, stateBeforeLayer) {
        if (!this.transformer || !Transformer._initialized) {
            throw new Error("Network or Transformer not ready.");
        }
        if (!stateBeforeLayer || stateBeforeLayer.length !== STATE_SIZE) {
             throw new Error("Valid state before layer is required.");
        }

        const inputStart = transformerIndex * 4;
        const inputBits = stateBeforeLayer.subarray(inputStart, inputStart + 4);

        const transformerId = (layerIndex * TRANSFORMERS_PER_LAYER) + transformerIndex;
        const geneStart = transformerId * BITS_PER_TRANSFORMER;
        const controlBits = this.chromosome.subarray(geneStart, geneStart + BITS_PER_TRANSFORMER);

        // Simulate the process call to get output and determine permutation
        const outputBits = new Uint8Array(4);
        const tempTransformer = this.transformer; // Use the initialized transformer

        const weight = inputBits[0] + inputBits[1] + inputBits[2] + inputBits[3];
        const inputInt = tempTransformer.bits_to_int(inputBits);
        let permutationInfo = "N/A (Weight 0 or 4)";
        let permutationIndex = -1;
        let permutation = null;
        let weightGroup = -1; // 1, 2, or 3
        let reverseLookupIndex = -1;
        let weightGroupStates = [];

        try {
            if (weight === 1 || weight === 3) {
                const offset = (weight === 1) ? 0 : 15;
                const size = 5;
                permutationIndex = tempTransformer.bits_to_int(controlBits, offset, offset + size) % Transformer._PERMUTATIONS_W1_W3.length;
                permutation = Transformer._PERMUTATIONS_W1_W3[permutationIndex];
                permutationInfo = `W${weight} Permutation #${permutationIndex} ([${permutation.join(',')}])`;
                weightGroup = weight;
                reverseLookupIndex = (weight === 1) ? Transformer._REVERSE_LOOKUP_W1[inputInt] : Transformer._REVERSE_LOOKUP_W3[inputInt];
                weightGroupStates = (weight === 1) ? Transformer._WEIGHT_1_STATES : Transformer._WEIGHT_3_STATES;

            } else if (weight === 2) {
                permutationIndex = tempTransformer.bits_to_int(controlBits, 5, 15) % Transformer._PERMUTATIONS_W2.length;
                permutation = Transformer._PERMUTATIONS_W2[permutationIndex];
                 // String representation might be too long, just show index
                 permutationInfo = `W2 Permutation #${permutationIndex}`; // Maybe add first few elements? [${Array.from(permutation.slice(0,3))}...]
                 weightGroup = 2;
                 reverseLookupIndex = Transformer._REVERSE_LOOKUP_W2[inputInt];
                 weightGroupStates = Transformer._WEIGHT_2_STATES;
            }

            // Actually calculate the output
            tempTransformer.process(inputBits, controlBits, outputBits);

        } catch (e) {
             console.error("Error calculating details in getTransformerDetails:", e);
             // Return partial info or rethrow
             return {
                 inputBits: Array.from(inputBits), controlBits: Array.from(controlBits), outputBits: [0,0,0,0], // Default output
                 permutationInfo: "Error during calculation", weight, inputInt, weightGroup: -1,
                 rawPermutation: null, reverseLookupIndex: -1, weightGroupStates: []
             }
        }


        return {
            inputBits: Array.from(inputBits), // Convert views to regular arrays for display
            controlBits: Array.from(controlBits),
            outputBits: Array.from(outputBits),
            permutationInfo: permutationInfo,
            weight: weight,
            inputInt: inputInt,
            weightGroup: weightGroup,
            rawPermutation: permutation ? Array.from(permutation) : null, // Send permutation data if applicable
            reverseLookupIndex: reverseLookupIndex,
            weightGroupStates: Array.from(weightGroupStates) // Convert TypedArray
        };
    }

} // End Network Class

// --- Scoring Function ---
function score_output(final_state) {
    const bin_scores = new Array(10).fill(0);
    const num_bins = 10;
    // Iterate through even indices (0, 2, 4...) up to index 798
    for (let k = 0; k < 400; k++) {
        if (final_state[k * 2] === 1) { // Check only even indices
            bin_scores[k % num_bins]++;
        }
    }

    let max_score = -1;
    const winners = [];
    for (let i = 0; i < num_bins; i++) {
        if (bin_scores[i] > max_score) {
            max_score = bin_scores[i];
            winners.length = 0; // Clear array
            winners.push(i);
        } else if (bin_scores[i] === max_score) {
            winners.push(i);
        }
    }

    // Simple tie-breaking: choose the smallest index among winners
    const predicted_digit = winners.length > 0 ? Math.min(...winners) : -1; // -1 if no bits set / error

    return { predicted_digit, bin_scores };
}

/*
# Python code to generate permutations_w2.json
# Save this as generate_perms_json.py and run it once.
import itertools
import json
import sys

try:
    perms_indices = list(itertools.permutations(range(6)))

    # Convert tuples to lists for JSON compatibility
    perms_lists = [list(p) for p in perms_indices]

    output_filename = "permutations_w2.json"
    with open(output_filename, 'w') as f:
        json.dump(perms_lists, f) # Use dump for direct file writing

    print(f"Saved {len(perms_lists)} permutations to {output_filename}")
    print(f"Ensure this file is in the same directory as index.html")

except Exception as e:
    print(f"Error generating permutations file: {e}", file=sys.stderr)

*/
