import dns from 'node:dns/promises';
import net from 'node:net';

const MAX_BYTES = 350_000;
const MAX_REDIRECTS = 4;
const FETCH_TIMEOUT_MS = 6500;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.internal',
  'metadata',
  'ip6-localhost',
  'ip6-loopback',
]);

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIp(rawIp) {
  const ip = String(rawIp || '').trim().toLowerCase();
  if (!ip) return true;
  if (net.isIPv4(ip)) return isPrivateIpv4(ip);
  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (mapped) return isPrivateIpv4(mapped[1]);
    if (/^(fc|fd)/i.test(ip)) return true; // Unique local fc00::/7
    if (/^fe[89ab]/i.test(ip)) return true; // Link-local fe80::/10
    if (/^ff/i.test(ip)) return true; // Multicast
    return false;
  }
  return true;
}

export function sanitizeExternalHttpUrl(raw) {
  const str = String(raw || '').trim();
  if (!str || str.length > 2000) return null;
  let parsed;
  try {
    parsed = new URL(str);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.username || parsed.password) return null;
  return parsed;
}

async function assertSafePublicUrl(parsed) {
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) throw new Error('Invalid product URL.');
  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('This URL host is not allowed.');
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('Private or local network URLs are not allowed.');
    return;
  }
  let records = [];
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error('Could not reach that website domain. Check the URL and try again.');
  }
  if (!records.length) {
    throw new Error('Website domain could not be resolved.');
  }
  for (const rec of records) {
    if (isPrivateIp(rec.address)) {
      throw new Error('Private or internal network addresses are not allowed.');
    }
  }
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaTag(html, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const p1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']{1,1200})["'][^>]*>`,
    'i',
  );
  const p2 = new RegExp(
    `<meta[^>]+content=["']([^"']{1,1200})["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`,
    'i',
  );
  const match = html.match(p1) || html.match(p2);
  return match ? decodeHtmlEntities(match[1]) : '';
}

function extractTitleTag(html) {
  const m = html.match(/<title[^>]*>([\s\S]{1,300}?)<\/title>/i);
  return m ? decodeHtmlEntities(m[1].replace(/<[^>]+>/g, '')) : '';
}

function parsePriceNumber(raw) {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
  if (!cleaned) return null;
  const val = Math.round(Number(cleaned[1]));
  if (!Number.isFinite(val) || val <= 0 || val > 5_000_000) return null;
  return val;
}

function extractJsonLdProduct(html) {
  const out = { title: '', description: '', imageUrl: '', price: null };
  const scriptRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  let count = 0;
  while ((m = scriptRe.exec(html)) && count < 6) {
    count += 1;
    try {
      const parsed = JSON.parse(m[1].trim());
      const nodes = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.['@graph'])
          ? parsed['@graph']
          : [parsed];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const typeStr = String(node['@type'] || '').toLowerCase();
        if (!typeStr.includes('product')) continue;
        if (!out.title && typeof node.name === 'string') out.title = decodeHtmlEntities(node.name).slice(0, 140);
        if (!out.description && typeof node.description === 'string') {
          out.description = decodeHtmlEntities(node.description).slice(0, 420);
        }
        if (!out.imageUrl) {
          if (typeof node.image === 'string') out.imageUrl = node.image;
          else if (Array.isArray(node.image) && typeof node.image[0] === 'string') out.imageUrl = node.image[0];
          else if (node.image && typeof node.image.url === 'string') out.imageUrl = node.image.url;
        }
        if (out.price === null && node.offers) {
          const offer = Array.isArray(node.offers) ? node.offers[0] : node.offers;
          const p = parsePriceNumber(offer?.price ?? offer?.lowPrice ?? offer?.highPrice);
          if (p !== null) out.price = p;
        }
      }
    } catch {
      // skip invalid JSON-LD block
    }
  }
  return out;
}

function cleanDomain(hostname) {
  return String(hostname || '').toLowerCase().replace(/^www\./, '').slice(0, 80);
}

function resolveSafeImage(rawImg, baseUrl) {
  const value = String(rawImg || '').trim();
  if (!value) return '';
  try {
    const resolved = new URL(value, baseUrl);
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return '';
    const str = resolved.toString();
    return str.length <= 1000 ? str : '';
  } catch {
    return '';
  }
}

