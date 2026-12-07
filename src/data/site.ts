// ─────────────────────────────────────────────────────────────
// All company details live here. Edit this file to update the
// whole website (contact info, services, social links, etc.).
// ─────────────────────────────────────────────────────────────

export const site = {
  name: 'CUITA Tech Solutions',
  legalName: 'CUITA TECH SOLUTIONS',
  // Your domain (used for sitemap & SEO)
  url: 'https://www.cuitatech.com',
  tagline: 'Software that moves your business forward',
  description:
    'CUITA Tech Solutions builds custom software, websites and web applications, and keeps them running in the cloud — for businesses of every size.',

  email: 'connect@cuitatech.com',
  phone: '+91 91102 58028',
  // WhatsApp number in international format, digits only (no +, spaces)
  whatsapp: '919110258028',
  address: '#154, Teeru Beedi, Huralihal, Kudligi Taluk, Vijayanagara District, Karnataka – 583126',
  // Structured address (for Google / search engines)
  addressParts: {
    streetAddress: '#154, Teeru Beedi, Huralihal, Kudligi Taluk',
    addressLocality: 'Vijayanagara District',
    addressRegion: 'Karnataka',
    postalCode: '583126',
    addressCountry: 'IN',
  },
  udyam: 'UDYAM-KR-31-0033699',
  hours: 'Mon – Sat, 9:30 AM – 6:30 PM',

  // Optional: Google Maps embed URL (leave empty to hide the map)
  mapEmbed: '',

  // Web3Forms access key — get one free at https://web3forms.com
  web3formsKey: '7007fa89-acc1-41e4-998f-7abe3c5a8c65',

  // Leave a link empty ('') to hide that icon
  social: {
    linkedin: '',
    instagram: '',
    facebook: '',
    x: '',
    youtube: '',
  },
};

export const nav = [
  { label: 'Home', href: '/' },
  { label: 'Services', href: '/services' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
];

export type Service = {
  id: string;
  title: string;
  short: string;
  description: string;
  points: string[];
  icon: string; // key into the icon set in components/Icon.astro
};

export const services: Service[] = [
  {
    id: 'custom-software',
    title: 'Custom Software Development',
    short: 'Software built around the way your business actually works.',
    description:
      'Off-the-shelf tools rarely fit perfectly. We design and build software tailored to your processes — from internal tools and automation to complete management systems.',
    points: [
      'Business process automation',
      'Management & ERP-style systems',
      'Billing, inventory and CRM solutions',
      'Integrations with your existing tools',
    ],
    icon: 'code',
  },
  {
    id: 'websites',
    title: 'Website Design & Development',
    short: 'Fast, modern websites that win trust and bring enquiries.',
    description:
      'Your website is often the first impression customers get. We create clean, responsive, search-friendly websites that look great on every screen and load in an instant.',
    points: [
      'Company & business websites',
      'Landing pages for campaigns',
      'Responsive design for every screen',
      'SEO-ready structure and speed',
    ],
    icon: 'globe',
  },
  {
    id: 'web-apps',
    title: 'Web Applications & Portals',
    short: 'Secure online portals for your customers, staff and partners.',
    description:
      'We build web applications with logins, dashboards, reports and role-based access — so the right people see the right information from anywhere.',
    points: [
      'Customer & staff portals',
      'Dashboards and reporting',
      'Role-based access & security',
      'Online forms, payments and notifications',
    ],
    icon: 'layout',
  },
  {
    id: 'cloud',
    title: 'Cloud Hosting & Deployment',
    short: 'Reliable, secure hosting set up and managed for you.',
    description:
      'We deploy your applications on trusted cloud platforms, configure domains and SSL, set up backups and monitoring, and tune performance so everything stays fast and online.',
    points: [
      'Cloud server setup & configuration',
      'Domain, SSL and email setup',
      'Automated backups',
      'Performance tuning & scaling',
    ],
    icon: 'cloud',
  },
  {
    id: 'support',
    title: 'Maintenance & Support',
    short: 'Ongoing care so your software keeps working as you grow.',
    description:
      'Launch is just the beginning. We fix issues quickly, apply security updates, and keep adding the features your business needs as it evolves.',
    points: [
      'Bug fixes and security updates',
      'New features and improvements',
      'Uptime monitoring',
      'Responsive, friendly support',
    ],
    icon: 'tool',
  },
  {
    id: 'consulting',
    title: 'IT Consulting',
    short: 'Clear, honest advice on the right technology for you.',
    description:
      'Not sure where to start? We help you plan your digital projects, choose the right tools, estimate costs and avoid expensive mistakes.',
    points: [
      'Technology planning & roadmaps',
      'Project scoping and estimates',
      'Digital transformation guidance',
      'Review of existing systems',
    ],
    icon: 'bulb',
  },
];

export const whyUs = [
  {
    title: 'Quality First',
    text: 'Clean, well-tested code and thoughtful design that lasts.',
    icon: 'shield',
  },
  {
    title: 'On-Time Delivery',
    text: 'Clear milestones and regular updates — no surprises.',
    icon: 'clock',
  },
  {
    title: 'Transparent Pricing',
    text: 'Clear pricing up front, with no hidden costs.',
    icon: 'tag',
  },
  {
    title: 'Ongoing Support',
    text: 'We stay with you long after launch.',
    icon: 'heart',
  },
];

export const process = [
  { step: 'Discover', text: 'We listen to your goals, users and challenges.' },
  { step: 'Design', text: 'We plan the solution and design how it looks and works.' },
  { step: 'Build', text: 'We develop in stages and show you progress regularly.' },
  { step: 'Launch', text: 'We test thoroughly and go live smoothly.' },
  { step: 'Support', text: 'We maintain, improve and grow it with you.' },
];

export const industries = [
  'Education',
  'Healthcare',
  'Retail & E-commerce',
  'Small Businesses',
  'Startups',
  'Professional Services',
];
