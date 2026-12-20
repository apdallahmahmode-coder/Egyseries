#!/usr/bin/env python3
"""يخلّي صور أول شاشة في index.html تشاور على مصغّرات cz-assets3 بدل البوستر الكامل.

الصور الستاتيك اللي في الـHTML بتتحمّل مع المستند نفسه، قبل أي سكربت، فمبدّل
المصغّرات في JS ما بيلحقهاش. السكربت ده بيحوّل:
  - <img src=".../cz-assets/p/X.webp">  →  src=".../cz-assets3/t/p/X_240.webp"
    مع data-fb للأصل وonerror يرجّعه لو المصغّرة مش موجودة.
  - data-bg=".../cz-assets/p/X.webp"    →  data-bg=".../cz-assets3/t/p/X_240.webp"

آمن إنه يتشغّل أكتر من مرة: أي صورة متحوّلة أصلاً مش هتتلمس.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AB = 'https://apdallahmahmode-coder.github.io/cz-assets/'
TB = 'https://apdallahmahmode-coder.github.io/cz-assets3/t/p/'
FALLBACK = ('data-fb="%sp/%s.webp" onerror="if(this.getAttribute(\'data-fb\'))'
            '{var f=this.getAttribute(\'data-fb\');this.removeAttribute(\'data-fb\');this.src=f}"')


def main():
    p = os.path.join(ROOT, 'index.html')
    s = open(p, encoding='utf-8').read()
    orig = s
    n_img = n_bg = 0

    def img_sub(m):
        nonlocal n_img
        tag = m.group(0)
        if 'cz-assets3' in tag or 'data-fb=' in tag:
            return tag
        m2 = re.search(r'src="' + re.escape(AB) + r'p/([A-Za-z0-9_-]+)\.webp"', tag)
        if not m2:
            return tag
        wid = m2.group(1)
        tag = tag.replace(m2.group(0), 'src="%s%s_240.webp" %s' % (TB, wid, FALLBACK % (AB, wid)))
        n_img += 1
        return tag

    s = re.sub(r'<img[^>]*cz-assets/p/[A-Za-z0-9_-]+\.webp[^>]*>', img_sub, s)

    def bg_sub(m):
        nonlocal n_bg
        n_bg += 1
        return 'data-bg="%s%s_240.webp"' % (TB, m.group(1))

    s = re.sub(r'data-bg="' + re.escape(AB) + r'p/([A-Za-z0-9_-]+)\.webp"', bg_sub, s)

    print('img %d, data-bg %d, changed %s' % (n_img, n_bg, 'yes' if s != orig else 'no'))
    if s != orig:
        open(p, 'w', encoding='utf-8').write(s)


if __name__ == '__main__':
    main()
