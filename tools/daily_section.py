#!/usr/bin/env python3
"""مولّد قسم «على القنوات» — بقى غلاف حوالين tools/schedule_section.py.

قبل b812 (١٨ ديسمبر ٢٠٢٦) كان الملف ده هو اللي بيكتب preview/schedule_section.json من
open-epg + elcinema، بفرق توقيت معايَر يدويًا (‎+14 ساعة) وتوزيع أيام على استنتاج
«الساعة رجعت لورا». النتيجة كانت مواعيد مختلفة لنفس المسلسل كل يوم، وميعادين متكررين
على نفس الكارت، و«الجاي» بيشاور على يوم تاني. اتشال المصدر ده من القسم: المصدر الوحيد
بقى elcinema بتاريخه الصريح.

الملف سايب هنا عشان أي حاجة قديمة بتنادي عليه ماتقعش؛ بيشغّل المولّد الصح.
"""
import os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
if __name__ == '__main__':
    sys.exit(subprocess.call([sys.executable, os.path.join(HERE, 'schedule_section.py')] + sys.argv[1:]))
