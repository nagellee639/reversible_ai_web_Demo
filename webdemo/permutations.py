import itertools
import sys

perms = list(itertools.permutations(range(6)))

print("Transformer._PERMUTATIONS_W2 = [")
for i, p in enumerate(perms):
    js_array = f"    Uint16Array.from([{', '.join(map(str, p))}])"
    if i < len(perms) - 1:
        js_array += ","
    print(js_array)
print("];")

# Verify length
print(f"// Generated {len(perms)} permutations.", file=sys.stderr)

