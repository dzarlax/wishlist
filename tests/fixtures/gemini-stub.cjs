// Preloaded into the server: answers Gemini calls locally and returns the prompt as the description.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return realFetch(url, options);
  const prompt = JSON.parse(options.body).contents[0].parts[0].text;
  const gift = { name: 'Gift', description: prompt, category: 'home', priority: 'medium' };
  return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(gift) }] } }] });
};
