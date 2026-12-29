import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Briefcase, Laptop, Smartphone } from 'lucide-react';
import { SectionReveal, StaggerItem, StaggerList } from './PageMotion';

interface PlatformExperienceSectionProps {
  onExploreTools: () => void;
  onExploreMobileTools: () => void;
  onExploreBusinessPlans: () => void;
}

const WorkspaceIllustration: React.FC = () => (
  <svg
    viewBox="0 0 320 156"
    className="w-full h-full select-none"
    role="img"
    aria-label="Desktop and laptop PDF workspace illustration"
  >
    {/* Subtle grid backdrop */}
    <rect x="0" y="0" width="320" height="156" rx="12" fill="#FAF8FB" />
    <path
      d="M24 28H296M24 62H296M24 96H296M24 130H296"
      stroke="#400847"
      strokeOpacity="0.06"
      strokeWidth="1"
    />

    {/* Laptop frame */}
    <rect
      x="34"
      y="18"
      width="252"
      height="112"
      rx="10"
      fill="#FFFFFF"
      stroke="#400847"
      strokeOpacity="0.2"
      strokeWidth="1.5"
    />
    {/* Top window bar */}
    <rect x="34" y="18" width="252" height="22" rx="10" fill="#400847" />
    <rect x="34" y="30" width="252" height="10" fill="#400847" />
    <circle cx="48" cy="29" r="3" fill="#E7B0DE" />
    <circle cx="58" cy="29" r="3" fill="#FF5A0A" />
    <circle cx="68" cy="29" r="3" fill="#FFFFFF" fillOpacity="0.55" />
    <rect x="116" y="25" width="88" height="8" rx="4" fill="#FFFFFF" fillOpacity="0.16" />

    {/* Left workspace tool sidebar */}
    <rect x="44" y="48" width="60" height="72" rx="6" fill="#E7B0DE" fillOpacity="0.3" />
    <rect x="52" y="57" width="44" height="7" rx="3.5" fill="#400847" />
    <rect x="52" y="70" width="36" height="6" rx="3" fill="#400847" fillOpacity="0.35" />
    <rect x="52" y="82" width="40" height="6" rx="3" fill="#400847" fillOpacity="0.35" />
    <rect x="52" y="94" width="32" height="6" rx="3" fill="#400847" fillOpacity="0.35" />
    <rect x="52" y="106" width="44" height="8" rx="4" fill="#FF5A0A" />

    {/* Main workspace document sheets */}
    <rect
      x="114"
      y="48"
      width="102"
      height="72"
      rx="6"
      fill="#FAF8FB"
      stroke="#400847"
      strokeOpacity="0.14"
      strokeWidth="1"
    />
    <rect x="124" y="57" width="42" height="7" rx="3" fill="#400847" />
    <rect x="124" y="70" width="80" height="4.5" rx="2.25" fill="#400847" fillOpacity="0.22" />
    <rect x="124" y="79" width="68" height="4.5" rx="2.25" fill="#400847" fillOpacity="0.22" />
    <rect x="124" y="88" width="74" height="4.5" rx="2.25" fill="#400847" fillOpacity="0.22" />
    <rect x="124" y="100" width="34" height="12" rx="4" fill="#E7B0DE" />
    <rect x="163" y="100" width="42" height="12" rx="4" fill="#400847" />

    {/* Right action panel */}
    <rect x="224" y="48" width="52" height="33" rx="6" fill="#E7B0DE" fillOpacity="0.45" />
    <path d="M236 65L244 72L262 56" stroke="#400847" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <rect x="224" y="87" width="52" height="33" rx="6" fill="#FF5A0A" fillOpacity="0.12" stroke="#FF5A0A" strokeOpacity="0.45" strokeWidth="1" />
    <rect x="234" y="98" width="32" height="5" rx="2.5" fill="#FF5A0A" />
    <rect x="234" y="107" width="22" height="4" rx="2" fill="#400847" fillOpacity="0.45" />

    {/* Laptop base */}
    <path d="M20 132H300L292 142H28L20 132Z" fill="#400847" />
    <rect x="136" y="134" width="48" height="3.5" rx="1.75" fill="#E7B0DE" />
  </svg>
);

