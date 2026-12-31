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
      'Create Topics to organize subjects like Biology, System Design, or Reading Notes, and track progress over time.',
    highlight: 'Open Topics anytime to create, customize, and organize your subjects.',
    ctaLabel: 'Open Topics',
    ctaHref: '/topics',
  },
  {
    id: 'notebooks',
    title: 'Organize notes inside Notebooks',
    description:
      'Notebooks combine rich text, paper-inspired layouts, handwriting canvas, images, and version history—with independent notebooks for standalone drafts.',
    highlight:
      'Your default page background, size, and editor theme are configurable under Settings → Editor.',
  },
  {
    id: 'ai-preview',
    title: 'AI study & workspace assistants',
    description:
      'Use the Global Assistant to manage topics and notebooks, or open the Notebook Assistant beside your pages to explain, summarize, and edit content.',
    highlight:
      'AI features respect your privacy preferences and can be enabled or disabled anytime under Settings → Security.',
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
