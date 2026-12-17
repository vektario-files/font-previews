import json

live = json.load(open('/tmp/live_i18n.json'))
ar_en = live['footer.support']

p = 'src/lib/i18n.tsx'
s = open(p, encoding='utf-8').read()
s = s.replace('  "footer.rights": "© 2026 فيكتاريو. جميع الحقوق محفوظة.",',
              '  "footer.rights": "© 2026 فيكتاريو. جميع الحقوق محفوظة.",\n  "footer.support": "%s",' % ar_en[0])
s = s.replace('  "footer.rights": "© 2026 Vektario. All rights reserved.",',
              '  "footer.rights": "© 2026 Vektario. All rights reserved.",\n  "footer.support": "%s",' % ar_en[1])

q = 'src/routes/__root.tsx'
t = open(q, encoding='utf-8').read()
old = '      <div className="mx-auto max-w-6xl px-4">{t("footer.rights")}</div>'
new = ('      <div className="mx-auto max-w-6xl px-4">\n'
       '        {t("footer.rights")} ·{" "}\n'
       '        <a\n'
       '          href="https://t.me/Vektario_bot"\n'
       '          target="_blank"\n'
       '          rel="noopener"\n'
       '          className="underline underline-offset-2 hover:text-foreground"\n'
       '        >\n'
       '          {t("footer.support")}\n'
       '        </a>\n'
       '      </div>')
assert old in t
t = t.replace(old, new)
open(q, 'w', encoding='utf-8').write(t)
open(p, 'w', encoding='utf-8').write(s)
print('footer patched')