const MobileBrowserIllustration: React.FC = () => (
  <svg
    viewBox="0 0 320 156"
    className="w-full h-full select-none"
    role="img"
    aria-label="Responsive mobile browser document workflow illustration"
  >
    <rect x="0" y="0" width="320" height="156" rx="12" fill="#FAF8FB" />

    {/* Decorative responsive flow ribbons */}
    <rect x="28" y="40" width="70" height="76" rx="10" fill="#E7B0DE" fillOpacity="0.32" />
    <rect x="40" y="54" width="46" height="6" rx="3" fill="#400847" fillOpacity="0.5" />
    <rect x="40" y="66" width="36" height="5" rx="2.5" fill="#400847" fillOpacity="0.25" />
    <rect x="40" y="76" width="42" height="5" rx="2.5" fill="#400847" fillOpacity="0.25" />
    <rect x="40" y="92" width="38" height="10" rx="4" fill="#FF5A0A" />

    <rect x="222" y="40" width="70" height="76" rx="10" fill="#E7B0DE" fillOpacity="0.32" />
    <circle cx="242" cy="64" r="10" fill="#400847" />
    <path d="M238 64L241 67L247 61" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <rect x="234" y="82" width="44" height="5" rx="2.5" fill="#400847" fillOpacity="0.35" />
    <rect x="234" y="92" width="32" height="5" rx="2.5" fill="#400847" fillOpacity="0.22" />

    {/* Central responsive mobile browser frame */}
    <rect
      x="110"
      y="14"
      width="100"
      height="128"
      rx="16"
      fill="#400847"
    />
    <rect x="116" y="21" width="88" height="114" rx="11" fill="#FFFFFF" />

    {/* Mobile browser address bar */}
    <rect x="122" y="27" width="76" height="15" rx="5" fill="#FAF8FB" stroke="#400847" strokeOpacity="0.16" strokeWidth="1" />
    <circle cx="130" cy="34.5" r="2.5" fill="#FF5A0A" />
    <rect x="136" y="32.5" width="42" height="4" rx="2" fill="#400847" fillOpacity="0.55" />

    {/* Compact mobile PDF action card */}
    <rect x="122" y="48" width="76" height="36" rx="7" fill="#E7B0DE" fillOpacity="0.45" />
    <rect x="129" y="55" width="36" height="5" rx="2.5" fill="#400847" />
    <rect x="129" y="64" width="54" height="4" rx="2" fill="#400847" fillOpacity="0.45" />
    <rect x="129" y="72" width="40" height="6" rx="3" fill="#FF5A0A" />

    {/* Two stacked touch tiles inside mobile viewport */}
    <rect x="122" y="90" width="36" height="24" rx="6" fill="#FAF8FB" stroke="#400847" strokeOpacity="0.15" strokeWidth="1" />
    <rect x="128" y="97" width="20" height="4" rx="2" fill="#400847" />
    <rect x="128" y="104" width="14" height="3.5" rx="1.75" fill="#FF5A0A" />

    <rect x="162" y="90" width="36" height="24" rx="6" fill="#FAF8FB" stroke="#400847" strokeOpacity="0.15" strokeWidth="1" />
    <rect x="168" y="97" width="20" height="4" rx="2" fill="#400847" />
    <rect x="168" y="104" width="16" height="3.5" rx="1.75" fill="#400847" fillOpacity="0.4" />

    {/* Browser touch bar */}
    <rect x="142" y="124" width="36" height="3.5" rx="1.75" fill="#400847" fillOpacity="0.28" />
  </svg>
);

