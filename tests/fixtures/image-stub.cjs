// Loaded into the server with NODE_OPTIONS: serves pictures without network access.
const sharp = require('sharp');
const publicFetch = require('../../server/utils/publicFetch');

publicFetch.fetchPublicImage = async url => {
  if (url.includes('missing')) throw Object.assign(new Error('Not found'), { code: 'METADATA_UPSTREAM_ERROR' });
  return { data: await sharp({ create: { width: 1600, height: 800, channels: 3, background: '#c00' } }).jpeg().toBuffer() };
};
