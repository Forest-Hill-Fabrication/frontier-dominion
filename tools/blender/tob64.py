import sys, base64, os
out = sys.argv[1]; files = sys.argv[2:]
with open(out, 'w') as f:
    f.write('window.GLB = window.GLB || {};\n')
    for p in files:
        n = os.path.splitext(os.path.basename(p))[0]
        f.write(f"GLB['{n}'] = '{base64.b64encode(open(p,'rb').read()).decode()}';\n")
