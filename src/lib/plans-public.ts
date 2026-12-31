import type { PlanId } from '@/types'

export type PublicPlanId = Exclude<PlanId, 'enterprise'>

interface PublicPlan {
  id: PublicPlanId
  name: string
  who: string
  includes: string[]
}

/**
 * The plans shown on the home page. Driver limits must match PLAN_LIMITS in plan-limits.ts.
 * Only list things that already work in the app.
 */
export const PUBLIC_PLANS: PublicPlan[] = [
  {
    id: 'solo',
    name: 'Solo',
    who: 'You own it, plan it and drive it.',
    includes: ['Just you, one login', 'Office and driving in one place', 'Clients, units and jobs'],
  },
  {
    id: 'starter',
    name: 'Starter',
    who: 'You have a few drivers.',
    includes: ['Up to 5 drivers', 'Send jobs to each driver', 'See what is done today', 'Clients, units and jobs'],
  },
  {
    id: 'fleet',
    name: 'Fleet',
    who: 'You run a bigger crew.',
    includes: ['Up to 20 drivers', 'Everything in Starter'],
  },
]

export const isPublicPlan = (id: unknown): id is PublicPlanId => PUBLIC_PLANS.some(plan => plan.id === id)