const BusinessIntelligenceIllustration: React.FC = () => (
  <svg
    viewBox="0 0 320 156"
    className="w-full h-full select-none"
    role="img"
    aria-label="Business document intelligence, repair passport and privacy radar illustration"
  >
    {/* Deep eggplant backdrop */}
    <rect x="0" y="0" width="320" height="156" rx="12" fill="#400847" />
    <circle cx="272" cy="30" r="46" fill="#E7B0DE" fillOpacity="0.1" />
    <circle cx="48" cy="134" r="38" fill="#FF5A0A" fillOpacity="0.14" />

    {/* Document DNA & Repair Passport card */}
    <rect x="24" y="22" width="154" height="112" rx="10" fill="#FFFFFF" />
    <rect x="36" y="34" width="64" height="7" rx="3.5" fill="#400847" />
    <rect x="144" y="32" width="22" height="11" rx="3" fill="#FF5A0A" />

    {/* Structural integrity bars */}
    <rect x="36" y="52" width="130" height="18" rx="5" fill="#FAF8FB" stroke="#400847" strokeOpacity="0.12" strokeWidth="1" />
    <circle cx="47" cy="61" r="4" fill="#FF5A0A" />
    <rect x="57" y="59" width="72" height="4" rx="2" fill="#400847" fillOpacity="0.7" />
    <rect x="138" y="58.5" width="20" height="5" rx="2.5" fill="#E7B0DE" />

    <rect x="36" y="76" width="130" height="18" rx="5" fill="#FAF8FB" stroke="#400847" strokeOpacity="0.12" strokeWidth="1" />
    <circle cx="47" cy="85" r="4" fill="#400847" />
    <rect x="57" y="83" width="60" height="4" rx="2" fill="#400847" fillOpacity="0.7" />
    <rect x="138" y="82.5" width="20" height="5" rx="2.5" fill="#FF5A0A" fillOpacity="0.28" />

    <rect x="36" y="102" width="84" height="18" rx="5" fill="#E7B0DE" fillOpacity="0.45" />
    <path d="M46 111L50 115L58 107" stroke="#400847" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <rect x="65" y="109" width="44" height="4" rx="2" fill="#400847" />

    {/* Privacy Radar module */}
    <rect
      x="192"
      y="22"
      width="104"
      height="112"
      rx="10"
      fill="#FFFFFF"
      fillOpacity="0.09"
      stroke="#E7B0DE"
      strokeOpacity="0.35"
      strokeWidth="1.25"
    />
    <circle cx="244" cy="68" r="28" stroke="#E7B0DE" strokeOpacity="0.35" strokeWidth="1.25" fill="none" />
    <circle cx="244" cy="68" r="18" stroke="#FF5A0A" strokeOpacity="0.85" strokeWidth="1.5" strokeDasharray="4 3" fill="none" />
    <circle cx="244" cy="68" r="7" fill="#FF5A0A" />
    <path d="M244 40V52M244 84V96M216 68H228M260 68H272" stroke="#E7B0DE" strokeOpacity="0.55" strokeWidth="1.25" strokeLinecap="round" />

    <rect x="212" y="108" width="64" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.85" />
    <rect x="222" y="118" width="44" height="4" rx="2" fill="#E7B0DE" fillOpacity="0.7" />
  </svg>
);

import { useApp } from '../context/AppContext';

