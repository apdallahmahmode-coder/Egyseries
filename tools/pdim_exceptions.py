#!/usr/bin/env python3
"""يخلّي pdim.json استثناءات بس: المقاسات الشاذة أو العرض الضعيف.

pdim.json خريطة id → [عرض, طول] لكل بوستر، والتطبيق بيستخدمها في مكانين:
  - pqOk(): اختيار «اختيار الليلة» (لازم نسبة ١.٣٥–١.٦٥ وعرض ≥ ٥٠٠)،
  - isWideP()/isContainP(): هل البوستر بعيد عن ٢:٣ فيتعرض كامل على خلفية مبلّطة.

أغلب الأعمال نسبتهم ٢:٣ القياسية، فمش محتاجين صف. السكربت بيسيب بس:
  - أي بوستر نسبة طوله/عرضه خارج ١.٣٥–١.٦٥،
  - أو عرضه أقل من ٥٠٠ بكسل (ده اللي pqOk بيرفضه).
وبعد كده الغياب في الملف معناه «٢:٣ قياسي» — وده اللي pqOk/isWideP بيعملوه دلوقتي.

الاستخدام:
    python3 tools/pdim_exceptions.py --check   # يقول العدد والحجم من غير كتابة
    python3 tools/pdim_exceptions.py           # يكتب pdim.json
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LO, HI, MINW = 1.35, 1.65, 500


def main():
    p = os.path.join(ROOT, 'pdim.json')
    d = json.load(open(p, encoding='utf-8'))
    keep = {}
    for k, v in d.items():
        try:
            w, h = int(v[0]), int(v[1])
        except Exception:
            keep[k] = v
            continue
        if w <= 0 or h <= 0:
            keep[k] = v
            continue
        r = h / float(w)
        if w < MINW or r < LO or r > HI:
            keep[k] = [w, h]
    before = os.path.getsize(p)
    out = json.dumps(keep, ensure_ascii=False, separators=(',', ':'))
    print('pdim: %d -> %d rows, %.0fKB -> %.0fKB raw, %s'
          % (len(d), len(keep), before / 1024, len(out.encode()) / 1024,
             'check only' if '--check' in sys.argv else 'written'))
    if '--check' not in sys.argv:
        open(p, 'w', encoding='utf-8').write(out)


if __name__ == '__main__':
    main()
