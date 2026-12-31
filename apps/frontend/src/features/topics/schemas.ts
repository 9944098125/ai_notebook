import { z } from 'zod';

export const topicFormSchema = z
  .object({
    title: z.string().trim().min(1, 'Topic title is required.').max(120, 'Max 120 characters.'),
    description: z.string().trim().max(1000, 'Max 1000 characters.').optional(),
    status: z.enum(['not_started', 'in_progress', 'completed']),
    startDate: z
      .string()
      .trim()
      .min(1, 'Start date is required.')
      .refine((v) => !Number.isNaN(new Date(v).getTime()), 'Enter a valid start date.'),
    targetDate: z
      .string()
      .trim()
      .optional()
      .refine((v) => !v || !Number.isNaN(new Date(v).getTime()), 'Enter a valid target date.'),
    tags: z.array(z.string().trim().min(1).max(32)).max(12, 'At most 12 tags are allowed.'),
    icon: z.enum([
      'folder',
      'book',
      'flask',
      'code',
      'calculator',
      'globe',
      'palette',
      'briefcase',
      'heart',
      'star',
    ]),
    color: z.enum(['sage', 'indigo', 'amber', 'rose', 'slate', 'teal', 'violet', 'emerald']),
  })
  .refine(
    (data) => {
      if (!data.targetDate) return true;
      const start = new Date(data.startDate).getTime();
      const target = new Date(data.targetDate).getTime();
      return target >= start;
    },
    {
      path: ['targetDate'],
      message: 'Target date cannot be earlier than start date.',
    },
  );

export type TopicFormValues = z.infer<typeof topicFormSchema>;
