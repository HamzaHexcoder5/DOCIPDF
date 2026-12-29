/**
 * Single source of truth for public URLs, page metadata and crawlable copy.
 *
 * Imported by BOTH the browser bundle (client-side meta updates) and the
 * Express server (server-delivered <head> metadata, sitemap.xml, 301 map and
 * pre-rendered body content for crawlers). Nothing here may import React or
 * touch `window`, otherwise the server bundle breaks.
 */

import { TOOLS_CATALOG } from '../data/toolsCatalog';
import { isAnnualOnlyTool } from '../data/toolAccess';
import type { PageRoute, ToolCategory, ToolDefinition } from '../types';

export const SITE_NAME = 'DociPDF';
export const SITE_TAGLINE = 'Every Document. Perfectly Prepared.';
export const SITE_ORIGIN = 'https://docipdf.com';
export const SITE_LOGO = `${SITE_ORIGIN}/brand/docipdf-logo-primary-transparent.png`;
export const SITE_OG_IMAGE = `${SITE_ORIGIN}/og-image.png`;
export const SUPPORT_EMAIL = 'support@docipdf.com';

export interface SeoSection {
  heading: string;
  body?: string;
  bullets?: string[];
  steps?: string[];
}

export interface SeoFaq {
  q: string;
  a: string;
}

export interface SeoPage {
  /** Canonical path, always leading slash, no trailing slash ('/' for home). */
  path: string;
  page: PageRoute;
  toolId?: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  sections: SeoSection[];
  faqs: SeoFaq[];
  /** Related canonical paths. */
  related: string[];
  breadcrumb: Array<{ name: string; path: string }>;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: number;
  /** Indexable public page. Private/app pages are never listed in the sitemap. */
  indexable: boolean;
  schemaType: 'WebPage' | 'WebApplication' | 'FAQPage' | 'AboutPage' | 'ContactPage';
}

/* ------------------------------------------------------------------ */
/* Static marketing / info pages                                       */
/* ------------------------------------------------------------------ */

type StaticPageSeed = Omit<SeoPage, 'breadcrumb' | 'indexable' | 'schemaType'> & {
  breadcrumbLabel?: string;
  schemaType?: SeoPage['schemaType'];
};

