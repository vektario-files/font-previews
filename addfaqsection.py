p = 'src/routes/how-it-works.tsx'
s = open(p, encoding='utf-8').read()

start = s.index('      {/* Why */}')
end = s.index('      {/* CTA */}')
faq = '''      {/* FAQ */}
      <section className="mx-auto max-w-6xl px-4 2xl:max-w-[96rem] pb-20">
        <Reveal>
          <div className="text-center">
            <h2 className="text-2xl font-extrabold sm:text-3xl">{t("hiw.faq.title")}</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground sm:text-base">
              {t("hiw.faq.sub")}
            </p>
          </div>
        </Reveal>
        <style>{`summary::-webkit-details-marker{display:none}details>summary{list-style:none}.vk-faq-arrow{transition:transform .2s ease}details[open] .vk-faq-arrow{transform:rotate(180deg)}`}</style>
        <div className="mt-8 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface-2/40">
          {FAQS.map((f, i) => (
            <Reveal key={f}>
              <details className="px-5 py-5 sm:px-6" name="faq" open={i === 0}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
                  <h3 className="text-base font-bold sm:text-lg">{t(`${f}.t`)}</h3>
                  <span className="vk-faq-arrow grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground">
                    <ChevronDown className="h-4 w-4" />
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{t(`${f}.d`)}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </section>

'''
s = s[:start] + faq + s[end:]

# FAQS constant next to WHY
s = s.replace('''const WHY = [
  { icon: Zap, k: "hiw.w1" },
  { icon: Users, k: "hiw.w2" },
  { icon: Timer, k: "hiw.w3" },
  { icon: Wand2, k: "hiw.w4" },
] as const;''', '''const FAQS = [
  "hiw.faq1", "hiw.faq2", "hiw.faq3", "hiw.faq4", "hiw.faq5",
  "hiw.faq6", "hiw.faq7", "hiw.faq8", "hiw.faq9", "hiw.faq10",
] as const;''')

# ChevronDown import
if 'ChevronDown' not in s.split('function Reveal')[0]:
    s = s.replace('import {\n', 'import {\n  ChevronDown,\n', 1)

open(p, 'w', encoding='utf-8').write(s)
print('faq section written')
