// Stylesheets are bundled as plain text and injected into the panel's shadow root.
declare module "*.css" {
  const css: string;
  export default css;
}
