export type Template = { id: string; name: string; subject: string; body: string };

/** Fills {{first_name}}, {{business_name}} and {{platform}} for one lead. */
export function fill(text: string, lead: { name: string; platform: string }): string {
  const first = lead.name.trim().replace(/^@/, '').split(/\s+/)[0] || 'there';
  return text
    .replaceAll('{{first_name}}', first)
    .replaceAll('{{business_name}}', lead.name)
    .replaceAll('{{platform}}', lead.platform === 'Other' ? 'social media' : lead.platform);
}

/** The body as it will be sent: the text, a blank line, then the signature. */
export function withSignature(body: string, signature: string): string {
  const sig = signature.trim();
  return sig ? `${body.trimEnd()}\n\n${sig}` : body.trimEnd();
}
