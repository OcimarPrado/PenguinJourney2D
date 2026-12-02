import re, os, shutil
shutil.copy("script.js", "script.antes_fases.js")
shutil.copy("index.html", "index.antes_fases.html")
s = open("script.js", encoding="utf-8").read()

if "window.PENGUIN_LEVELS" in s:
    raise SystemExit("já separado, nada a fazer")

ini = s.index("const LEVELS = [")
fim = s.index("\n  ];", ini) + len("\n  ];")
bloco = s[ini:fim]

objs = re.findall(r"^    \{\n(.*?)^    \},?$", bloco, flags=re.M | re.S)
if len(objs) != 10:
    raise SystemExit(f"esperava 10 fases, achei {len(objs)}. Nada foi alterado.")

pastas = []
for corpo in objs:
    n = int(re.search(r"id:\s*(\d+)", corpo).group(1))
    pasta = f"src/fases/fase-{n:02d}"
    os.makedirs(pasta, exist_ok=True)
    linhas = ["{"] + [l[4:] if l.startswith("    ") else l for l in corpo.rstrip("\n").split("\n")] + ["}"]
    with open(f"{pasta}/level.js", "w", encoding="utf-8") as f:
        f.write(f"/* Fase {n} */\n(window.PENGUIN_LEVELS = window.PENGUIN_LEVELS || []).push(\n")
        f.write("\n".join(linhas))
        f.write("\n);\n")
    css = f"{pasta}/level.css"
    if not os.path.exists(css):
        with open(css, "w", encoding="utf-8") as f:
            f.write(f"/* Estilos específicos da fase {n} */\n")
    pastas.append(pasta)

novo = ("const LEVELS = (window.PENGUIN_LEVELS || []).slice().sort((a, b) => a.id - b.id);\n"
        "  if (!LEVELS.length) throw new Error('Nenhuma fase carregada (src/fases/*/level.js)');")
s = s[:ini] + novo + s[fim:]
open("script.js", "w", encoding="utf-8").write(s)

h = open("index.html", encoding="utf-8").read()
css_tags = "\n".join(f'<link rel="stylesheet" href="{p}/level.css">' for p in pastas)
js_tags = "\n".join(f'<script src="{p}/level.js"></script>' for p in pastas)
h, n1 = re.subn(r'(<link rel="stylesheet" href="style\.css">)', r"\1\n" + css_tags, h, count=1)
h, n2 = re.subn(r'(<script src="(?:script|game)\.js"></script>)', js_tags + r"\n\1", h, count=1)
open("index.html", "w", encoding="utf-8").write(h)
print("fases:", len(pastas), "| css linkado:", bool(n1), "| js linkado:", bool(n2))
