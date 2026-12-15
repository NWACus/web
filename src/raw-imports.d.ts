// Matches the `?raw` webpack rule in next.config.ts.
declare module '*?raw' {
  const content: string
  export default content
}
