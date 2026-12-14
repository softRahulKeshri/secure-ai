// Short names for the generated API types. Regenerate schema.d.ts with: npm run gen:api
import type { components } from './schema'

export type Schemas = components['schemas']
export type User = Schemas['UserOut']
export type Token = Schemas['TokenResponse']
export type ChatReply = Schemas['ChatResponse']
export type ModelChoice = Schemas['ChatRequest']['model_preference']
export type Conversation = Schemas['ConversationOut']
export type ConversationPage = Schemas['ConversationListResponse']
export type ConversationDetail = Schemas['ConversationDetail']
export type Message = Schemas['MessageOut']
export type Overview = Schemas['Overview']
export type UserUsage = Schemas['UserUsage']
export type AdminMessage = Schemas['AdminMessage']
export type Savings = Schemas['Savings']
export type MessageStatus = 'answered' | 'blocked_input' | 'blocked_output' | 'error'
export type Severity = 'none' | 'low' | 'medium' | 'high'
export type Role = User['role']
