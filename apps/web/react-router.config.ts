import type { Config } from "@react-router/dev/config";

export default {
  ssr: false,
  prerender: ["/", "/projects/", "/about/"],
} satisfies Config;
