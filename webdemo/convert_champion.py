import numpy as np
import json
import os

NPY_FILENAME = "champion_chromosome_gpu.npy"
JSON_FILENAME = "champion_chromosome.json" # Output filename for web demo

if __name__ == "__main__":
    if not os.path.exists(NPY_FILENAME):
        print(f"Error: Champion file '{NPY_FILENAME}' not found.")
        print("Please run train_gpu.py to generate it first.")
        exit(1)

    try:
        print(f"Loading champion from '{NPY_FILENAME}'...")
        chromosome = np.load(NPY_FILENAME)

        # Basic validation
        if chromosome.ndim != 1:
             raise ValueError(f"Expected 1D array, but got shape {chromosome.shape}")
        # Optional: Check length if you know it
        # expected_length = 40000 # Example
        # if chromosome.shape[0] != expected_length:
        #    raise ValueError(f"Expected length {expected_length}, got {chromosome.shape[0]}")

        # Convert numpy array (likely uint8) to a standard Python list of numbers
        chromosome_list = chromosome.tolist()
        print(f"Chromosome loaded (Length: {len(chromosome_list)}).")

        print(f"Saving chromosome to '{JSON_FILENAME}'...")
        with open(JSON_FILENAME, 'w') as f:
            # Dump the list as a JSON array
            json.dump(chromosome_list, f)

        print("Conversion complete!")

    except Exception as e:
        print(f"An error occurred: {e}")
        exit(1)
