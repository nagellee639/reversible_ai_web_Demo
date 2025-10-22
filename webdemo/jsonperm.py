# generate_perms_json.py
import itertools
import json

perms_indices = list(itertools.permutations(range(6)))

# Convert tuples to lists for JSON compatibility
perms_lists = [list(p) for p in perms_indices]

output_filename = "permutations_w2.json"
with open(output_filename, 'w') as f:
    json.dump(perms_lists, f) # Use dump for direct file writing

print(f"Saved {len(perms_lists)} permutations to {output_filename}")