export const PlatformExperienceSection: React.FC<PlatformExperienceSectionProps> = ({
  onExploreTools,
  onExploreMobileTools,
  onExploreBusinessPlans,
}) => {
  const { t } = useApp();

  const cards = [
    {
      indexLabel: '01 · DESKTOP',
      title: t('exp.card1Title'),
      description: t('exp.card1Desc'),
      ctaLabel: t('exp.card1Cta'),
      onClick: onExploreTools,
      Icon: Laptop,
      Illustration: WorkspaceIllustration,
      ctaClass: 'bg-[#400847] hover:bg-[#2E0533] text-white',
      accentRule: 'bg-[#400847]',
      iconBg: 'bg-[#E7B0DE]/40 text-[#400847]',
    },
    {
      indexLabel: '02 · MOBILE',
      title: t('exp.card2Title'),
      description: t('exp.card2Desc'),
      ctaLabel: t('exp.card2Cta'),
      onClick: onExploreMobileTools,
      Icon: Smartphone,
      Illustration: MobileBrowserIllustration,
      ctaClass:
        'bg-[#FAF8FB] hover:bg-[#E7B0DE]/35 text-[#400847] border border-[#400847]/25',
      accentRule: 'bg-[#E7B0DE]',
      iconBg: 'bg-[#400847]/8 text-[#400847]',
    },
    {
      indexLabel: '03 · BUSINESS',
      title: t('exp.card3Title'),
      description: t('exp.card3Desc'),
      ctaLabel: t('exp.card3Cta'),
      onClick: onExploreBusinessPlans,
      Icon: Briefcase,
      Illustration: BusinessIntelligenceIllustration,
      ctaClass: 'bg-[#C83D00] hover:bg-[#A63200] text-white shadow-sm',
      accentRule: 'bg-[#FF5A0A]',
      iconBg: 'bg-[#FF5A0A]/12 text-[#C83D00]',
    },
  ] as const;

  return (
    <section
      aria-labelledby="platform-experience-heading"
      className="bg-[#E7B0DE]/22 border-b border-[#400847]/12 overflow-x-clip"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20 space-y-10">
        <SectionReveal className="max-w-3xl mx-auto text-center space-y-3">
          <h2
            id="platform-experience-heading"
            className="text-2xl sm:text-3xl lg:text-4xl font-display font-extrabold text-[#400847] tracking-tight [text-wrap:balance]"
          >
            {t('exp.heading')}
          </h2>
          <p className="text-base sm:text-lg text-[#400847]/85 leading-relaxed [text-wrap:pretty]">
            {t('exp.sub')}
          </p>
        </SectionReveal>

        <StaggerList className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
          {cards.map((card, index) => {
            const IconComp = card.Icon;
            const IllustrationComp = card.Illustration;
            const isThirdCard = index === 2;

            return (
              <StaggerItem
                key={card.title}
                className={isThirdCard ? 'md:col-span-2 lg:col-span-1 flex' : 'flex'}
              >
                <article
                  className={`group w-full rounded-2xl bg-white border border-[#400847]/15 shadow-sm transition-all duration-200 hover:border-[#400847]/35 hover:shadow-md flex flex-col overflow-hidden ${
                    isThirdCard ? 'md:flex-row lg:flex-col' : ''
                  }`}
                >
                  {/* Top visual accent strip */}
                  <div className={`h-1 w-full shrink-0 lg:block ${isThirdCard ? 'md:hidden lg:block' : ''} ${card.accentRule}`} />

                  {/* Lightweight SVG visual preview */}
                  <div
                    className={`p-4 pb-0 shrink-0 ${
                      isThirdCard
                        ? 'md:w-5/12 md:p-6 md:pr-0 md:flex md:items-center lg:w-full lg:p-5 lg:pb-0'
                        : 'p-5 pb-0'
                    }`}
                  >
                    <motion.div
                      whileHover={{ scale: 1.015 }}
                      transition={{ duration: 0.2 }}
                      className="w-full aspect-[320/156] rounded-xl overflow-hidden border border-[#400847]/10"
                    >
                      <IllustrationComp />
                    </motion.div>
                  </div>

                  {/* Card body */}
                  <div className="p-6 flex-1 flex flex-col justify-between gap-6">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[11px] font-mono font-bold tracking-wider text-[#5D4B61]">
                          {card.indexLabel}
                        </span>
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg}`}
                          aria-hidden="true"
                        >
                          <IconComp className="w-4 h-4" />
                        </span>
                      </div>

                      <h3 className="mt-3 text-xl font-display font-bold text-[#400847] leading-snug">
                        {card.title}
                      </h3>

                      <p className="mt-2.5 text-sm text-[#5D4B61] leading-relaxed">
                        {card.description}
                      </p>
                    </div>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={card.onClick}
                        className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A0A] focus-visible:ring-offset-2 ${card.ctaClass}`}
                      >
                        <span>{card.ctaLabel}</span>
                        <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                      </button>
                    </div>
                  </div>
                </article>
              </StaggerItem>
            );
          })}
        </StaggerList>
      </div>
    </section>
  );
};
