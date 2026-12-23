"""Gobernanza del repo: todo .md está en AGENTS.md y todo ame-* registrado tiene ficha .md y demo .json (con playground)."""
import json
import re
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
IGNORAR = {'.cache', '.serena', 'node_modules', '.git', '.claude'}


def ruta_web(p):
    return str(p.relative_to(RAIZ)).replace('\\', '/')


def archivos_md():
    return [p for p in RAIZ.rglob('*.md') if not (set(p.relative_to(RAIZ).parts) & IGNORAR) and p.name != 'AGENTS.md']


def tags_registrados():
    tags = set()
    for js in (RAIZ / 'js').glob('*.js'):
        tags |= set(re.findall(r"\['(ame-[a-z-]+)',\s*\w+\]", js.read_text(encoding='utf-8')))
    return tags


class Gobernanza(unittest.TestCase):
    def test_todo_md_esta_en_agents(self):
        agents = (RAIZ / 'AGENTS.md').read_text(encoding='utf-8')
        huerfanos = [ruta_web(p) for p in archivos_md() if ruta_web(p) not in agents]
        self.assertEqual(huerfanos, [], f'.md sin enlazar en AGENTS.md: {huerfanos}')

    def test_cada_ame_tiene_ficha_y_demo(self):
        tags = tags_registrados()
        self.assertGreaterEqual(len(tags), 13)
        manifiesto = {m['tag'] for m in json.loads((RAIZ / 'view' / 'demo' / 'manifest.json').read_text(encoding='utf-8'))}
        comp = RAIZ / 'view' / 'demo' / 'components'
        faltan = [t for t in sorted(tags) if not (comp / f'{t}.md').exists() or not (comp / f'{t}.json').exists() or t not in manifiesto]
        self.assertEqual(faltan, [], f'sin ficha, demo o línea en el manifest: {faltan}')

    def test_demos_con_playground(self):
        for f in (RAIZ / 'view' / 'demo' / 'components').glob('*.json'):
            doc = json.loads(f.read_text(encoding='utf-8'))
            self.assertEqual(doc['$schema'], 'iswc-preview/v1', f.name)
            demos = [b for s in doc['sections'] for b in s['blocks'] if b.get('kind') == 'demo']
            self.assertTrue(demos and all(d.get('controls') for d in demos), f'{f.name}: falta un bloque demo con controls')

    def test_agents_documenta_el_catalogo(self):
        agents = (RAIZ / 'AGENTS.md').read_text(encoding='utf-8')
        for necesario in ('iswc-share-button', 'av-link', 'av-spa-redirect', 'importar.py', 'fotos.py', 'relacionados.py', 'generar.py', 'paginas.py'):
            self.assertIn(necesario, agents)
        self.assertGreaterEqual(len(re.findall(r'\b[0-9a-f]{40}\b', agents)), 2)


if __name__ == '__main__':
    unittest.main()