const staticPages: StaticPageSeed[] = [
  {
    path: '/',
    page: 'home',
    title: 'DociPDF | Online PDF Tools to Merge, Compress & Convert',
    description:
      'Merge, compress, edit and convert PDFs online with DociPDF. Start with welcome credits, buy pages as needed, or choose a fixed-term plan.',
    h1: 'PDF tools that diagnose, repair and prepare every document',
    intro:
      'DociPDF brings everyday PDF work — merging, splitting, compressing, converting, editing and OCR — together with deeper document intelligence: Document DNA diagnosis, Privacy Radar redaction, PDF Trust Check and Layout Memory. Get started with welcome credits, with pay-as-you-go pages and fixed-term plans available.',
    sections: [
      {
        heading: 'A complete PDF toolkit in one place',
        body:
          'Every tool runs in your browser wherever possible, so the file you are working on never has to leave your device. Conversions that need server-side AI (OCR, document diagnosis, repair planning) are processed on our secure backend and are never used for AI training without explicit consent.',
      },
      {
        heading: 'Beyond conversion: document quality and privacy',
        bullets: [
          'Document DNA scores formatting integrity, blank pages, font embedding and page dimensions.',
          'Document Rescue rebuilds broken or corrupted PDFs and produces a verified repair result.',
          'Privacy Radar finds emails, phone numbers, IDs and financial details, then permanently removes the text layer.',
          'PDF Trust Check verifies digital signatures and flags post-signing edits and hidden content.',
          'Layout Memory compares a new revision against an approved document layout.',
        ],
      },
      {
        heading: 'How DociPDF charges for work',
        body:
          'New accounts get five free processing credits. Pay-as-you-go page packs and monthly or annual plans are one-time manual purchases — there is no auto-renewal, and unused page balances stay until you use them.',
      },
    ],
    faqs: [
      {
        q: 'Is DociPDF free to try?',
        a: 'Yes. Every new account receives five free processing credits with no card required. You only pay when you need more processing capacity.',
      },
      {
        q: 'Do my documents get uploaded to a server?',
        a: 'Most tools — merging, splitting, compressing, page organisation, editing, image conversion and PDF to Word/Excel — run entirely in your browser. Only AI-assisted features such as OCR, Document DNA and repair planning send content to our backend for processing.',
      },
      {
        q: 'Do I need an account to use the tools?',
        a: 'You can try selected tools as a guest. Signing in with Google keeps your credits, history and purchased page balance attached to your account.',
      },
      {
        q: 'Which file types are supported?',
        a: 'PDF is supported across the toolkit. Conversion tools also accept DOCX, XLSX, JPG, PNG, TXT and HTML depending on the tool. Each tool page lists its exact input and output formats.',
      },
    ],
    related: ['/tools', '/pricing', '/document-dna', '/privacy-radar'],
    changefreq: 'weekly',
    priority: 1,
    schemaType: 'WebApplication',
  },
  {
    path: '/tools',
    page: 'tools',
    title: 'All PDF Tools — Convert, Compress, Edit & Repair PDFs | DociPDF',
    description:
      'Browse every DociPDF tool: organise PDF pages, convert PDF to Word, Excel or images, compress PDFs, edit and annotate, run OCR, and diagnose document quality.',
    h1: 'All DociPDF PDF tools',
    intro:
      'Browse the full toolkit by category — organise, convert, compress, edit, secure, OCR, quality-check and utility tools. Each tool page explains what it does, which formats it accepts and how to run it.',
    sections: [
      {
        heading: 'Browse by task',
        bullets: [
          'Organise PDF — merge, split, extract, delete, reorder, rotate, crop, number and stamp pages.',
          'Convert PDF — PDF to Word, Word to PDF, PDF to Excel, Excel to PDF, images, text and HTML.',
          'Compress PDF — balanced and strong compression presets with a custom target.',
          'Edit PDF — text, images, shapes, highlights, comments, watermarks, links and signatures.',
          'PDF Security — permanent redaction, flattening forms and metadata removal.',
          'OCR and text extraction — searchable PDFs, scanned PDF to Word and multilingual OCR.',
          'PDF quality and comparison — damage detection, font checks, layout diff and quality reports.',
          'Additional utilities — metadata viewer, page counter, size checker, bookmarks and tables.',
        ],
      },
      {
        heading: 'What every DociPDF tool has in common',
        body:
          'Tools run locally in your browser wherever technically possible, show the credit cost before you start, and record every completed job in your dashboard history so you can download results again.',
      },
    ],
    faqs: [
      {
        q: 'How many PDF tools does DociPDF include?',
        a: 'The toolkit currently includes more than eighty individual operations across eight categories. A small number of advanced security tools such as PDF encryption are marked as coming soon until native encryption support ships.',
      },
      {
        q: 'How do I find the right tool?',
        a: 'Use the search box on the tools page or the category filters. Every tool also links to related tools for the same job.',
      },
    ],
    related: ['/pricing', '/merge-pdf', '/pdf-to-word', '/compress-pdf'],
    changefreq: 'weekly',
    priority: 0.9,
  },
  {
    path: '/pricing',
    page: 'pricing',
    title: 'PDF Tool Pricing | Pay per Page and Plans | DociPDF',
    description:
      'Compare DociPDF plans, processing credit costs and per-use tools. Calculate your pay-as-you-go page total before checkout. One-time payments in INR.',
    h1: 'Simple, one-time pricing for document work',
    intro:
      'Start with welcome processing credits. Buy pages as needed, or choose a fixed-term plan. See the total before checkout. All purchases are one-time.',
    sections: [
      {
        heading: 'What you pay for',
        bullets: [
          'Free Starter gives you welcome credits for selected basic tools.',
          'Pay as you go — buy pages only when you need them; unused pages stay in your account.',
          'Monthly includes a pool of credits for standard PDF tools.',
          'Annual includes plan credits and access to advanced diagnostics and OCR.',
          'Privacy Radar, Layout Memory, Human Document Review, Trust Checker and Signature Checker are priced per use.',
        ],
      },
      {
        heading: 'Prices and currencies',
        body:
          'Checkout charges are in INR. Use the page calculator to preview your purchase total and review the final amount before paying.',
      },
    ],
    faqs: [
      {
        q: 'Is there an automatic renewal?',
        a: 'Every DociPDF purchase is a one-time payment. Renew Monthly or Annual manually when you need more access.',
      },
      {
        q: 'Do unused pages expire?',
        a: 'Pay-as-you-go pages stay in your balance until they are used. Subscription credits follow the validity of the plan that granted them.',
      },
      {
        q: 'Which currencies are supported?',
        a: 'Prices are settled in Indian Rupees. The site displays an approximate amount in USD, EUR, GBP, CAD, AUD, SGD, AED, SAR, JPY, CNY, MYR, IDR, BRL and CHF using live exchange rates.',
      },
    ],
    related: ['/tools', '/refunds', '/faq', '/contact'],
    changefreq: 'weekly',
    priority: 0.9,
  },
  {
    path: '/document-dna',
    page: 'document-dna',
    title: 'Document DNA — PDF Integrity Diagnosis & Repair Passport | DociPDF',
    description:
      'Document DNA inspects a PDF for blank pages, inconsistent page sizes, missing font embeddings and OCR quality, then issues a verifiable Repair Passport.',
    h1: 'Document DNA: diagnose a PDF before you send it',
    intro:
      'Document DNA reads the structure of your PDF — page geometry, fonts, text density, images and blank pages — produces an integrity score with a plain-English explanation, and exports a Repair Passport you can attach to the repaired file.',
    sections: [
      {
        heading: 'What Document DNA checks',
        bullets: [
          'Page dimensions and orientation consistency across the document.',
          'Blank pages and pages with almost no extractable text.',
          'Duplicate pages and repeated content blocks.',
          'Font names, subsetting and embedding problems that break printing.',
          'Text quality indicators that suggest the document is a flat scan.',
          'Form fields, bookmarks and document metadata.',
        ],
      },
      {
        heading: 'How to run a diagnosis',
        steps: [
          'Open Document DNA and drop a PDF into the upload area.',
          'Wait for the structural inspection to finish — this runs locally in your browser.',
          'Review the integrity score, detected issues and the explanation for each finding.',
          'Apply the suggested fixes, then export the Repair Passport as a PDF record.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Does Document DNA modify my original file?',
        a: 'No. Diagnosis is read-only. Fixes are applied to a copy that you download separately, and your original file stays untouched.',
      },
      {
        q: 'What is a Repair Passport?',
        a: 'A Repair Passport is a PDF record listing the issues detected, the fixes applied and the resulting integrity score, so a reviewer can see what changed.',
      },
      {
        q: 'Is Document DNA free?',
        a: 'Diagnosis uses processing credits from your plan or free allowance. A Document DNA passport export can also be purchased as a one-off add-on.',
      },
    ],
    related: ['/document-rescue', '/trust-check', '/tools', '/pricing'],
    changefreq: 'monthly',
    priority: 0.85,
  },
  {
    path: '/document-rescue',
    page: 'document-rescue',
    title: 'Document Rescue — Repair Corrupted PDF Files Online | DociPDF',
    description:
      'Repair damaged or corrupted PDFs online. Document Rescue rebuilds broken structures, recovers readable pages and produces a clean, verified output file.',
    h1: 'Document Rescue: rebuild a damaged PDF',
    intro:
      'When a PDF will not open, prints blank pages or fails validation, Document Rescue attempts a structural rebuild: it re-parses objects, recovers readable pages and produces a clean file you can open, print and archive.',
    sections: [
      {
        heading: 'Typical problems Document Rescue handles',
        bullets: [
          'Files that fail to open in a reader with a structure or xref error.',
          'Documents that open but print blank or partially blank pages.',
          'PDFs exported by broken generators with damaged object streams.',
          'Files that were truncated during an interrupted download or copy.',
        ],
      },
      {
        heading: 'How the repair works',
        steps: [
          'Upload the damaged PDF.',
          'DociPDF inspects the object structure and identifies recoverable pages.',
          'A repair plan is generated so you can see what will be rebuilt.',
          'Run the repair and download the recovered document.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Can every corrupted PDF be repaired?',
        a: 'No. If the file contains no recoverable page objects, the damage is not repairable by software. Document Rescue reports what it could and could not recover instead of producing a silently broken file.',
      },
      {
        q: 'Will the repaired file keep my original formatting?',
        a: 'Recovered pages keep their original content streams. Where a font or resource is missing from the damaged file, the repair report lists it so you know what changed.',
      },
    ],
    related: ['/document-dna', '/trust-check', '/tools', '/pricing'],
    changefreq: 'monthly',
    priority: 0.85,
  },
  {
    path: '/privacy-radar',
    page: 'privacy-radar',
    title: 'Privacy Radar — Permanent PDF Redaction That Removes Text | DociPDF',
    description:
      'Find emails, phone numbers, ID numbers and financial details in a PDF, then permanently redact them so the underlying text cannot be copied or searched.',
    h1: 'Privacy Radar: real redaction, not a black box',
    intro:
      'Drawing a black rectangle over text does not remove it — the characters stay selectable and copyable underneath. Privacy Radar detects sensitive values, then rebuilds the page so the redacted text is genuinely gone.',
    sections: [
      {
        heading: 'What Privacy Radar detects',
        bullets: [
          'Email addresses and phone numbers.',
          'Identification numbers and account references.',
          'Financial details such as card-like and invoice reference patterns.',
          'Names and addresses flagged during the AI review pass.',
        ],
      },
      {
        heading: 'Why permanent redaction matters',
        body:
          'A redaction that only covers text can be defeated by selecting the page, copying it, or running a text extraction tool. Privacy Radar applies redaction at the content-stream level, so the removed characters are not present in the exported file.',
      },
      {
        heading: 'How to redact a document',
        steps: [
          'Upload the PDF and run the detection pass.',
          'Review every finding and uncheck anything that must stay visible.',
          'Apply the redaction to generate a new, cleaned PDF.',
          'Download the redacted file and keep the original separately.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Is a black rectangle enough to redact a PDF?',
        a: 'No. A shape drawn over text leaves the original characters in the file. Anyone can select the text or extract it. Privacy Radar removes the text itself, not just its visibility.',
      },
      {
        q: 'Can redacted content be recovered?',
        a: 'The redacted output is rebuilt without the removed characters, so the redacted values are not recoverable from that file. Always keep the original in a secure location if you need it.',
      },
      {
        q: 'Does Privacy Radar send my document to an AI model?',
        a: 'Pattern-based detection runs locally. When you run the optional AI review pass, page text is sent to our backend for classification and is not used for model training.',
      },
    ],
    related: ['/trust-check', '/remove-metadata', '/document-dna', '/pricing'],
    changefreq: 'monthly',
    priority: 0.85,
  },
  {
    path: '/trust-check',
    page: 'trust-check',
    title: 'PDF Trust Check — Verify Signatures and Detect Tampering | DociPDF',
    description:
      'Check whether a PDF was modified after signing, verify digital signature integrity, and expose hidden text, JavaScript and metadata tricks in the document.',
    h1: 'PDF Trust Check: is this document really untouched?',
    intro:
      'PDF Trust Check examines a signed or sensitive PDF for post-signature edits, incremental updates, hidden layers, embedded JavaScript and metadata inconsistencies, so you can see whether the document is what it claims to be.',
    sections: [
      {
        heading: 'What Trust Check inspects',
        bullets: [
          'Digital signature fields and their byte-range coverage.',
          'Incremental updates applied after the signature was created.',
          'Hidden or invisible text layers and white-on-white content.',
          'Embedded JavaScript actions and automatic launch behaviour.',
          'Metadata, producer and modification-date inconsistencies.',
          'Suspicious annotations and form-field changes.',
        ],
      },
      {
        heading: 'Reading the result',
        body:
          'Trust Check reports each finding with a severity and a short explanation. A clean result means no post-signing edits were detected in the inspected areas — it is a technical inspection, not a legal opinion.',
      },
    ],
    faqs: [
      {
        q: 'Can Trust Check tell me if a signature is legally valid?',
        a: 'No. It performs a technical inspection of the file structure and signature coverage. Legal validity depends on the signing certificate, jurisdiction and your agreement terms.',
      },
      {
        q: 'What does a post-signing edit look like?',
        a: 'A PDF can be updated incrementally after signing. Trust Check reports those updates and whether they fall inside or outside the signed byte range.',
      },
    ],
    related: ['/document-dna', '/privacy-radar', '/document-rescue', '/pricing'],
    changefreq: 'monthly',
    priority: 0.85,
  },
  {
    path: '/layout-memory',
    page: 'layout-memory',
    title: 'Layout Memory — Compare PDF Revisions for Layout Drift | DociPDF',
    description:
      'Save an approved document layout, then compare new revisions for changes in margins, fonts, headings and table structure before anything is published.',
    h1: 'Layout Memory: catch layout drift between revisions',
    intro:
      'Layout Memory stores the structural fingerprint of an approved document — page geometry, fonts, heading hierarchy, margins and tables — then compares each new revision against it and reports exactly what moved.',
    sections: [
      {
        heading: 'What gets compared',
        bullets: [
          'Page size, orientation and margin consistency.',
          'Font families, sizes and heading hierarchy.',
          'Heading text changes between revisions.',
          'Table count and structural hints.',
          'Page count and blank-page differences.',
        ],
      },
      {
        heading: 'Typical use cases',
        body:
          'Brand and legal teams use Layout Memory to confirm that a regenerated contract, invoice template or report still matches the approved layout before it is sent to a client.',
      },
    ],
    faqs: [
      {
        q: 'Does Layout Memory store my documents?',
        a: 'It stores a structural profile — fonts, dimensions, headings and counts — not the document content itself.',
      },
      {
        q: 'Can I compare more than two revisions?',
        a: 'You can keep multiple saved layout profiles and compare any new file against the profile you select.',
      },
    ],
    related: ['/document-dna', '/compare-pdfs', '/trust-check', '/pricing'],
    changefreq: 'monthly',
    priority: 0.8,
  },
  {
    path: '/how-it-works',
    page: 'how-it-works',
    title: 'How DociPDF Works — Processing, Credits and Privacy | DociPDF',
    description:
      'How DociPDF processes documents: browser-side tools, server-side AI features, credit costs, file size limits and what happens to your files after processing.',
    h1: 'How DociPDF works',
    intro:
      'DociPDF separates work that can run safely in your browser from work that needs server-side AI. This page explains which is which, how credits are charged and what happens to your files.',
    sections: [
      {
        heading: 'Step 1 — choose a tool and upload',
        body:
          'Open a tool, drop in a file and DociPDF inspects it before processing: page count, page size, text density and detected problems. The credit cost is shown before you run anything.',
      },
      {
        heading: 'Step 2 — process',
        bullets: [
          'Browser-side tools (merge, split, organise, compress, edit, convert, redact) run locally using WebAssembly and JavaScript. The file does not leave your device.',
          'Server-side AI tools (OCR, Document DNA analysis, repair planning) send only the pages required for analysis to our backend.',
          'Every completed job is recorded in your dashboard history with its output size and summary.',
        ],
      },
      {
        heading: 'Step 3 — download and keep the record',
        body:
          'Results download directly to your device. Processing history and credit transactions are stored against your account so you can audit what was charged and when.',
      },
      {
        heading: 'File limits and credits',
        body:
          'Free accounts can process files up to 50 MB; paid plans raise this to 100 MB. Each tool consumes credits according to its processing level — basic, standard, advanced or intensive — and the cost is displayed before you run it.',
      },
    ],
    faqs: [
      {
        q: 'Are my files stored on DociPDF servers?',
        a: 'Browser-side tools never upload your file. For AI-assisted tools, only the pages needed for analysis are transmitted and they are not retained as document storage. Processing history records metadata such as file name, size and summary.',
      },
      {
        q: 'What happens if processing fails?',
        a: 'A failed job does not grant a result and the failure is recorded in your history. If a charge was taken for a job that produced no output, contact support with the job details.',
      },
    ],
    related: ['/tools', '/pricing', '/security', '/faq'],
    changefreq: 'monthly',
    priority: 0.8,
  },
  {
    path: '/reviews',
    page: 'reviews',
    title: 'Customer Reviews and Feedback | DociPDF',
    description:
      'Read moderated customer feedback about DociPDF document tools, and submit your own review of a tool you have used.',
    h1: 'Customer reviews',
    intro:
      'Reviews are submitted by signed-in users and published only after moderation. We do not display invented testimonials or purchased ratings.',
    sections: [
      {
        heading: 'How reviews work',
        bullets: [
          'Any signed-in user can submit a review with a rating and a written comment.',
          'Reviews appear publicly only after admin approval and with the author\u2019s consent.',
          'Admin responses are shown alongside the review when provided.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Why is my review not visible yet?',
        a: 'Reviews are moderated before publication to remove spam and abusive content. Once approved with public consent, the review appears on this page.',
      },
    ],
    related: ['/tools', '/contact', '/about'],
    changefreq: 'weekly',
    priority: 0.6,
  },
  {
    path: '/contact',
    page: 'contact',
    title: 'Contact DociPDF — Support and Custom Document Requests',
    description:
      'Contact the DociPDF team for support, custom PDF requirements, document repair requests or business enquiries.',
    h1: 'Contact DociPDF',
    intro:
      'Send a support question, a custom document requirement or a business enquiry. Requests are recorded in our system and routed to the team inbox.',
    sections: [
      {
        heading: 'What you can send us',
        bullets: [
          'Technical support for a tool or an account.',
          'A custom PDF requirement or batch document job.',
          'A document repair request for a file that will not open.',
          'Payment, refund or invoice questions.',
          'Business and partnership enquiries.',
        ],
      },
      {
        heading: 'Response times',
        body:
          'Support requests are reviewed in the order received. Include the tool name, the file type and any error message you saw so we can reproduce the problem quickly.',
      },
    ],
    faqs: [
      {
        q: 'Can I send a confidential document for review?',
        a: 'Only send a document when it is necessary to resolve your issue, and remove anything you are not comfortable sharing. Human Review requests are handled under the terms shown on that page.',
      },
    ],
    related: ['/faq', '/human-review', '/security'],
    changefreq: 'monthly',
    priority: 0.7,
    schemaType: 'ContactPage',
  },
  {
    path: '/human-review',
    page: 'human-review',
    title: 'Human Document Review Service | DociPDF',
    description:
      'Request a specialist human review for complex layouts, legal formatting or critical documents that automated tools cannot resolve.',
    h1: 'Human document review',
    intro:
      'Some documents need a person, not a parser. The Human Review service pairs automated diagnosis with a specialist review of layout, formatting and repair decisions.',
    sections: [
      {
        heading: 'When human review makes sense',
        bullets: [
          'A critical contract or filing where formatting must be exact.',
          'A damaged document that automated repair could only partially recover.',
          'A scanned archive that needs OCR accuracy checks on key pages.',
          'A layout that must match an approved template precisely.',
        ],
      },
      {
        heading: 'How the request works',
        steps: [
          'Describe the document and the outcome you need.',
          'Confirm the per-use price shown at checkout.',
          'Our team reviews the file and records findings against your order.',
          'You receive a completion summary and the reviewed output.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Is human review included in my plan?',
        a: 'No. Human Review is a per-use service and is priced separately from plans and page packs.',
      },
    ],
    related: ['/contact', '/document-rescue', '/pricing'],
    changefreq: 'monthly',
    priority: 0.7,
  },
  {
    path: '/about',
    page: 'about',
    title: 'About DociPDF — Document Repair and Privacy Tools',
    description:
      'DociPDF builds document tools that diagnose problems, repair files and protect sensitive information — with processing that stays on your device wherever possible.',
    h1: 'About DociPDF',
    intro:
      'DociPDF is a document toolkit built around a simple idea: most PDF problems are diagnosable, and most document work should not require uploading a confidential file to a stranger\u2019s server.',
    sections: [
      {
        heading: 'What we build',
        bullets: [
          'Practical PDF tools for everyday document work.',
          'Diagnostics that explain why a document is broken, not just that it is.',
          'Privacy tooling that removes data instead of hiding it.',
          'Verification tools that show whether a document changed after signing.',
        ],
      },
      {
        heading: 'How we work',
        body:
          'Tools run in the browser by default. Server-side processing is limited to features that genuinely need it, such as AI OCR and document diagnosis. We publish what we collect and what we do not.',
      },
    ],
    faqs: [],
    related: ['/how-it-works', '/security', '/contact', '/tools'],
    changefreq: 'monthly',
    priority: 0.7,
    schemaType: 'AboutPage',
  },
  {
    path: '/faq',
    page: 'faq',
    title: 'Help Centre and Frequently Asked Questions | DociPDF',
    description:
      'Answers about DociPDF tools, credits, file limits, redaction, repairs, accounts and payments.',
    h1: 'Help centre',
    intro:
      'Answers to the questions we receive most often about tools, credits, file limits, privacy and payments.',
    sections: [
      {
        heading: 'Credits and plans',
        bullets: [
          'New accounts start with five free processing credits.',
          'Pay-as-you-go purchases add pages that stay in your balance until used.',
          'Plans grant a credit pool valid for 30 or 365 days, and never renew automatically.',
        ],
      },
      {
        heading: 'Files and limits',
        bullets: [
          'Free accounts can process files up to 50 MB; paid plans raise the limit to 100 MB.',
          'Most tools accept PDF; conversion tools also accept DOCX, XLSX, JPG, PNG, TXT and HTML.',
          'Encrypted PDFs cannot be processed until the encryption tools ship.',
        ],
      },
      {
        heading: 'Accounts and data',
        bullets: [
          'Sign in with Google to keep credits, history and purchases attached to your account.',
          'Processing history stores file names, sizes and summaries — not the documents themselves.',
          'You can request account and data deletion through the contact page.',
        ],
      },
    ],
    faqs: [
      {
        q: 'How do I get more credits?',
        a: 'Open the pricing page and buy a page pack or a plan. Purchases are one-time manual payments and are credited to your account immediately after confirmation.',
      },
      {
        q: 'Why did a tool refuse my file?',
        a: 'The most common reasons are an unsupported file type, a file above the size limit, or a PDF that is encrypted or badly damaged. The error message names the reason.',
      },
      {
        q: 'How do I delete my account?',
        a: 'Send a deletion request from the contact page using the email address on the account, and the team will process it.',
      },
    ],
    related: ['/how-it-works', '/pricing', '/contact', '/security'],
    changefreq: 'monthly',
    priority: 0.75,
  },
  {
    path: '/security',
    page: 'security',
    title: 'Security and Data Handling | DociPDF',
    description:
      'How DociPDF handles documents, accounts and payments: browser-side processing, HTTPS, access control, and what is and is not stored.',
    h1: 'Security and data handling',
    intro:
      'This page describes how DociPDF processes and protects documents, accounts and payment information, and what you should expect when you upload a file.',
    sections: [
      {
        heading: 'Transport and access',
        bullets: [
          'All traffic is served over HTTPS with HSTS enabled.',
          'Administrative routes require a verified account with an administrator role.',
          'Database access is enforced by server-side security rules, not only by the interface.',
        ],
      },
      {
        heading: 'Document handling',
        bullets: [
          'Browser-side tools process files locally; nothing is uploaded.',
          'AI-assisted tools transmit only the pages required for analysis.',
          'Documents are not published, indexed or shared between accounts.',
          'Processing history stores metadata, not document contents.',
        ],
      },
      {
        heading: 'Payments',
        bullets: [
          'Card and payment credentials are never stored by DociPDF.',
          'Prices are recalculated on the server before any charge is confirmed.',
          'Every payment record carries a server-side verification signature.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Do you train AI models on my documents?',
        a: 'No. Documents are not used for model training without explicit informed consent.',
      },
    ],
    related: ['/privacy', '/how-it-works', '/contact'],
    changefreq: 'monthly',
    priority: 0.6,
  },
  {
    path: '/privacy',
    page: 'privacy',
    title: 'Privacy Policy | DociPDF',
    description:
      'What DociPDF collects, how documents and account data are handled, and the choices available to you.',
    h1: 'Privacy policy',
    intro:
      'This policy explains what DociPDF collects when you use the site, why it is collected and how long it is kept.',
    sections: [
      {
        heading: 'Information we collect',
        bullets: [
          'Account details from Google sign-in: name, email address and account identifier.',
          'Processing metadata: tool used, file name, file size, page count and result summary.',
          'Purchase records: item purchased, amount, currency and status.',
          'Aggregate analytics about site usage.',
        ],
      },
      {
        heading: 'Information we do not collect',
        bullets: [
          'Document contents from browser-side tools.',
          'Card numbers or payment credentials.',
          'Passwords — authentication is handled by Google.',
        ],
      },
      {
        heading: 'Your choices',
        body:
          'You can request access to, correction of, or deletion of your account data through the contact page. Analytics cookies can be blocked in your browser without losing access to the tools.',
      },
    ],
    faqs: [],
    related: ['/terms', '/security', '/contact'],
    changefreq: 'yearly' as 'monthly',
    priority: 0.4,
  },
  {
    path: '/terms',
    page: 'terms',
    title: 'Terms and Conditions | DociPDF',
    description: 'The terms that govern use of the DociPDF platform and document tools.',
    h1: 'Terms and conditions',
    intro: 'These terms govern your use of DociPDF, including the tools, plans and services offered on this site.',
    sections: [
      {
        heading: 'Using the service',
        bullets: [
          'You must have the right to process any document you upload.',
          'You may not use DociPDF to process unlawful content.',
          'Automated abuse of the API or processing limits may result in suspension.',
        ],
      },
      {
        heading: 'Credits and payments',
        bullets: [
          'Credits and page balances are non-transferable.',
          'Purchases are one-time and do not renew automatically.',
          'Refunds follow the refund policy.',
        ],
      },
      {
        heading: 'Availability and liability',
        body:
          'Tools are provided as-is. Always keep an original copy of any document before processing it. DociPDF is not liable for data loss caused by processing a file without a backup.',
      },
    ],
    faqs: [],
    related: ['/privacy', '/refunds', '/contact'],
    changefreq: 'yearly' as 'monthly',
    priority: 0.4,
  },
  {
    path: '/refunds',
    page: 'refunds',
    title: 'Refund Policy | DociPDF',
    description: 'When DociPDF refunds a purchase, how to request one, and how long it takes.',
    h1: 'Refund policy',
    intro: 'This policy explains when a DociPDF purchase can be refunded and how to request it.',
    sections: [
      {
        heading: 'When a refund applies',
        bullets: [
          'A payment was taken but no credits or plan were granted.',
          'A paid processing job failed to produce any output.',
          'A duplicate charge occurred for the same purchase.',
        ],
      },
      {
        heading: 'When a refund does not apply',
        bullets: [
          'Credits that were already consumed by successful processing.',
          'A purchase where the output was produced but did not match an expectation the tool never claimed.',
        ],
      },
      {
        heading: 'How to request a refund',
        body:
          'Send the payment reference and the account email through the contact page. Approved refunds are returned to the original payment method.',
      },
    ],
    faqs: [],
    related: ['/pricing', '/terms', '/contact'],
    changefreq: 'yearly' as 'monthly',
    priority: 0.4,
  },
  {
    path: '/blog',
    page: 'blog',
    title: 'DociPDF Journal — PDF Guides, Tutorials and Blog',
    description:
      'Practical guides on PDF repair, redaction, OCR, document quality and privacy from the DociPDF team.',
    h1: 'DociPDF Journal',
    intro:
      'Practical guides on PDF reliability, redaction safety and clean document engineering — written from the problems our tools are built to solve.',
    sections: [
      {
        heading: 'What we publish',
        bullets: [
          'How-to guides for specific document problems.',
          'Explanations of PDF structure, fonts and layout failures.',
          'Privacy and redaction guidance.',
          'OCR accuracy and scanning workflows.',
        ],
      },
    ],
    faqs: [],
    related: ['/tools', '/document-dna', '/privacy-radar'],
    changefreq: 'daily',
    priority: 0.8,
  },
];

/* ------------------------------------------------------------------ */
/* Tool landing pages                                                  */
/* ------------------------------------------------------------------ */

interface ToolCopy {
  /** One-line purpose used in the intro paragraph. */
  purpose?: string;
  searchDescription?: string;
  steps?: string[];
  formatsIn?: string;
  formatsOut?: string;
  benefits?: string[];
  faqs?: SeoFaq[];
  /** Extra explanatory section. */
  extra?: SeoSection;
  priority?: number;
}

const CATEGORY_FORMATS: Record<ToolCategory, { in: string; out: string }> = {
  'Organise PDF': { in: 'PDF', out: 'PDF' },
  'Convert PDF': { in: 'PDF, DOCX, XLSX, JPG, PNG, TXT or HTML (depending on the tool)', out: 'PDF, DOCX, XLSX, images or plain text' },
  'Compress PDF': { in: 'PDF', out: 'PDF' },
  'Edit PDF': { in: 'PDF', out: 'PDF' },
  'PDF Security': { in: 'PDF', out: 'PDF' },
  'OCR and Text Extraction': { in: 'PDF, JPG or PNG', out: 'PDF with a text layer, DOCX or plain text' },
  'PDF Quality and Comparison': { in: 'PDF', out: 'On-screen report, PDF report or JSON summary' },
  'Additional PDF Utilities': { in: 'PDF', out: 'PDF, images, text or an on-screen report' },
};

const TOOL_COPY: Record<string, ToolCopy> = {
  'merge-pdf': {
    searchDescription: 'Combine multiple PDF documents into one file online. Arrange them in order and merge in your browser with DociPDF. See the credit cost before you run it.',
    purpose: 'combine several PDF files into one document in the exact order you choose',
    steps: [
      'Drop two or more PDF files into the upload area.',
      'Drag the file cards to set the merge order.',
      'Run Merge PDF — the files are combined in your browser.',
      'Download the merged document.',
    ],
    benefits: [
      'Files are merged locally, so nothing is uploaded.',
      'No page limit beyond the per-file size limit.',
      'Original page quality is preserved — pages are copied, not re-rendered.',
    ],
    faqs: [
      { q: 'How many PDFs can I merge at once?', a: 'You can merge as many files as your device memory allows, provided each file is within the size limit. Each file counts toward the same processing job.' },
      { q: 'Does merging reduce quality?', a: 'No. Pages are copied from the source documents into the new file, so text and images keep their original quality.' },
      { q: 'Can I change the page order?', a: 'Yes — reorder the file cards before running the merge. To interleave pages from different files, merge first and then use Reorder PDF pages.' },
    ],
    priority: 0.9,
  },
  'split-pdf': {
    searchDescription: 'Split a PDF by page range or separate it into individual pages. Download the resulting PDFs in a ZIP file with DociPDF.',
    purpose: 'split one PDF into several documents by page range or one file per page',
    steps: [
      'Upload the PDF you want to split.',
      'Enter page ranges such as 1-3, 4-8, 9.',
      'Run Split PDF to generate the parts.',
      'Download the ZIP containing every split file.',
    ],
    faqs: [
      { q: 'What range format is supported?', a: 'Comma-separated ranges and single pages, for example 1-3, 5, 8-10. Ranges are validated against the real page count before processing.' },
      { q: 'Can I extract one page only?', a: 'Yes. Enter that single page number, or use Extract PDF pages which gives you a visual page picker.' },
    ],
    priority: 0.9,
  },
  'compress-pdf': {
    searchDescription: 'Reduce PDF file size for email or upload. Try DociPDF compression in your browser and compare the original and output sizes before downloading.',
    purpose: 'reduce PDF file size while keeping text sharp and images usable',
    steps: [
      'Upload the PDF.',
      'Choose a compression preset — balanced, strong or custom.',
      'Run compression and compare the before and after size.',
      'Download the smaller file.',
    ],
    benefits: [
      'Compression runs in your browser.',
      'The original file is never modified.',
      'You see the size reduction before downloading.',
    ],
    faqs: [
      { q: 'How much smaller will my PDF get?', a: 'It depends on the content. Image-heavy scans typically shrink the most; text-only PDFs that are already optimised may shrink very little.' },
      { q: 'Will text become blurry?', a: 'No. Text stays as text. Compression targets image data and redundant structure, not character rendering.' },
    ],
    priority: 0.9,
  },
  'pdf-to-word': {
    searchDescription: 'Convert PDF to editable Word (.docx) online. Extract text in your browser with DociPDF. For scanned documents, apply OCR before converting.',
    purpose: 'turn a PDF into an editable Word .docx document',
    steps: [
      'Upload the PDF.',
      'Run PDF to Word — text and structure are extracted in your browser.',
      'Download the generated .docx file.',
      'Open it in Word, Google Docs or LibreOffice and edit.',
    ],
    faqs: [
      { q: 'Will the Word file look exactly like the PDF?', a: 'Text, headings and reading order are preserved. Complex multi-column layouts, floating graphics and exact font placement may need manual adjustment in Word — no converter can guarantee pixel-identical reflow.' },
      { q: 'Does this work on scanned PDFs?', a: 'A scanned PDF has no text layer to extract. Run OCR on it first (OCR scanned PDF or Searchable PDF), then convert.' },
      { q: 'Is my document uploaded?', a: 'No. Text extraction for PDF to Word happens locally in your browser.' },
    ],
    priority: 0.95,
  },
  'word-to-pdf': {
    searchDescription: 'Convert Word (.docx) to PDF online for sharing or printing. Open the converter with DociPDF and see the credit cost before you process the file.',
    purpose: 'convert a Word .docx document into a clean, portable PDF',
    steps: [
      'Upload the .docx file.',
      'Run Word to PDF to render the content.',
      'Download the PDF.',
    ],
    faqs: [
      { q: 'Which Word formats are supported?', a: 'Modern .docx files. Legacy .doc files should be saved as .docx first.' },
      { q: 'Are images and tables kept?', a: 'Paragraph text, headings, lists and embedded images are carried into the PDF. Very complex layouts may need light adjustment.' },
    ],
    priority: 0.9,
  },
  'pdf-to-excel': {
    searchDescription: 'Extract tables from a text-based PDF into Excel (.xlsx). Convert in your browser with DociPDF and check the extracted rows in your spreadsheet.',
    purpose: 'extract tabular data from a PDF into an .xlsx spreadsheet',
    steps: [
      'Upload the PDF containing tables.',
      'Run PDF to Excel.',
      'Download the .xlsx workbook and check the extracted rows.',
    ],
    faqs: [
      { q: 'How accurate is table extraction?', a: 'Extraction works best on PDFs with ruled tables and a real text layer. Scanned tables need OCR first, and merged cells may need cleanup in Excel.' },
    ],
    priority: 0.85,
  },
  'excel-to-pdf': {
    purpose: 'convert an .xlsx workbook into a PDF document',
    steps: ['Upload the .xlsx file.', 'Run Excel to PDF.', 'Download the PDF.'],
    priority: 0.8,
  },
  'pdf-to-jpg': {
    searchDescription: 'Convert PDF pages into JPG images online and download them together in a ZIP file. DociPDF processes the conversion in your browser.',
    purpose: 'render PDF pages as high-quality JPG images',
    steps: [
      'Upload the PDF.',
      'Run PDF to JPG.',
      'Download the ZIP containing one image per page.',
    ],
    faqs: [
      { q: 'What resolution are the images?', a: 'Pages are rendered at a scale suitable for screen use and light printing. Increase the render scale if you need larger images.' },
    ],
    priority: 0.85,
  },
  'jpg-to-pdf': {
    searchDescription: 'Turn one or more JPG images into a PDF. Arrange them in order, then download a combined document with DociPDF.',
    purpose: 'combine JPG images into a single PDF',
    steps: [
      'Upload one or more JPG files.',
      'Reorder the images if needed.',
      'Run JPG to PDF and download the result.',
    ],
    faqs: [
      { q: 'Does image quality drop?', a: 'Images are embedded at their original resolution; only the container changes to PDF.' },
    ],
    priority: 0.85,
  },
  'add-text': {
    purpose: 'add text to a PDF at a chosen position, size and colour',
    steps: [
      'Upload the PDF.',
      'Pick the page and position, then type the text.',
      'Run the edit and download the updated PDF.',
    ],
    priority: 0.85,
  },
  'redact-pdf': {
    purpose: 'permanently remove sensitive text from a PDF instead of covering it',
    steps: [
      'Upload the PDF.',
      'Run detection, or select the values to remove.',
      'Apply redaction to rebuild the page without that text.',
      'Download the redacted file.',
    ],
    faqs: [
      { q: 'Is this different from drawing a black box?', a: 'Yes. A black box leaves the text in the file and it can still be copied. Redaction here removes the characters from the exported document.' },
    ],
    priority: 0.85,
  },
  'ocr-scanned-pdf': {
    purpose: 'add a real text layer to a scanned PDF so it becomes searchable and copyable',
    steps: [
      'Upload the scanned PDF.',
      'Choose the document language (or auto-detect).',
      'Run OCR — pages are recognised by our AI OCR service.',
      'Download the searchable PDF and review uncertain segments.',
    ],
    benefits: [
      'Uncertain segments are reported instead of silently guessed.',
      'The original page image is preserved under the new text layer.',
    ],
    faqs: [
      { q: 'Which languages are supported?', a: 'Auto-detect plus English, Spanish, French, German, Hindi/Devanagari, Arabic, Japanese and Chinese are available in the language selector.' },
      { q: 'Is OCR processed on a server?', a: 'Yes. OCR is an AI-assisted feature, so the pages being recognised are sent to our backend for processing. They are not used for model training.' },
    ],
    priority: 0.9,
  },
  'searchable-pdf': {
    purpose: 'create a searchable copy of a scanned PDF with a verified text layer',
    priority: 0.85,
  },
  'compare-pdfs': {
    purpose: 'compare two PDF revisions and list what changed page by page',
    steps: [
      'Upload the original PDF and the revised PDF.',
      'Run the comparison.',
      'Review the per-page difference report and the overall visual difference percentage.',
    ],
    faqs: [
      { q: 'What does the difference percentage mean?', a: 'It is the measured visual difference between matching pages. It helps you prioritise which pages need a human look.' },
    ],
    priority: 0.8,
  },
  'remove-metadata': {
    purpose: 'strip author, producer, creation and modification metadata from a PDF before sharing it',
    steps: ['Upload the PDF.', 'Run Remove metadata.', 'Download the cleaned file.'],
    faqs: [
      { q: 'What exactly is removed?', a: 'Document information dictionary entries such as author, title, subject, keywords, creator, producer and the XMP metadata stream. Page content is untouched.' },
    ],
    priority: 0.8,
  },
  'page-counter': {
    purpose: 'count pages instantly and see the page size and orientation breakdown',
    priority: 0.7,
  },
  'remove-blank-pages': {
    purpose: 'detect and delete empty pages that waste paper and confuse readers',
    priority: 0.75,
  },
  'rotate-pages': {
    purpose: 'fix sideways or upside-down pages with a 90, 180 or 270 degree rotation',
    priority: 0.75,
  },
  'protect-pdf': {},
};

/**
 * Preferred public slugs where the internal tool id is not the best search
 * phrase. Every other tool is published at `/<tool.id>`.
 */
const TOOL_SLUG_OVERRIDES: Record<string, string> = {
  'add-text': 'edit-pdf',
  'rotate-pages': 'rotate-pdf',
  'ocr-scanned-pdf': 'ocr-pdf',
  'add-watermarks': 'watermark-pdf',
  'add-digital-signatures': 'sign-pdf',
  'text-to-pdf': 'text-to-pdf',
};

export function slugForTool(toolId: string): string {
  return TOOL_SLUG_OVERRIDES[toolId] || toolId;
}

function titleCaseToolName(tool: ToolDefinition): string {
  return tool.name;
}

function buildToolPage(tool: ToolDefinition): SeoPage | null {
  // Never publish a landing page for a tool the product cannot actually run.
  if (!tool.supported) return null;

  const copy = TOOL_COPY[tool.id] || {};
  const formats = CATEGORY_FORMATS[tool.category];
  const purpose = copy.purpose || tool.description.replace(/\.$/, '').toLowerCase();
  const path = `/${slugForTool(tool.id)}`;
  const advancedAccess = isAnnualOnlyTool(tool.id);

  const steps =
    copy.steps ||
    [
      `Open ${tool.name} and upload your file.`,
      'Review the detected file details and the credit cost shown before processing.',
      `Run ${tool.name} and wait for the result panel.`,
      'Download the output file. Your original file is never modified.',
    ];

  const faqs: SeoFaq[] = [
    ...(copy.faqs || []),
    {
      q: `How much does ${tool.name} cost?`,
      a: advancedAccess
        ? 'This tool is part of an advanced tool group. Check Pricing for plan access and see the processing credit cost before starting.'
        : 'The tool shows its processing cost before you start. Use an eligible credit balance or available purchased pages, depending on your access.',
    },
    {
      q: `What file size does ${tool.name} accept?`,
      a: 'The upload area shows the file-size limit for your plan. Split or compress larger files first.',
    },
  ];

  const sections: SeoSection[] = [
    {
      heading: `What ${tool.name} does`,
      body: `${titleCaseToolName(tool)} lets you ${purpose}. ${tool.description}`,
    },
    {
      heading: `How to ${tool.name.toLowerCase()} online`,
      steps,
    },
    {
      heading: 'Supported formats and limits',
      bullets: [
        `Input: ${copy.formatsIn || formats.in}.`,
        `Output: ${copy.formatsOut || formats.out}.`,
        'The upload area displays your file-size limit.',
        'Encrypted PDFs must be decrypted before processing.',
      ],
    },
    {
      heading: 'Privacy and security',
      body:
        tool.category === 'OCR and Text Extraction'
          ? 'OCR is an AI-assisted feature, so the pages being recognised are sent to our backend over HTTPS for processing. Documents are not used for model training and are not published or shared between accounts.'
          : 'This tool runs locally in your browser using WebAssembly and JavaScript. Your file is not uploaded to a server, so the document stays on your device. Keep a copy of the original before processing.',
    },
  ];

  if (copy.benefits?.length) {
    sections.push({ heading: `Why use DociPDF for ${tool.name.toLowerCase()}`, bullets: copy.benefits });
  }
  if (copy.extra) sections.push(copy.extra);

  const sameCategory = TOOLS_CATALOG.filter(
    (t) => t.supported && t.category === tool.category && t.id !== tool.id
  )
    .slice(0, 4)
    .map((t) => `/${slugForTool(t.id)}`);

  return {
    path,
    page: 'tool-workspace',
    toolId: tool.id,
    title: `${tool.name} Online | ${SITE_NAME}`,
    description: copy.searchDescription ?? truncate(
      `${capitalise(purpose)} with DociPDF. ${tool.description} No installation required, and processing runs ${
        tool.category === 'OCR and Text Extraction' ? 'on our secure OCR service' : 'in your browser'
      }.`,
      158
    ),
    h1: `${tool.name} online`,
    intro: `${capitalise(purpose)}. ${tool.description}`,
    sections,
    faqs,
    related: [...sameCategory, '/pricing'],
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'All PDF tools', path: '/tools' },
      { name: tool.name, path },
    ],
    changefreq: 'monthly',
    priority: copy.priority ?? 0.7,
    indexable: true,
    schemaType: 'WebApplication',
  };
}

function capitalise(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 60 ? cut.slice(0, lastSpace) : cut).replace(/[,;:.\s]+$/, '')}…`;
}

/* ------------------------------------------------------------------ */
/* Registry                                                            */
/* ------------------------------------------------------------------ */

const normalisePath = (path: string): string => {
  if (!path || path === '/') return '/';
  const trimmed = path.split('?')[0].split('#')[0].replace(/\/+$/, '');
  return trimmed.startsWith('/') ? trimmed || '/' : `/${trimmed}`;
};

const STATIC_SEO_PAGES: SeoPage[] = staticPages.map((seed) => ({
  ...seed,
  breadcrumb:
    seed.path === '/'
      ? [{ name: 'Home', path: '/' }]
      : [
          { name: 'Home', path: '/' },
          { name: seed.breadcrumbLabel || seed.h1.replace(/\s*[:—-].*$/, ''), path: seed.path },
        ],
  indexable: true,
  schemaType: seed.schemaType || 'WebPage',
}));

const TOOL_SEO_PAGES: SeoPage[] = TOOLS_CATALOG.map(buildToolPage).filter(
  (p): p is SeoPage => Boolean(p)
);

export const SEO_PAGES: SeoPage[] = [...STATIC_SEO_PAGES, ...TOOL_SEO_PAGES];

const SEO_BY_PATH = new Map<string, SeoPage>();
for (const page of SEO_PAGES) {
  SEO_BY_PATH.set(normalisePath(page.path), page);
}

const SEO_BY_TOOL_ID = new Map<string, SeoPage>();
for (const page of TOOL_SEO_PAGES) {
  if (page.toolId) SEO_BY_TOOL_ID.set(page.toolId, page);
}

const SEO_BY_ROUTE = new Map<string, SeoPage>();
for (const page of STATIC_SEO_PAGES) {
  SEO_BY_ROUTE.set(page.page, page);
}

export function getSeoPage(path: string): SeoPage | null {
  return SEO_BY_PATH.get(normalisePath(path)) || null;
}

export function getSeoPageForTool(toolId: string): SeoPage | null {
  return SEO_BY_TOOL_ID.get(toolId) || null;
}

export function getSeoPageForRoute(page: PageRoute): SeoPage | null {
  return SEO_BY_ROUTE.get(page) || null;
}

export function canonicalUrl(path: string): string {
  const clean = normalisePath(path);
  return clean === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${clean}`;
}

/** Path a client route maps to. Unknown routes fall back to '/'. */
export function pathForRoute(page: PageRoute, toolId?: string): string {
  if (page === 'tool-workspace') {
    return toolId ? `/${slugForTool(toolId)}` : '/tools';
  }
  if (page === 'admin' || page === 'admin-requests') return '/admin';
  if (page === 'history') return '/dashboard';
  if (page === 'login' || page === 'register') return `/${page}`;
  const found = SEO_BY_ROUTE.get(page);
  return found ? found.path : '/';
}

/* ------------------------------------------------------------------ */
/* Legacy <-> canonical slug redirects                                  */
/* ------------------------------------------------------------------ */

/**
 * Legacy tool ids that were published under an older slug and must permanently
 * redirect to the canonical one. Every key here MUST also have an entry in
 * TOOL_SLUG_OVERRIDES — otherwise the tool's own page lives at the legacy path
 * and the redirect would make it unreachable (and put a 301 in the sitemap).
 * `from` entries have no leading slash here; the server adds both `/:from`.
 */
const LEGACY_TOOL_SLUGS: Record<string, string> = {
  'rotate-pages': 'rotate-pdf',
  'ocr-scanned-pdf': 'ocr-pdf',
  'add-watermarks': 'watermark-pdf',
  'add-digital-signatures': 'sign-pdf',
};

/**
 * Guard against the two maps disagreeing. A tool whose own published slug is
 * also listed as a legacy redirect can never be reached, and its sitemap URL
 * would 301 away. Fail loudly instead of shipping an unreachable tool page.
 */
for (const [legacySlug, canonicalSlug] of Object.entries(LEGACY_TOOL_SLUGS)) {
  const owner = TOOLS_CATALOG.find((t) => t.supported && slugForTool(t.id) === legacySlug);
  if (owner) {
    throw new Error(
      `SEO route conflict: tool "${owner.id}" is published at /${legacySlug} but /${legacySlug} is also a legacy redirect to /${canonicalSlug}.`
    );
  }
}

/** Reverse lookup: canonical tool slug -> tool id. */
const TOOL_ID_BY_SLUG = new Map<string, string>();
for (const tool of TOOLS_CATALOG) {
  if (tool.supported) TOOL_ID_BY_SLUG.set(slugForTool(tool.id), tool.id);
  else TOOL_ID_BY_SLUG.set(tool.id, tool.id);
}

/**
 * Server-side lookup from a canonical tool slug back to its catalog id.
 * Returns null for non-tool paths and for unsupported tools.
 */
export function toolIdForSlug(slug: string): string | null {
  return TOOL_ID_BY_SLUG.get(slug) || null;
}

export function legacyPathRedirect(pathname: string, search: string): string | null {
  // Legacy query-string forms such as /?page=pricing and /?page=tool-workspace&tool=merge-pdf
  const fromQuery = legacyRedirect(search);
  if (fromQuery) return fromQuery;

  const clean = normalisePath(pathname);
  // Trailing slash on a known non-root path -> canonical without the slash.
  if (pathname.length > 1 && pathname.endsWith('/')) {
    const stripped = pathname.replace(/\/+$/, '');
    if (stripped && SEO_BY_PATH.has(stripped)) return stripped;
    const legacy = LEGACY_TOOL_SLUGS[stripped.replace(/^\//, '')];
    if (legacy) return `/${legacy}`;
    return stripped || '/';
  }

  const legacy = LEGACY_TOOL_SLUGS[clean.replace(/^\//, '')];
  if (legacy) return `/${legacy}`;

  return null;
}

/** True when `search` contains tracking parameters that should not create a duplicate URL. */
export function hasOnlyTrackingParams(search: string): boolean {
  if (!search || search === '?') return false;
  const params = new URLSearchParams(search);
  const keys = Array.from(params.keys());
  if (!keys.length) return false;
  return keys.every((k) => /^(utm_[a-z]+|fbclid|gclid|ref|source)$/i.test(k));
}

export interface RouteResolution {
  page: PageRoute;
  toolId?: string;
  seo: SeoPage | null;
  /** True when the path is a real, indexable public page. */
  known: boolean;
}

/** Resolve a URL pathname to a client route (used by the client router). */
export function resolvePath(pathname: string): RouteResolution {
  const clean = normalisePath(pathname);
  const seo = SEO_BY_PATH.get(clean);
  if (seo) {
    return { page: seo.page, toolId: seo.toolId, seo, known: true };
  }
  if (clean === '/admin') return { page: 'admin', seo: null, known: true };
  if (clean === '/dashboard') return { page: 'dashboard', seo: null, known: true };
  if (clean === '/login') return { page: 'login', seo: null, known: true };
  if (clean === '/register') return { page: 'register', seo: null, known: true };
  if (clean.startsWith('/blog/')) {
    const slug = decodeURIComponent(clean.slice('/blog/'.length));
    return { page: 'blog-post', toolId: slug, seo: null, known: true };
  }
  return { page: 'not-found', seo: null, known: false };
}

/**
 * Legacy query-string URLs still in bookmarks and external links.
 * Returns the permanent destination path, or null when nothing needs to change.
 */
export function legacyRedirect(search: string): string | null {
  const params = new URLSearchParams(search);
  const page = params.get('page');
  const tool = params.get('tool');
  if (!page && !tool) return null;

  if (page === 'tool-workspace' || (!page && tool)) {
    // Legacy tool URLs land on the tool's canonical SEO slug.
    const toolDef = tool ? TOOLS_CATALOG.find((t) => t.id === tool) : null;
    if (toolDef && toolDef.supported) return `/${slugForTool(toolDef.id)}`;
    return '/tools';
  }
  if (!page) return null;
  if (page === 'home') return '/';
  if (page === 'admin' || page === 'admin-requests') return '/admin';
  if (page === 'history') return '/dashboard';
  if (page === 'tool-workspace') return '/tools';
  const found = SEO_BY_ROUTE.get(page as PageRoute);
  return found ? found.path : null;
}

/** Sitemap entries for static public pages (blog posts are appended at runtime). */
export function staticSitemapEntries(): SeoPage[] {
  return SEO_PAGES.filter((p) => p.indexable);
}

export const PRIVATE_PATH_PREFIXES = [
  '/api/',
  '/auth/',
  '/dashboard',
  '/admin',
  '/login',
  '/register',
  '/history',
];
