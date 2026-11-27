/** Write data/schema.json from the Zod schema, for editor autocomplete and validation. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { CRITERIA } from '../src/lib/criteria.ts';
import { Service } from '../src/lib/schema.ts';
import { ROOT } from './lib/fs.ts';

const schema = z.toJSONSchema(Service, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;

// Turn `criteria` into named properties so editors autocomplete ids and show each definition on hover.
type Obj = Record<string, unknown>;
const props = schema.properties as Record<string, Obj>;
const criteria = props.criteria!;
const valueSchema = criteria.additionalProperties as Obj;
schema.$defs = { ...((schema.$defs as Obj) ?? {}), criterionValue: valueSchema };
criteria.properties = Object.fromEntries(
  CRITERIA.map((c) => [
    c.id,
    {
      $ref: '#/$defs/criterionValue',
      description: `${c.label}: ${c.definition}`,
    },
  ]),
);
criteria.additionalProperties = false;
delete criteria.propertyNames;

schema.title = 'passkey.works service';
writeFileSync(join(ROOT, 'data/schema.json'), `${JSON.stringify(schema, null, 2)}\n`);
console.log('wrote data/schema.json');
