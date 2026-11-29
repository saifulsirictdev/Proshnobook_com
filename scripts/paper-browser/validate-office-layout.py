"""Validate generated browser fixtures; needs python-docx, python-pptx, Pillow, lxml.
Not an Office visual renderer. Never reads production data or credentials.
"""
from pathlib import Path
from zipfile import ZipFile
from io import BytesIO
import json
import posixpath
import re
from lxml import etree
from PIL import Image, ImageChops
from docx import Document
from pptx import Presentation

root = Path(__file__).resolve().parents[2]
out = root / '.cache/question-slides-browser'
ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
      'v': 'urn:schemas-microsoft-com:vml'}
results = {}
for name in ['question-paper.docx', 'layout-two-column.docx',
             'layout-landscape-three-column.docx',
             'classroom-slides.pptx', 'classroom-slides-no-ink.pptx']:
    with ZipFile(out / name) as z:
        parts = [n for n in z.namelist() if n.endswith(('.xml', '.rels'))]
        for part in parts:
            tree = etree.fromstring(z.read(part))
            if part.endswith('.rels'):
                for rel in tree:
                    if rel.get('TargetMode') == 'External':
                        raise AssertionError('Unexpected external relationship')
                    base = '' if part == '_rels/.rels' else part.split('/_rels/')[0]
                    target = posixpath.normpath(posixpath.join(base, rel.get('Target')))
                    assert target in z.namelist(), (part, target)
        media = [n for n in z.namelist() if '/media/' in n and n.endswith('.png')]
        for image in media:
            im = Image.open(BytesIO(z.read(image)))
            im.load()
            assert im.width > 0 and im.height > 0
        result = {'validXmlParts': len(parts), 'decodedPngs': len(media),
                  'internalRelationshipsValid': True}
        if name.endswith('.docx'):
            doc = Document(out / name)
            tree = etree.fromstring(z.read('word/document.xml'))
            text = '\n'.join(tree.xpath('//w:t/text()', namespaces=ns))
            assert tree.xpath('//w:txbxContent', namespaces=ns)
            assert any(n.endswith('.odttf') for n in z.namelist())
            if name == 'question-paper.docx':
                assert 'পূর্ণমান' in text and 'সময়' in text
                assert 'প্রশ্নবুক.কম উচ্চ বিদ্যালয় ও কলেজ' in text
                assert 'নিউটনের' in text and 'ভেক্টর' in text
            else:
                assert len(doc.sections) == 2
                assert 'আমাদের বিদ্যালয়' in text and 'সম্পাদনা করুন' not in text
                cols = 3 if 'three-column' in name else 2
                x = []
                for c in range(1, cols + 1):
                    boxes = tree.xpath(f'//v:rect[.//w:t[contains(.,"কলাম {c}:")]]/@style', namespaces=ns)
                    assert len(boxes) == 2
                    x.append(float(re.search(r'margin-left:([\d.]+)', boxes[0]).group(1)))
                assert all(b - a > 100 for a, b in zip(x, x[1:])), x
                assert round(doc.sections[0].top_margin.pt) == 30
                assert round(doc.sections[0].left_margin.pt) == 30
                if cols == 3:
                    assert doc.sections[0].page_width > doc.sections[0].page_height
                result['columnXPoints'] = x
            result.update(reader='python-docx', sections=len(doc.sections),
                          editableTextBoxes=len(tree.xpath('//w:txbxContent', namespaces=ns)))
        else:
            deck = Presentation(out / name)
            assert len(deck.slides) == 4
            assert (deck.slide_width, deck.slide_height) == (12192000, 6858000)
            for slide in deck.slides:
                assert len(slide.shapes) == 1 and slide.shapes[0].image.blob
            result.update(reader='python-pptx', slides=len(deck.slides))
        results[name] = result

with ZipFile(out / 'classroom-slides.pptx') as a, ZipFile(out / 'classroom-slides-no-ink.pptx') as b:
    def image(z, i):
        return Image.open(BytesIO(z.read(f'ppt/media/image{i}.png'))).convert('RGB')
    assert ImageChops.difference(image(a, 1), image(b, 1)).getbbox()
    assert ImageChops.difference(image(a, 2), image(b, 2)).getbbox() is None
results['inkToggle'] = 'Ink changes annotated slide only; unchanged slide pixels identical'
(out / 'office-layout-validation.json').write_text(json.dumps(results, ensure_ascii=False, indent=2))
print(json.dumps(results, ensure_ascii=False, indent=2))
