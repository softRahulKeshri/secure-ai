// Short names for the generated API types. Regenerate schema.d.ts with: npm run gen:api
import type { components } from './schema'

export type Schemas = components['schemas']
export type User = Schemas['UserOut']
export type Token = Schemas['TokenResponse']