async function readLimitedText(response) {
  if (!response.body || typeof response.body.getReader !== 'function') {
    const text = await response.text();
    return text.slice(0, MAX_BYTES);
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < MAX_BYTES) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        const remaining = MAX_BYTES - total;
        const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
        chunks.push(slice);
        total += slice.byteLength;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
  return merged.toString('utf8');
}

export async function fetchExternalProductMeta(rawUrl) {
  const initialUrl = sanitizeExternalHttpUrl(rawUrl);
  if (!initialUrl) {
    throw new Error('Please paste a valid http:// or https:// product URL.');
  }

  let currentUrl = initialUrl;
  let lastDomain = cleanDomain(currentUrl.hostname);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let response = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertSafePublicUrl(currentUrl);
      lastDomain = cleanDomain(currentUrl.hostname);
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; KartxProductPreview/1.0; +https://kartx.app)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
          'Accept-Language': 'en-IN,en;q=0.9',
        },
      });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) break;
        const nextUrl = sanitizeExternalHttpUrl(new URL(location, currentUrl).toString());
        if (!nextUrl) throw new Error('Redirect target URL is not allowed.');
        currentUrl = nextUrl;
        continue;
      }
      break;
    }

    if (!response || !response.ok) {
      return {
        blocked: true,
        sourceUrl: currentUrl.toString(),
        sourceDomain: lastDomain,
        title: '',
        description: '',
        imageUrl: '',
        price: null,
        message: `${lastDomain} blocked automatic reading (HTTP ${response?.status ?? 'ERR'}). Enter the product name, photo & price below — your source link is saved!`,
      };
    }

    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    if (contentType && !contentType.includes('text/html') && !contentType.includes('xhtml')) {
      return {
        blocked: true,
        sourceUrl: currentUrl.toString(),
        sourceDomain: lastDomain,
        title: '',
        description: '',
        imageUrl: '',
        price: null,
        message: 'That link did not return a product webpage. You can still enter details manually below.',
      };
    }

    const html = await readLimitedText(response);
    const ld = extractJsonLdProduct(html);
    const title = (
      extractMetaTag(html, 'og:title') ||
      extractMetaTag(html, 'twitter:title') ||
      ld.title ||
      extractTitleTag(html)
    )
      .replace(/\s*[|\-–]\s*(Amazon\.in|Flipkart\.com|Meesho|Myntra|Ajio).*$/i, '')
      .trim()
      .slice(0, 140);

    const description = (
      extractMetaTag(html, 'og:description') ||
      extractMetaTag(html, 'twitter:description') ||
      ld.description ||
      extractMetaTag(html, 'description')
    )
      .trim()
      .slice(0, 420);

    const rawImage =
      extractMetaTag(html, 'og:image') ||
      extractMetaTag(html, 'twitter:image') ||
      ld.imageUrl ||
      '';
    const imageUrl = resolveSafeImage(rawImage, currentUrl);

    const metaPrice = parsePriceNumber(
      extractMetaTag(html, 'product:price:amount') ||
        extractMetaTag(html, 'og:price:amount') ||
        ld.price,
    );
    const textPriceMatch = `${title} ${description}`.match(/(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)/i);
    const price = metaPrice ?? (textPriceMatch ? parsePriceNumber(textPriceMatch[1]) : null);

    if (!title && !imageUrl) {
      return {
        blocked: true,
        sourceUrl: currentUrl.toString(),
        sourceDomain: lastDomain,
        title: '',
        description: '',
        imageUrl: '',
        price,
        message: `Could not auto-read details from ${lastDomain}. Fill in the name, photo & price below — your source link is attached.`,
      };
    }

    return {
      blocked: false,
      sourceUrl: currentUrl.toString(),
      sourceDomain: lastDomain,
      title,
      description,
      imageUrl,
      price,
      message: `Loaded product details from ${lastDomain}. Review, set your resell price, and publish to your shop!`,
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      return {
        blocked: true,
        sourceUrl: currentUrl.toString(),
        sourceDomain: lastDomain,
        title: '',
        description: '',
        imageUrl: '',
        price: null,
        message: `${lastDomain} took too long to respond. Enter the product details manually — your link is saved!`,
      };
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
