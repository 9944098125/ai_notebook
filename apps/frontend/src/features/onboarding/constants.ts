export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  highlight: string;
  ctaLabel?: string;
  ctaHref?: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to Souvenir',
    description:
      'Your calm, structured digital notebook for studying, organizing knowledge, and thinking clearly across devices.',
    highlight:
      'You can complete this quick tour now, skip it anytime, or close it and pick up where you left off.',
  },
  {
    id: 'core-purpose',
    title: 'Topics and Notebooks work together',
    description:
      'Topics group related subjects, courses, or projects. Notebooks live inside Topics—or independently—for flexible note taking.',
    highlight:
      'Every note stays organized so you can review progress cleanly as your workspace grows.',
  },
  {
    id: 'first-topic',
    title: 'Start with your first Topic',
    description:
      'When Topic creation launches in the next phase, you will be able to organize subjects like Biology, System Design, or Reading Notes.',
    highlight: 'Visit the Topics destination anytime to preview where your subjects will live.',
    ctaLabel: 'Preview Topics',
    ctaHref: '/topics',
  },
  {
    id: 'notebooks',
    title: 'Organize notes inside Notebooks',
    description:
      'Notebooks will hold rich text, paper-inspired layouts, and structured learning materials—with independent notebooks for quick standalone drafts.',
    highlight:
      'Your default page background, size, and editor theme are already configurable under Settings → Editor.',
  },
  {
    id: 'ai-preview',
    title: 'AI study assistant (coming soon)',
    description:
      'Later phases will add an optional AI assistant directly beside your notes to help summarize, clarify concepts, and reinforce learning.',
    highlight:
      'No AI requests are enabled yet—this tour simply introduces where those workflows will fit.',
  },
  {
    id: 'finish',
    title: 'You are ready to explore',
    description:
      'Your dashboard can be customized at any time by reordering or hiding sections, and your appearance and regional settings are saved across devices.',
    highlight: 'Click Finish to enter your Souvenir dashboard.',
  },
];

export const ONBOARDING_LAST_STEP_INDEX = ONBOARDING_STEPS.length - 1;
