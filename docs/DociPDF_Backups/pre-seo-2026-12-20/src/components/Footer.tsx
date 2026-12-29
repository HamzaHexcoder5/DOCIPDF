import React from 'react';
import { motion } from 'motion/react';
import { Globe } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { UnifiedSelect } from './UnifiedSelect';
import { useApp } from '../context/AppContext';
import type { CurrencyCode, PageRoute } from '../types';

const PLATFORM_LINKS: Array<[string, PageRoute]> = [
  ['All PDF Tools', 'tools'],
  ['Document Rescue', 'document-rescue'],
  ['Document DNA', 'document-dna'],
  ['Privacy Radar', 'privacy-radar'],
  ['PDF Trust Check', 'trust-check'],
  ['Layout Memory', 'layout-memory'],
  ['Human Review Service', 'human-review'],
];

const COMPANY_LINKS: Array<[string, PageRoute]> = [
  ['About DociPDF', 'about'],
  ['How It Works', 'how-it-works'],
  ['Pricing', 'pricing'],
  ['Customer Reviews', 'reviews'],
  ['Blog', 'blog'],
  ['Help Centre & FAQ', 'faq'],
  ['Contact & Custom Requests', 'contact'],
];

const LEGAL_LINKS: Array<[string, PageRoute]> = [
  ['Privacy Policy', 'privacy'],
  ['Terms and Conditions', 'terms'],
  ['Refund Policy', 'refunds'],
  ['Security', 'security'],
];

const SOCIAL_LINKS: Array<[string, string]> = [
  ['LinkedIn', 'https://www.linkedin.com/'],
  ['X', 'https://x.com/'],
  ['GitHub', 'https://github.com/'],
];

const linkClass =
  'text-sm text-white/80 hover:text-white transition-colors cursor-pointer text-start';

export const Footer: React.FC = () => {
  const { navigate, currency, setCurrency, exchangeState } = useApp();

  return (
    <footer className="bg-[#400847] text-white mt-20 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-white/15"
        >
          {/* Brand + Display Currency */}
          <div className="space-y-4">
            <motion.div whileHover={{ scale: 1.02 }} className="inline-block">
              <BrandLogo variant="horizontal" theme="dark" />
            </motion.div>
            <p className="text-sm text-[#E7B0DE] font-medium">
              Every Document. Perfectly Prepared.
            </p>
            <p className="text-sm text-white/70 leading-relaxed max-w-xs">
              Global AI-powered PDF tools, Document DNA diagnosis and repair, Privacy Radar, and quality verification.
            </p>
            <div className="pt-2">
              <label htmlFor="footer-currency" className="block text-xs font-semibold text-white/70 mb-1.5">
                Display Currency
              </label>
              <UnifiedSelect
                id="footer-currency"
                aria-label="Display Currency"
                value={currency}
                onChange={(v) => setCurrency(v as CurrencyCode)}
                size="sm"
                tone="dark"
                icon={<Globe className="w-4 h-4 text-[#E7B0DE]" aria-hidden="true" />}
                options={exchangeState.supportedCurrencies.map((c) => ({ value: c, label: c }))}
                className="min-w-[168px]"
              />
            </div>
          </div>

          {/* Platform */}
          <nav aria-label="Platform">
            <h3 className="text-sm font-semibold text-[#E7B0DE] mb-4">Platform</h3>
            <ul className="space-y-2.5">
              {PLATFORM_LINKS.map(([label, route]) => (
                <li key={route as string}>
                  <button type="button" onClick={() => navigate(route)} className={linkClass}>
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {/* Company */}
          <nav aria-label="Company">
            <h3 className="text-sm font-semibold text-[#E7B0DE] mb-4">Company</h3>
            <ul className="space-y-2.5">
              {COMPANY_LINKS.map(([label, route]) => (
                <li key={route as string}>
                  <button type="button" onClick={() => navigate(route)} className={linkClass}>
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {/* Legal & Security + Connect */}
          <div>
            <nav aria-label="Legal and Security">
              <h3 className="text-sm font-semibold text-[#E7B0DE] mb-4">Legal &amp; Security</h3>
              <ul className="space-y-2.5">
                {LEGAL_LINKS.map(([label, route]) => (
                  <li key={route as string}>
                    <button type="button" onClick={() => navigate(route)} className={linkClass}>
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="mt-6">
              <h3 className="text-sm font-semibold text-[#E7B0DE] mb-4">Connect</h3>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {SOCIAL_LINKS.map(([label, href]) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-white/80 hover:text-white transition-colors"
                  >
                    {label}
                  </a>
                ))}
              </div>
            </div>
          </div>
        </motion.div>

        <div className="flex flex-col items-center gap-2 pt-8 text-center text-xs text-white/60 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:text-left">
          <p className="sm:whitespace-nowrap">
            © {new Date().getFullYear()} DociPDF. Every Document. Perfectly Prepared.
          </p>
          <p className="max-w-full leading-snug sm:text-right sm:whitespace-nowrap">
            Private documents are never used for AI training without explicit informed consent.
          </p>
        </div>
      </div>
    </footer>
  );
};