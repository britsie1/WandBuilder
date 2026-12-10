import { defineConfig, loadEnv, type HtmlTagDescriptor, type Plugin } from 'vite';

function resolveSiteUrl(env: Record<string, string>): string {
  const raw =
    env.VITE_SITE_URL ||
    env.SITE_URL ||
    env.URL ||
    env.CF_PAGES_URL ||
    env.VERCEL_PROJECT_PRODUCTION_URL ||
    env.VERCEL_URL ||
    '';

  const trimmed = raw.trim();
  if (!trimmed) return '';

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProtocol.replace(/\/+$/, '');
}

function socialMetaPlugin(siteUrl: string): Plugin {
  return {
    name: 'social-meta-absolute-urls',
    transformIndexHtml(html) {
      if (!siteUrl) return html;

      const absoluteOgImage = `${siteUrl}/og-image.jpg`;
      const updatedHtml = html.replace(/content="\/og-image\.jpg"/g, `content="${absoluteOgImage}"`);

      const tags: HtmlTagDescriptor[] = [
        {
          tag: 'link',
          attrs: { rel: 'canonical', href: `${siteUrl}/` },
          injectTo: 'head',
        },
        {
          tag: 'meta',
          attrs: { property: 'og:url', content: `${siteUrl}/` },
          injectTo: 'head',
        },
      ];

      if (siteUrl.startsWith('https://')) {
        tags.push({
          tag: 'meta',
          attrs: { property: 'og:image:secure_url', content: absoluteOgImage },
          injectTo: 'head',
        });
      }

      return { html: updatedHtml, tags };
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const siteUrl = resolveSiteUrl(env);

  return {
    plugins: [socialMetaPlugin(siteUrl)],
    build: {
      target: 'esnext',
    },
    optimizeDeps: {
      esbuildOptions: {
        target: 'esnext',
      },
    },
  };
});
