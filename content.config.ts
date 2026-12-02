import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { rstPages } from './rst-loader';
import { siteSection } from './site.mjs';

export const collections = {
  pages: defineCollection({
    loader: rstPages(siteSection === 'website' ? '.' : `../${siteSection}`),
    schema: z.object({ title: z.string().min(1) }),
  }),
};
