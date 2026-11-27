import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { ServiceBase } from './lib/schema.ts';

const services = defineCollection({
  loader: glob({ pattern: '*.json', base: './data/services' }),
  schema: ServiceBase,
});

export const collections = { services };
