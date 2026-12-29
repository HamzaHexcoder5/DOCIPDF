import React from 'react';
import { ArrowRight, HelpCircle } from 'lucide-react';
import { getSeoPage, getSeoPageForTool } from '../seo/routes';

/**
 * Renders the crawlable copy that lives underneath a tool workspace.
 *
 * The same text is injected server-side into the HTML shell (so search engines
 * see it without JavaScript), and shown here so real visitors get the how-to
 * steps, limits, privacy notes and FAQ instead of only the upload box.
 */
export const ToolSeoContent: React.FC<{ toolId: string }> = ({ toolId }) => {
  const seo = getSeoPageForTool(toolId);
  if (!seo) return null;

  const related = seo.related
    .map((path) => getSeoPage(path))
    .filter((p): p is NonNullable<ReturnType<typeof getSeoPage>> => Boolean(p));

  return (
    <div className="space-y-8">
      {seo.sections.map((section) => (
        <section key={section.heading} className="space-y-3">
          <h2 className="font-display font-bold text-xl text-[#400847]">{section.heading}</h2>
          {section.body && <p className="text-sm text-[#5D4B61] leading-relaxed">{section.body}</p>}
          {section.bullets && section.bullets.length > 0 && (
            <ul className="list-disc pl-6 space-y-1.5 text-sm text-[#5D4B61] leading-relaxed">
              {section.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
          {section.steps && section.steps.length > 0 && (
            <ol className="list-decimal pl-6 space-y-1.5 text-sm text-[#5D4B61] leading-relaxed">
              {section.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          )}
        </section>
      ))}

      {seo.faqs.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display font-bold text-xl text-[#400847] inline-flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#C83D00]" />
            Frequently asked questions
          </h2>
          <div className="space-y-3">
            {seo.faqs.map((faq) => (
              <details
                key={faq.q}
                className="rounded-xl bg-white border border-[#400847]/12 p-4 open:shadow-sm"
              >
                <summary className="text-sm font-semibold text-[#400847] cursor-pointer">
                  {faq.q}
                </summary>
                <p className="mt-2 text-sm text-[#5D4B61] leading-relaxed">{faq.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display font-bold text-xl text-[#400847]">Related tools and pages</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {related.map((page) => (
              <a
                key={page.path}
                href={page.path}
                className="group rounded-xl bg-white border border-[#400847]/12 p-4 hover:border-[#400847]/30 transition-colors"
              >
                <p className="text-sm font-semibold text-[#400847] inline-flex items-center gap-1.5">
                  {page.h1}
                  <ArrowRight className="w-3.5 h-3.5 text-[#C83D00] group-hover:translate-x-0.5 transition-transform" />
                </p>
                <p className="mt-1 text-xs text-[#5D4B61] leading-relaxed line-clamp-2">
                  {page.description}
                </p>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
