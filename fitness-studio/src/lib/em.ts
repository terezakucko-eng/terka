/** The text without the bold marks (**…**) – for page titles, descriptions for Google, alt texts and e-mails. */
export const stripEm = (text: string) => text.replace(/\*\*/g, "");
