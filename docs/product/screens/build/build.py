# Assemble les planches : remplace @@HEAD@@, @@COVERS@@ et @@IC:a,b@@ dans src/*.dc.html -> project/
import json, re, sys, pathlib
root = pathlib.Path(sys.argv[0]).resolve().parent
icons = json.loads((root / "icons.json").read_text(encoding="utf-8"))
HEAD = '<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500&display=swap" rel="stylesheet">'
COVERS = """.cv{position:relative;overflow:hidden;container-type:inline-size;flex:none}
.c1{background:radial-gradient(circle at 50% 74%,#E8DCC8 0 20%,transparent 20.5%),linear-gradient(#24434E 0 66%,#16303A 66%)}
.c2{background:repeating-radial-gradient(circle at 0 100%,#B5573A 0 7%,#C76A4A 7% 7.8%)}
.c3{background:radial-gradient(circle at 68% 32%,#EDE6D6 0 14%,transparent 14.5%),#16181D}
.c4{background:#E6E0D4}.c4::after{content:"sel";position:absolute;left:7%;bottom:-6%;font:500 52cqw/1 Manrope,sans-serif;letter-spacing:-.04em;color:#161616}
.c5{background:linear-gradient(135deg,#C9A13B 0 44%,#151515 44% 58%,#C9A13B 58%)}
.c6{background:radial-gradient(ellipse at 50% 115%,rgba(237,235,230,.42),transparent 58%),linear-gradient(#5B4E6E,#2B2537)}
.c7{background:radial-gradient(circle at 36% 40%,#D9793A 0 23%,transparent 23.5%),#3E5A3B}
.c8{background:radial-gradient(circle at 58% 44%,rgba(242,238,230,.8),transparent 46%),#5D5956}"""
ASIDE = """<aside aria-label="Administration" style="flex: 1 1 240px; max-width: 264px; margin: 12px 0 12px 12px; border-radius: 16px; padding: 20px 12px 16px; box-sizing: border-box; background: #181818; border: 1px solid rgba(237,235,230,0.06); display: flex; flex-direction: column; gap: 24px">
<div style="display: flex; align-items: baseline; gap: 10px; margin-left: 12px"><img src="/_blob/16d042769234a5d36bfe945ed0daede7" alt="Ondify" style="width: 92px; height: 34px; object-fit: contain; object-position: left"><span style="font-size: 12px; line-height: 16px; color: #8A8884">admin</span></div>
<nav style="display: flex; flex-direction: column; gap: 2px">
<sc-for list="{{nav}}" as="n" hint-placeholder-count="6">
<a href="{{n.href}}" aria-current="{{n.cur}}" class="row" style="display: flex; align-items: center; gap: 12px; height: 40px; padding: 0 12px; border-radius: 10px; font-size: 14px; line-height: 20px; font-weight: 500; background: {{n.bg}}; color: {{n.color}}"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 256 256" fill="currentColor"><path d="{{n.d}}"></path></svg>{{n.label}}</a>
</sc-for>
</nav>
<a href="Accueil-web.dc.html" class="row" style="margin-top: auto; display: flex; align-items: center; gap: 12px; height: 40px; padding: 0 12px; border-radius: 10px; font-size: 14px; line-height: 20px; color: #8A8884"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 256 256" fill="currentColor"><path d="{{ic.back}}"></path></svg>Retour à l'écoute</a>
</aside>"""
NAVJS = """const items = [['Bibliothèque', ic.notes, '#'], ['Importer', ic.upload, 'Admin-importer.dc.html'], ['Artistes', ic.mic, '#'], ['Invitations', ic.link, 'Admin-invitations.dc.html'], ['Équipe', ic.users, '#'], ['Stockage', ic.drives, 'Admin-stockage.dc.html']];
const nav = items.map(([label, d, href]) => label === ACTIVE ? { label, d, href, cur: 'page', bg: 'rgba(237,235,230,0.08)', color: '#EDEBE6' } : { label, d, href, cur: 'false', bg: 'transparent', color: '#8A8884' });"""
def ic(m):
    names = [n.strip() for n in m.group(1).split(",")]
    return "{ " + ", ".join(f"{n}: '{icons[n]}'" for n in names) + " }"
for src in sorted((root / "src").glob(sys.argv[1] if len(sys.argv) > 1 else "*.dc.html")):
    t = src.read_text(encoding="utf-8").replace("@@HEAD@@", HEAD).replace("@@COVERS@@", COVERS).replace("@@ADMINASIDE@@", ASIDE).replace("@@NAVJS@@", NAVJS)
    t = re.sub(r"@@IC:([a-z0-9,\s]+)@@", ic, t)
    assert "@@" not in t, src.name
    (root.parent / "project" / src.name).write_text(t, encoding="utf-8")
    print(src.name, len(t))
