declare module 'virtual:changelog' {
  /** Text of the repo-root CHANGELOG.md, or an empty string when the file is not reachable. */
  const markdown: string;
  export default markdown;
}

/** Lets tests import the changelog as text (esbuild `--loader:.md=text`). Not used by the app bundle. */
declare module '*.md' {
  const text: string;
  export default text;
}
