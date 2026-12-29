/** @type {import('next').NextConfig} */
export default {
  outputFileTracingIncludes: {
    "/**": ["./prisma/dev.db", "./prisma/schema.sql"],
  },
};
