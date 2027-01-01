// The DM writer: approaches, default rules and the saved settings. Safe to import from client code.

export const APPROACHES = [
  { id: 'warm', name: 'Personal connection', when: 'Coaches, creators, public figures and personal brands with a journey worth telling.', length: '50 to 75 words in two or three short paragraphs' },
  { id: 'business', name: 'Business opportunity', when: 'Consultants, agencies, firms and established businesses.', length: '45 to 65 words' },
  { id: 'observation', name: 'Observation-led', when: 'No website, an outdated one, or a clear gap in how they show up online.', length: '40 to 60 words' },
  { id: 'short', name: 'Casual and conversational', when: 'Smaller creators, informal profiles, or when a long message would feel unnatural.', length: '20 to 35 words in one paragraph' },
] as const;
export type ApproachId = (typeof APPROACHES)[number]['id'];
export const approachName = (id: string | null | undefined) => APPROACHES.find((a) => a.id === id)?.name ?? null;

export const DEFAULT_RULES = `Before writing, understand the person: who they are, what they do, who they serve, what they share, and what their online presence is missing.
Build the message on something meaningful about them. Do not just repeat their bio.
Pick the one website opportunity that fits their situation best. Do not squeeze several benefits into one message.
Every message needs at least one detail that shows you understand this person or their business. Where there is enough to go on, connect two details.
If there is little to go on, do not fabricate. Write a shorter message around the strongest thing you have.
Never invent details, achievements, goals or personal information.
Explain the benefit from their side, not mine. No biography and no list of my qualifications.
Offer the free demo as a way to see the idea, with no obligation. No pricing, pressure or timelines.
End with one simple, natural question, and vary it from message to message.
Sound like a real person reaching out on social media: warm, conversational, confident and thoughtful. Persuasive without being pushy. Never desperate or eager.
Plain everyday language. No corporate jargon, marketing buzzwords, exaggerated praise or generic AI expressions.
Never criticise their current website or make them uncomfortable about their online presence.
Keep it as short as the situation allows. No filler, repetition or extra paragraphs.
Vary openings, sentence structure and the way the website idea is introduced. The aim is real personalization, not artificial variation.
No em dashes.
The message must give them a genuine reason a website would be valuable to them, based on who they are, what they do and where they are going.`;

export const DEFAULT_OFFER = 'A free website demo, so they can see the idea before committing';

export type DmExample = { profile: string; dm: string };
export type DmSettings = { intro: string; offer: string; rules: string; examples: DmExample[] };

/** The saved DM writer settings, with defaults filled in. */
export function readDm(raw: unknown, fallbackName = ''): DmSettings {
  const d = (raw ?? {}) as Partial<DmSettings>;
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const examples = Array.isArray(d.examples)
    ? d.examples.map((e) => ({ profile: text(e?.profile, 600), dm: text(e?.dm, 1500) })).filter((e) => e.dm).slice(0, 12)
    : [];
  return {
    intro: text(d.intro, 60) || fallbackName.trim().split(/\s+/)[0] || 'me',
    offer: text(d.offer, 200) || DEFAULT_OFFER,
    rules: text(d.rules, 8000) || DEFAULT_RULES,
    examples,
  };
}
