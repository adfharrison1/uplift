/** Vite replaces `import.meta.env.DEV` at build time; only this flag is used in source. */
interface ImportMeta {
  readonly env: {
    readonly DEV: boolean;
  };
}
