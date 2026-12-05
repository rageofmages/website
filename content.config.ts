import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { rstPages } from './rst-loader';
import { siteSection } from './site.mjs';

export const collections = {
  pages: defineCollection({
    loader: rstPages(siteSection),
    schema: z.object({
      title: z.string().min(1),
      menu: z.boolean().default(false),
      sourceRepo: z.string().min(1),
      sourcePath: z.string().min(1),
    }),
  }),
};
